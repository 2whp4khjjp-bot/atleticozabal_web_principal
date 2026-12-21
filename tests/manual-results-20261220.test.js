const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'data/manual-results/2026-12-20.json'),'utf8'));
test('Los listados contienen 22 resultados únicos y un partido sin marcador',()=>{
 assert.equal(manifest.fixtures.length,23);
 assert.equal(new Set(manifest.fixtures.map(f=>f.id)).size,23);
 assert.equal(manifest.fixtures.filter(f=>f.score).length,22);
 assert.deepEqual(manifest.fixtures.find(f=>f.id===2794289).score,[0,0]);
 assert.equal(manifest.fixtures.find(f=>f.id===2794290).score,null);
});
for(const fixture of manifest.fixtures)for(const team of fixture.teams)test(team+' J'+fixture.round+': resultado conforme al PDF',()=>{
 const data=JSON.parse(fs.readFileSync(path.join(root,'data/'+team+'-rfaf.json'),'utf8'));
 const found=data.matches.filter(m=>m.officialMatchId===fixture.id);
 assert.equal(found.length,1);
 assert.equal(Number(found[0].round),fixture.round);
 assert.deepEqual(found[0].score,fixture.score);
 if(!fixture.score)return;
 assert.equal(found[0].scoreSource,manifest.source);
 const calendar=team==='benjamin-b'?'benjamin':team;
 const ics=fs.readFileSync(path.join(root,'calendario-'+calendar+'.ics'),'utf8').replace(/\r?\n /g,'');
 const event=ics.split('BEGIN:VEVENT').find(s=>s.includes('-'+fixture.round+'@atleticozabal.com'));
 assert.ok(event,'Evento de la jornada');
 assert.ok(event.includes(fixture.score.join('–'))||event.includes('('+fixture.score.join('-')+')'),'Marcador incluido en el calendario');
});
