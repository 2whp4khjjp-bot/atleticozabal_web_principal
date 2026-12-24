const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const root=path.join(__dirname,'..');
const loadCore=()=>import(require('node:url').pathToFileURL(path.join(root,'backend/core.ts')).href);
test('PIN con cero inicial, sal individual y comprobación segura',async()=>{
 const core=await loadCore();assert.ok(core.validPin('012345'));assert.ok(!core.validPin(123456));assert.ok(!core.validPin('12345'));
 const a=await core.hashPin('013579'),b=await core.hashPin('013579');assert.notEqual(a,b);assert.ok(!a.includes('013579'));
 assert.ok(await core.verifyPin('013579',a));assert.ok(!await core.verifyPin('013578',a));assert.ok(!await core.verifyPin('013579','invalid'));
});
test('Valida fechas, ambos nombres, horario y goles sin confundir 0–0 con pendiente',async()=>{
 const c=await loadCore(),valid={date:'2027-01-02',time:'12:00',home:'Atlético Zabal',away:'Rival',ground:'Campo',score:[0,0],status:''};
 assert.deepEqual(c.validateEdit(valid).score,[0,0]);assert.equal(c.validateEdit({...valid,score:null}).score,null);
 for(const change of [{date:'2027-02-30'},{time:'24:00'},{score:[null,0]},{score:[-1,0]},{score:[100,0]},{home:''},{away:'x'.repeat(81)},{status:'postponed'}])assert.throws(()=>c.validateEdit({...valid,...change}));
});
function memoryDb(){
 const tables={zabal_web_admins:[],zabal_web_sessions:[],zabal_web_attempts:[],zabal_web_setup:[],zabal_web_audit:[]};let next=1;
 const db={tables,from(name){let operation='select',values,columns='*',single=false,conditions=[],limit=Infinity,sort;
  const q={select(c='*'){columns=c;return q},insert(v){operation='insert';values=v;return q},upsert(v){operation='upsert';values=v;return q},update(v){operation='update';values=v;return q},delete(){operation='delete';return q},eq(k,v){conditions.push(r=>r[k]===v);return q},in(k,v){conditions.push(r=>v.includes(r[k]));return q},lt(k,v){conditions.push(r=>r[k]<v);return q},maybeSingle(){single=true;return q},single(){single=true;return q},order(k,o={}){sort=[k,o.ascending!==false];return q},limit(n){limit=n;return q},then(resolve,reject){try{let rows=tables[name]||[];const match=r=>conditions.every(f=>f(r));let selected;
   if(operation==='insert'){selected=(Array.isArray(values)?values:[values]).map(v=>({id:next++,created_at:new Date().toISOString(),...v}));rows.push(...selected)}
   else if(operation==='upsert'){const old=rows.find(r=>r.slot===values.slot);if(old){Object.assign(old,values);selected=[old]}else{const r={created_at:new Date().toISOString(),...values};rows.push(r);selected=[r]}}
   else if(operation==='update'){selected=rows.filter(match);selected.forEach(r=>Object.assign(r,values))}
   else if(operation==='delete'){selected=rows.filter(match);tables[name]=rows.filter(r=>!match(r))}
   else selected=rows.filter(match);
   if(sort)selected.sort((a,b)=>String(a[sort[0]]).localeCompare(String(b[sort[0]]))*(sort[1]?1:-1));selected=selected.slice(0,limit);
   const output=selected.map(r=>columns==='*'?structuredClone(r):Object.fromEntries(columns.split(',').map(k=>[k,r[k]])));
   return Promise.resolve(resolve({data:single?(output[0]||null):output,error:null}));
  }catch(e){return Promise.reject(e).then(resolve,reject)}}};return q},
  async rpc(name,b){if(name==='zabal_web_take_attempt'){let r=tables.zabal_web_attempts.find(r=>r.key===b.p_key);if(!r){r={key:b.p_key,attempts:0};tables.zabal_web_attempts.push(r)}r.attempts++;return{data:r.attempts<=b.p_limit,error:null}}
   if(name==='zabal_web_claim_setup'){const s=tables.zabal_web_setup[0];if(!s||s.token_hash!==b.p_hash||s.used_at||tables.zabal_web_admins.some(a=>a.slot===1))return{data:false,error:null};s.used_at='now';tables.zabal_web_admins.push({slot:1,name:b.p_name,pin_hash:b.p_pin_hash,active:true,credential_version:1});return{data:true,error:null}}
   throw Error('Unknown RPC');}
 };return db;
}
test('Flujo completo: activación única, tres cuentas, permisos, historial, conflicto y revocación',async()=>{
 const core=await loadCore(),db=memoryDb();const activation=core.randomToken();db.tables.zabal_web_setup.push({token_hash:await core.sha256(activation)});
 const fixture={round:1,date:'2027-01-02',time:'12:00',home:'Atlético Zabal',away:'Rival',ground:'Campo',score:null};let file={sha:'initial',content:Buffer.from(JSON.stringify({matches:[fixture]})).toString('base64')},writes=0,handler;
 const context=vm.createContext({console,Request,Response,TextEncoder,TextDecoder,Uint8Array,crypto,atob,btoa,structuredClone,Date,JSON,Number,Set,Error,SyntaxError,...core,createClient:()=>db,Deno:{env:{get:k=>k==='ZABAL_GITHUB_TOKEN'?'test-only':''},serve:f=>handler=f},fetch:async(url,opts)=>{if(opts.method==='PUT'){writes++;const body=JSON.parse(opts.body);file={sha:'saved-'+writes,content:body.content};return new Response(JSON.stringify({content:{sha:file.sha},commit:{sha:'commit-'+writes}}))}return new Response(JSON.stringify(file))}});
 const source=stripTypeScriptTypes(fs.readFileSync(path.join(root,'backend/index.ts'),'utf8').replace(/^import .*\n/gm,''));new vm.Script(source).runInContext(context);
 const call=async(action,data={})=>{const r=await handler(new Request('https://example.test',{method:'POST',headers:{Origin:'https://www.atleticozabal.com','Content-Type':'application/json'},body:JSON.stringify({action,...data})}));return{status:r.status,...await r.json()}};
 assert.equal((await call('status')).needsSetup,true);
 assert.equal((await call('setup',{activation:core.randomToken(),name:'Principal',pin:'013579'})).status,403);
 const owner=await call('setup',{activation,name:'Principal',pin:'013579'});assert.equal(owner.status,200);assert.equal(owner.admin.owner,true);assert.ok(!JSON.stringify(owner).includes('pin_hash'));
 assert.equal((await call('setup',{activation,name:'Other',pin:'013579'})).status,403);
 assert.equal((await call('admins')).status,401);
 assert.equal((await call('manageAdmin',{session:owner.session,slot:4,name:'Fourth',active:true,pin:'246810',currentPin:'013579'})).status,400);
 assert.equal((await call('manageAdmin',{session:owner.session,slot:2,name:'Segundo',active:true,pin:'246810',currentPin:'999999'})).status,403);
 assert.equal((await call('manageAdmin',{session:owner.session,slot:2,name:'Segundo',active:true,pin:'246810',currentPin:'013579'})).status,200);
 const second=await call('login',{slot:2,pin:'246810'});assert.equal(second.status,200);assert.equal(second.admin.owner,false);
 for(const action of ['admins','audit','manageAdmin'])assert.equal((await call(action,{session:second.session})).status,403);
 const edit={...fixture,home:'Zabal editado',away:'Rival editado',score:[0,0],status:''};delete edit.round;
 const payload={session:second.session,team:'senior',index:0,sha:'initial',identity:[1,fixture.home,fixture.away,fixture.date],edit};
 assert.equal((await call('save',{...payload,edit:{...edit,score:[-1,0]}})).status,400);assert.equal(writes,0);
 assert.equal((await call('save',{...payload,sha:'stale'})).status,409);assert.equal(writes,0);
 const saved=await call('save',payload);assert.equal(saved.status,200);assert.equal(writes,1);assert.deepEqual(saved.data.matches[0].score,[0,0]);assert.ok(db.tables.zabal_web_audit.some(e=>e.admin_slot===2&&e.outcome==='saved'&&e.commit_sha==='commit-1'));
 assert.equal((await call('manageAdmin',{session:owner.session,slot:2,name:'Segundo',active:false,pin:'',currentPin:'013579'})).status,200);assert.equal((await call('me',{session:second.session})).status,401);
 assert.equal((await call('manageAdmin',{session:owner.session,slot:1,name:'Principal',active:false,pin:'',currentPin:'013579'})).status,400);
 for(let i=0;i<5;i++)assert.equal((await call('login',{slot:3,pin:'111111'})).status,401);
 assert.equal((await call('login',{slot:3,pin:'111111'})).status,429);
 db.tables.zabal_web_sessions.find(s=>s.admin_slot===1).expires_at='2000-01-01T00:00:00Z';assert.equal((await call('me',{session:owner.session})).status,401);
 assert.equal((await handler(new Request('https://example.test',{method:'POST',headers:{Origin:'https://untrusted.test'},body:'{}'}))).status,403);
});
test('El panel no introduce secretos, usa formularios, PIN numérico y no persiste sesiones 30 días',()=>{
 const html=fs.readFileSync(path.join(root,'admin-partidos-pin.html'),'utf8'),js=fs.readFileSync(path.join(root,'assets/admin-panel.js'),'utf8');new Function(js);
 assert.match(html,/autocomplete="current-password"/);assert.match(html,/inputmode="numeric"/);assert.match(html,/<form id="activationForm" method="post"/);assert.ok(js.includes('sessionStorage.setItem'));assert.ok(!js.includes('localStorage.setItem'));assert.ok(!js.includes('innerHTML'));assert.ok(!html.includes('ZABAL_GITHUB_TOKEN'));assert.ok(!js.includes('SUPABASE_SERVICE_ROLE_KEY'));
});
