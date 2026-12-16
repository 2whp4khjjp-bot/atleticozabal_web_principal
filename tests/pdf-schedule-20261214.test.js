const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'data/manual-schedules/2026-12-14.json'),'utf8'));
test('Los listados RFAF contienen 23 partidos únicos, sin duplicar los dos derbis',()=>{
 assert.equal(manifest.fixtures.length,23);
 assert.equal(new Set(manifest.fixtures.map(m=>m.id)).size,23);
 assert.equal(manifest.fixtures.filter(m=>m.teams.length===2&&!m.teams.includes('infantil-a')).length,2);
});
for(const fixture of manifest.fixtures)for(const team of fixture.teams)test(team+' J'+fixture.round+' coincide con el PDF oficial',()=>{
 const data=JSON.parse(fs.readFileSync(path.join(root,'data/'+team+'-rfaf.json'),'utf8'));
 const matches=data.matches.filter(m=>Number(m.round)===fixture.round);
 assert.equal(matches.length,1);
 const match=matches[0];
 for(const field of ['date','time','ground'])assert.equal(match[field],fixture[field],field);
 assert.equal(match.officialMatchId,fixture.id);
 assert.ok(match.actaUrl.includes('CodActa='+fixture.id));
 if(fixture.score)assert.deepEqual(match.score,fixture.score);
 if(fixture.referee)assert.equal(match.referee,fixture.referee);
 assert.match(match.time,/^\d{2}:\d{2}$/);
 const calendar=team==='benjamin-b'?'benjamin':team;
 const ics=fs.readFileSync(path.join(root,'calendario-'+calendar+'.ics'),'utf8').replace(/\r?\n /g,'');
 assert.ok(ics.includes('DTSTART;TZID=Europe/Madrid:'+fixture.date.replaceAll('-','')+'T'+fixture.time.replace(':','')+'00'));
});
