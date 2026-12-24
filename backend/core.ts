export const SESSION_MS=60*60*1000;
export const hex=(bytes:Uint8Array)=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
export const randomToken=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
export async function sha256(value:string){return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))))}
export function validPin(value:unknown){return typeof value==='string'&&/^\d{6}$/.test(value)}
export function validName(value:unknown){return typeof value==='string'&&value.trim().length>0&&value.trim().length<=80&&!/[\x00-\x1f]/.test(value)}
async function derive(pin:string,salt:Uint8Array){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},key,256)))}
export async function hashPin(pin:string){if(!validPin(pin))throw Error('El PIN debe tener seis cifras.');const salt=crypto.getRandomValues(new Uint8Array(16));return 'pbkdf2-sha256$600000$'+hex(salt)+'$'+await derive(pin,salt)}
export async function verifyPin(pin:string,stored:string){if(!validPin(pin))return false;const parts=stored.split('$');if(parts.length!==4||parts[0]!=='pbkdf2-sha256'||parts[1]!=='600000'||!(/^[a-f0-9]{32}$/).test(parts[2])||!(/^[a-f0-9]{64}$/).test(parts[3]))return false;const salt=new Uint8Array(parts[2].match(/../g)!.map(x=>parseInt(x,16)));const found=await derive(pin,salt);let diff=0;for(let i=0;i<64;i++)diff|=found.charCodeAt(i)^parts[3].charCodeAt(i);return diff===0}
export function validateEdit(input:any){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Datos inválidos.');
 if(typeof input.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(input.date)||!Number.isFinite(Date.parse(input.date+'T12:00:00Z'))||new Date(input.date+'T12:00:00Z').toISOString().slice(0,10)!==input.date)throw Error('Fecha inválida.');
 if(input.time!==null&&!(typeof input.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time)))throw Error('Hora inválida.');
 for(const field of ['home','away'])if(!validName(input[field]))throw Error('Revisa los nombres de los equipos (máximo 80 caracteres).');
 if(typeof input.ground!=='string'||input.ground.length>240||/[\x00-\x1f]/.test(input.ground))throw Error('Campo inválido.');
 if(input.score!==null&&!(Array.isArray(input.score)&&input.score.length===2&&input.score.every((n:unknown)=>Number.isInteger(n)&&Number(n)>=0&&Number(n)<=99)))throw Error('Introduce ambos goles entre 0 y 99.');
 if(!['','suspended','postponed'].includes(input.status)||input.status&&input.score!==null)throw Error('Un partido aplazado o suspendido no puede tener resultado final.');
 return {date:input.date,time:input.time,home:input.home.trim(),away:input.away.trim(),ground:input.ground.trim(),score:input.score,status:input.status};
}
