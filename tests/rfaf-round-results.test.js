const {test}=require('node:test');
const assert=require('node:assert/strict');
const {snapshotRoundResults}=require('../scripts/read-rfaf-round-results');
function read(home,away){
 const part=value=>({innerText: Array.isArray(value)?'9':value,querySelectorAll:()=>Array.isArray(value)?value.map(d=>({classList:['fa','fa-'+d]})):[]});
 const heading={querySelectorAll:()=>[part(home),part(away)]};
 const row={children:[{tagName:'TD',innerText:'LOCAL'},{tagName:'TD',querySelector:()=>heading},{tagName:'TD',innerText:'VISITANTE'}],querySelectorAll:()=>[]};
 global.document={querySelectorAll:()=>[row]};
 try{return snapshotRoundResults()[0].score}finally{delete global.document}
}
test('lee ambos dígitos repetidos del 11 en local y visitante, ignorando texto señuelo',()=>{
 assert.equal(read([1],[1,1]),'1 - 11');
 assert.equal(read([1,1],[1]),'11 - 1');
 assert.equal(read([2,2],[1,0]),'22 - 10');
});
test('conserva cero y cifras simples o clases de dos cifras',()=>{
 assert.equal(read([0],[5]),'0 - 5');
 assert.equal(read([11],[1]),'11 - 1');
});
test('admite cifras visibles completas cuando no hay iconos y rechaza valores inválidos',()=>{
 assert.equal(read('13','3'),'13 - 3');
 assert.equal(read('0','0'),'0 - 0');
 assert.equal(read([1,1,1],[1]),'- 1');
 assert.equal(read('pendiente','1'),'- 1');
});
