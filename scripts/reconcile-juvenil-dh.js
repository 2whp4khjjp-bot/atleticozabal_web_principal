// Merge a fresh fixture with earlier data only if it is still the same match.
const team = name => String(name || '').normalize('NFD').replace(/\p{M}/gu, '')
  .toLowerCase().replace(/[^a-z0-9]/g, '');
const validScore = score => Array.isArray(score) && score.length === 2 &&
  score.every(goal => Number.isInteger(goal) && goal >= 0);
const protectedScore = source => /acta RFEF .* verificada/i.test(source || '') ||
  /^(Sevilla FC|Real Betis Balompié|Atlético Zabal) · resultado oficial$/.test(source || '');

function reconcileFixture(fresh, previous) {
  const match = { ...fresh };
  if (!previous || previous.date !== match.date ||
      team(previous.home) !== team(match.home) || team(previous.away) !== team(match.away)) return match;

  if (!match.time) {
    match.time = previous.time || null;
    if (match.time && previous.timeSource) match.timeSource = previous.timeSource;
  } else if (match.time === previous.time && previous.timeSource) {
    match.timeSource = previous.timeSource;
  }
  if (!match.ground && previous.ground) match.ground = previous.ground;
  if (!match.actaUrl && previous.actaUrl) match.actaUrl = previous.actaUrl;

  if (validScore(previous.score) &&
      (!validScore(match.score) || protectedScore(previous.scoreSource) ||
       (match.score[0] === 0 && match.score[1] === 0 && previous.score.some(goal => goal > 0)))) {
    match.score = previous.score;
    if (previous.scoreSource) match.scoreSource = previous.scoreSource;
  } else if (validScore(previous.score) && validScore(match.score) &&
      previous.score.every((goal, index) => goal === match.score[index]) && previous.scoreSource) {
    match.scoreSource = previous.scoreSource;
  }
  return match;
}

module.exports = { reconcileFixture };
