const test = require('node:test');
const assert = require('node:assert/strict');
const { reconcileFixture } = require('../scripts/reconcile-juvenil-dh');

const oldSevilla = { date: '2026-10-25', home: 'Sevilla FC', away: 'Atlético Zabal',
  time: '12:30', score: [6, 0], scoreSource: 'Sevilla FC · resultado oficial', actaUrl: 'acta' };
const oldBetis = { date: '2026-12-16', home: 'Real Betis Balompié', away: 'Atlético Zabal',
  time: '19:00', timeSource: 'Real Betis Balompié · agenda oficial', score: null };

test('Sevilla: la jornada no sustituye el 6–0 contrastado por 0–0 ni por vacío', () => {
  for (const score of [[0, 0], null, [4, 0]]) {
    const fresh = { ...oldSevilla, away: 'Atletico Zabal', score, actaUrl: null };
    delete fresh.scoreSource;
    const match = reconcileFixture(fresh, oldSevilla);
    assert.deepEqual(match.score, [6, 0]);
    assert.equal(match.scoreSource, oldSevilla.scoreSource);
    assert.equal(match.actaUrl, 'acta');
  }
});
test('retiene resultados anteriores si faltan; acepta el primer 0–0 y resultados nuevos', () => {
  const fixture = { ...oldSevilla };
  delete fixture.scoreSource;
  assert.deepEqual(reconcileFixture({ ...fixture, score: null }, fixture).score, [6, 0]);
  assert.deepEqual(reconcileFixture({ ...fixture, score: [0, 0] }, fixture).score, [6, 0]);
  assert.deepEqual(reconcileFixture({ ...fixture, score: [0, 0] }, { ...fixture, score: null }).score, [0, 0]);
  assert.deepEqual(reconcileFixture({ ...fixture, score: [2, 1] }, { ...fixture, score: null }).score, [2, 1]);
  assert.deepEqual(reconcileFixture({ ...fixture, score: [7, 0] }, fixture).score, [7, 0]);
});
test('Betis: conserva el horario si viene vacío; admite nuevo horario o cambio de fecha', () => {
  const fresh = { ...oldBetis, time: null };
  delete fresh.timeSource;
  assert.equal(reconcileFixture(fresh, oldBetis).time, '19:00');
  assert.equal(reconcileFixture(fresh, oldBetis).timeSource, oldBetis.timeSource);
  assert.equal(reconcileFixture({ ...fresh, time: '20:00' }, oldBetis).timeSource, undefined);
  assert.equal(reconcileFixture({ ...fresh, date: '2026-12-17' }, oldBetis).time, null);
  assert.equal(reconcileFixture({ ...fresh, home: 'Otro rival' }, oldBetis).time, null);
});
test('conserva también resultados previamente verificados en acta RFEF', () => {
  const previous = { ...oldSevilla, scoreSource: 'acta RFEF 70693276 verificada' };
  const fresh = { ...oldSevilla, score: [1, 0] };
  delete fresh.scoreSource;
  assert.deepEqual(reconcileFixture(fresh, previous).score, [6, 0]);
});
