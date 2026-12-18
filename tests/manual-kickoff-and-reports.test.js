const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
test('Juvenil DH: domingo 20 de diciembre a las 12:00, también en el calendario',()=>{
 const data=JSON.parse(fs.readFileSync(path.join(root,'data/juvenil-dh-rfef.json'),'utf8'));
 const match=data.matches.find(m=>m.round===17);
 assert.equal(match.date,'2026-12-20');
 assert.equal(match.time,'12:00');
 assert.match(match.away,/Sporting Atletico/);
 const ics=fs.readFileSync(path.join(root,'calendario-division-honor.ics'),'utf8');
 const event=ics.split('BEGIN:VEVENT').find(s=>s.includes('UID:zabal-juvenil-dh-17@'));
 assert.ok(event.includes('DTSTART;TZID=Europe/Madrid:20261220T120000'));
});
for(const file of ['proximos-partidos.html','resultados-anteriores.html','calendario-division-honor.html'])test(file+': actas desactivadas sin borrar sus enlaces ni los resultados',()=>{
 const html=fs.readFileSync(path.join(root,file),'utf8');
 assert.match(html,/<html[^>]+data-show-match-reports="false"/);
 assert.ok(html.includes('match.actaUrl'));
 assert.ok(html.includes('match.score'));
 assert.ok(html.includes('assets/site-footer.css?v=20261218'));
 for(const script of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(script[1]);
});
test('La ocultación no afecta al enlace de clasificación',()=>{
 const css=fs.readFileSync(path.join(root,'assets/site-footer.css'),'utf8');
 assert.ok(css.includes('.fixture-actions .official-link:not(.classification)'));
 assert.ok(css.includes('.result-actions .official-link'));
 assert.ok(css.includes('.fixture-actions .acta{display:none!important}'));
});
