-- Datos exclusivos del panel del club. No reutiliza public.config.
create table public.zabal_web_admins (
 slot smallint primary key check(slot between 1 and 3),
 name text not null check(length(name) between 1 and 80),
 pin_hash text not null,
 active boolean not null default true,
 credential_version integer not null default 1,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(slot<>1 or active)
);
create table public.zabal_web_sessions (
 token_hash text primary key,
 admin_slot smallint not null references public.zabal_web_admins(slot),
 credential_version integer not null,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null
);
create index zabal_web_sessions_admin on public.zabal_web_sessions(admin_slot);
create index zabal_web_sessions_expiry on public.zabal_web_sessions(expires_at);
create table public.zabal_web_attempts (
 key text primary key,
 attempts integer not null,
 window_started_at timestamptz not null default now()
);
create table public.zabal_web_setup (
 id smallint primary key check(id=1),
 token_hash text not null,
 expires_at timestamptz not null,
 used_at timestamptz
);
create table public.zabal_web_audit (
 id bigint generated always as identity primary key,
 admin_slot smallint not null,
 admin_name text not null,
 action text not null,
 team text,
 round text,
 details jsonb not null default '{}'::jsonb,
 outcome text not null default 'pending',
 commit_sha text,
 created_at timestamptz not null default now()
);
create index zabal_web_audit_created on public.zabal_web_audit(created_at desc);
alter table public.zabal_web_admins enable row level security;
alter table public.zabal_web_sessions enable row level security;
alter table public.zabal_web_attempts enable row level security;
alter table public.zabal_web_setup enable row level security;
alter table public.zabal_web_audit enable row level security;
revoke all on public.zabal_web_admins,public.zabal_web_sessions,public.zabal_web_attempts,public.zabal_web_setup,public.zabal_web_audit from anon,authenticated;
grant all on public.zabal_web_admins,public.zabal_web_sessions,public.zabal_web_attempts,public.zabal_web_setup,public.zabal_web_audit to service_role;
grant usage,select on sequence public.zabal_web_audit_id_seq to service_role;

-- Incremento atómico: las peticiones simultáneas no evitan el límite.
create function public.zabal_web_take_attempt(p_key text,p_limit integer)
returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 if length(p_key)>100 or p_limit<1 or p_limit>100 then return false; end if;
 insert into public.zabal_web_attempts(key,attempts,window_started_at) values(p_key,1,now())
 on conflict(key) do update set
 attempts=case when zabal_web_attempts.window_started_at<now()-interval '15 minutes' then 1 else zabal_web_attempts.attempts+1 end,
 window_started_at=case when zabal_web_attempts.window_started_at<now()-interval '15 minutes' then now() else zabal_web_attempts.window_started_at end
 returning attempts into n;
 return n<=p_limit;
end $$;
revoke all on function public.zabal_web_take_attempt(text,integer) from public,anon,authenticated;
grant execute on function public.zabal_web_take_attempt(text,integer) to service_role;

-- Reclama el primer acceso una sola vez, dentro de una única transacción.
create function public.zabal_web_claim_setup(p_hash text,p_name text,p_pin_hash text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare claimed integer;
begin
 perform pg_advisory_xact_lock(92268018);
 if exists(select 1 from public.zabal_web_admins where slot=1) then return false; end if;
 update public.zabal_web_setup set used_at=now()
 where id=1 and token_hash=p_hash and expires_at>now() and used_at is null;
 get diagnostics claimed=row_count;
 if claimed<>1 then return false; end if;
 insert into public.zabal_web_admins(slot,name,pin_hash) values(1,p_name,p_pin_hash);
 insert into public.zabal_web_audit(admin_slot,admin_name,action,outcome) values(1,p_name,'activate','saved');
 return true;
end $$;
revoke all on function public.zabal_web_claim_setup(text,text,text) from public,anon,authenticated;
grant execute on function public.zabal_web_claim_setup(text,text,text) to service_role;
