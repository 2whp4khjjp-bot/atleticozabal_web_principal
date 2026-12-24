import {createClient} from 'npm:@supabase/supabase-js@2.95.0';
import {SESSION_MS,randomToken,sha256,hashPin,verifyPin,validPin,validName,validateEdit} from './core.ts';
const REPO='2whp4khjjp-bot/atleticozabal_web_principal';
const VALID=new Set(['senior','juvenil-dh','juvenil-b','cadete','cadete-b','cadete-femenino','infantil-a','infantil-b','alevin-a','alevin-c','alevin-atunara-a','alevin-atunara-4a','alevin-zabal-c','alevin-atunara-b','alevin-atunara-mariano','benjamin-a','benjamin-b','benjamin-sebas','benjamin-angel','benjamin-javi-martin','prebenjamin-polo','prebenjamin-c','prebenjamin-a','prebenjamin-b','bebe-a','bebe-b']);
const origins=new Set(['https://www.atleticozabal.com','https://atleticozabal.com']);
const env=(key:string)=>Deno.env.get(key)||'';
const db=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false}});
const checked=async(promise:any)=>{const r=await promise;if(r.error)throw Error('No se pudo completar la operación segura.');return r.data};
const pathFor=(team:string)=>{if(!VALID.has(team))throw Error('Equipo no autorizado.');return 'data/'+team+'-'+(team==='juvenil-dh'?'rfef':'rfaf')+'.json'};
const decode=(s:string)=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0)));
function encode(s:string){const b=new TextEncoder().encode(s);let t='';for(let i=0;i<b.length;i+=8192)t+=String.fromCharCode(...b.slice(i,i+8192));return btoa(t)}
async function github(path:string,method='GET',payload?:any){const response=await fetch('https://api.github.com/repos/'+REPO+'/contents/'+path+(method==='GET'?'?ref=main':''),{method,headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+env('ZABAL_GITHUB_TOKEN'),'X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},body:payload?JSON.stringify(payload):undefined,cache:'no-store'});const value=await response.json();if(!response.ok)throw Error(response.status===409?'El archivo cambió. Actualiza antes de guardar.':'No se pudo guardar o consultar GitHub.');return value}
async function sessionFor(token:unknown){if(typeof token!=='string'||!(/^[a-f0-9]{64}$/).test(token))return null;const s=await checked(db.from('zabal_web_sessions').select('admin_slot,credential_version,expires_at').eq('token_hash',await sha256(token)).maybeSingle());if(!s||Date.parse(s.expires_at)<=Date.now())return null;const a=await checked(db.from('zabal_web_admins').select('*').eq('slot',s.admin_slot).maybeSingle());return a?.active&&a.credential_version===s.credential_version?{...a,expiresAt:s.expires_at}:null}
async function newSession(admin:any){const token=randomToken(),expiresAt=new Date(Date.now()+SESSION_MS).toISOString();await checked(db.from('zabal_web_sessions').delete().lt('expires_at',new Date().toISOString()));await checked(db.from('zabal_web_sessions').insert({token_hash:await sha256(token),admin_slot:admin.slot,credential_version:admin.credential_version,expires_at:expiresAt}));return {session:token,expiresAt,admin:{slot:admin.slot,name:admin.name,owner:admin.slot===1}}}
const audit=async(a:any,action:string,details:any={},extra:any={})=>await checked(db.from('zabal_web_audit').insert({admin_slot:a.slot,admin_name:a.name,action,details,...extra}).select('id').single());
Deno.serve(async req=>{
 const origin=req.headers.get('Origin')||'';
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':origins.has(origin)?origin:'https://www.atleticozabal.com','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type','Vary':'Origin'};
 const send=(data:any,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||origin&&!origins.has(origin))return send({error:'Acceso no permitido.'},403);
 if(Number(req.headers.get('Content-Length')||0)>20000)return send({error:'Solicitud demasiado grande.'},413);
 try{
  const raw=await req.text();if(raw.length>20000)return send({error:'Solicitud demasiado grande.'},413);
  const b=JSON.parse(raw);if(!b||typeof b!=='object'||Array.isArray(b))return send({error:'Solicitud inválida.'},400);
  const ip=(req.headers.get('x-forwarded-for')||req.headers.get('cf-connecting-ip')||'unknown').split(',')[0].trim();
  async function limit(key:string,max:number){return await checked(db.rpc('zabal_web_take_attempt',{p_key:key,p_limit:max}))}
  if(b.action==='status'){const a=await checked(db.from('zabal_web_admins').select('slot').eq('slot',1).maybeSingle());return send({needsSetup:!a,sessionMinutes:60})}
  if(b.action==='setup'){
   if(!await limit('setup:'+await sha256(ip),10))return send({error:'Demasiados intentos. Espera 15 minutos.'},429);
   if(typeof b.activation!=='string'||!(/^[a-f0-9]{64}$/).test(b.activation)||!validName(b.name)||!validPin(b.pin))return send({error:'Revisa el enlace, el nombre y el PIN de seis cifras.'},400);
   const ok=await checked(db.rpc('zabal_web_claim_setup',{p_hash:await sha256(b.activation),p_name:b.name.trim(),p_pin_hash:await hashPin(b.pin)}));
   if(!ok)return send({error:'Enlace de activación caducado o ya utilizado.'},403);
   const a=await checked(db.from('zabal_web_admins').select('*').eq('slot',1).single());return send(await newSession(a));
  }
  if(b.action==='login'){
   const slot=Number(b.slot);if(![1,2,3].includes(slot)||!validPin(b.pin))return send({error:'Selecciona tu cuenta e introduce seis cifras.'},400);
   if(!await limit('login-ip:'+await sha256(ip),10)||!await limit('login-slot:'+slot,5))return send({error:'Demasiados intentos. Espera 15 minutos.'},429);
   const a=await checked(db.from('zabal_web_admins').select('*').eq('slot',slot).maybeSingle());
   if(!a?.active||!await verifyPin(b.pin,a.pin_hash))return send({error:'Cuenta o PIN incorrectos.'},401);
   await checked(db.from('zabal_web_attempts').delete().in('key',['login-ip:'+await sha256(ip),'login-slot:'+slot]));
   return send(await newSession(a));
  }
  const a=await sessionFor(b.session);if(!a)return send({error:'Sesión caducada. Vuelve a entrar con tu PIN.'},401);
  if(b.action==='me')return send({admin:{slot:a.slot,name:a.name,owner:a.slot===1},expiresAt:a.expiresAt});
  if(b.action==='logout'){await checked(db.from('zabal_web_sessions').delete().eq('token_hash',await sha256(b.session)));return send({ok:true})}
  if(b.action==='admins'||b.action==='manageAdmin'||b.action==='audit'){
   if(a.slot!==1)return send({error:'Solo la cuenta principal puede gestionar administradores y consultar el historial.'},403);
   if(b.action==='admins')return send({admins:await checked(db.from('zabal_web_admins').select('slot,name,active,updated_at').order('slot'))});
   if(b.action==='audit')return send({entries:await checked(db.from('zabal_web_audit').select('id,admin_slot,admin_name,action,team,round,outcome,commit_sha,created_at').order('id',{ascending:false}).limit(100))});
   if(!await limit('manage:'+a.slot,10))return send({error:'Demasiadas operaciones. Espera 15 minutos.'},429);
   if(!await verifyPin(String(b.currentPin||''),a.pin_hash))return send({error:'Tu PIN actual no es correcto.'},403);
   const slot=Number(b.slot);if(![1,2,3].includes(slot)||!validName(b.name)||typeof b.active!=='boolean'||slot===1&&!b.active||b.pin&&!validPin(b.pin))return send({error:'Revisa los datos del administrador.'},400);
   const old=await checked(db.from('zabal_web_admins').select('*').eq('slot',slot).maybeSingle());if(!old&&!validPin(b.pin))return send({error:'Elige un PIN de seis cifras para la nueva cuenta.'},400);
   const pinHash=b.pin?await hashPin(b.pin):old.pin_hash;
   const log=await audit(a,'manage-admin',{target:slot,name:b.name.trim(),active:b.active,pinChanged:!!b.pin});
   await checked(db.from('zabal_web_admins').upsert({slot,name:b.name.trim(),active:b.active,pin_hash:pinHash,credential_version:(old?.credential_version||0)+1,updated_at:new Date().toISOString()}));
   await checked(db.from('zabal_web_sessions').delete().eq('admin_slot',slot));
   await checked(db.from('zabal_web_audit').update({outcome:'saved'}).eq('id',log.id));
   return send({ok:true,reauthenticate:slot===a.slot});
  }
  if(b.action==='load'){const d=await github(pathFor(String(b.team||'')));return send({data:JSON.parse(decode(d.content)),sha:d.sha})}
  if(b.action==='save'){
   const team=String(b.team||''),path=pathFor(team),index=b.index;if(!Number.isInteger(index)||index<0||index>100)return send({error:'Partido inválido.'},400);
   let input;try{input=validateEdit(b.edit)}catch(e){return send({error:e.message},400)}
   const d=await github(path);if(d.sha!==b.sha)return send({error:'Los datos han cambiado. Pulsa Actualizar antes de guardar.'},409);
   const json=JSON.parse(decode(d.content)),m=json.matches?.[index];if(!m||JSON.stringify([m.round,m.home,m.away,m.date])!==JSON.stringify(b.identity))return send({error:'El partido ha cambiado. Actualiza los datos.'},409);
   const before=structuredClone(m);Object.assign(m,input);if(!input.status){delete m.status;delete m.statusSource;delete m.statusNote}else m.statusSource='manual:admin';
   if(input.score)m.scoreSource='manual:admin';else delete m.scoreSource;
   m.manuallyUpdatedAt=new Date().toISOString();json.updatedAt=m.manuallyUpdatedAt;
   const log=await audit(a,'edit-match',{before,after:m},{team,round:String(m.round)});
   try{const saved=await github(path,'PUT',{message:'Edición manual '+team+' J'+m.round+' · administrador '+a.slot,content:encode(JSON.stringify(json,null,2)+'\n'),sha:d.sha,branch:'main'});const logged=await db.from('zabal_web_audit').update({outcome:'saved',commit_sha:saved.commit.sha}).eq('id',log.id);return send({ok:true,sha:saved.content.sha,data:json,auditWarning:!!logged.error})}catch(e){await db.from('zabal_web_audit').update({outcome:'failed'}).eq('id',log.id);throw e}
  }
  return send({error:'Acción desconocida.'},400);
 }catch(e){return send({error:e instanceof SyntaxError?'Solicitud inválida.':String(e?.message||'No se pudo completar la operación.')},500)}
});
