// Función autocontenida para ejecutarla también dentro de page.evaluate.
function snapshotRoundResults() {
  return [...document.querySelectorAll('table tr')].map(row => {
    const cells = [...row.children]
      .filter(cell => cell.tagName === 'TD');
    if (cells.length !== 3) return null;
    const scoreHeading = cells[1].querySelector('h4,strong');
    const scoreParts = [...(scoreHeading?.querySelectorAll('.wid2_resultado_cerrada') || [])]
      .slice(0, 2);
    const readGoal = part => {
      // RFAF representa algunos goles con una clase fa-N y deja texto señuelo oculto.
      const digits = [...part.querySelectorAll('i')]
        .map(icon => [...icon.classList]
          .map(name => name.match(/^fa-(\d{1,2})$/)?.[1])
          .find(value => value !== undefined))
        .filter(value => value !== undefined);
      // Conservar todos los dígitos, incluso si se repiten (11, 22...).
      // El texto visible puede contener señuelos: las clases tienen prioridad.
      if (digits.length) {
        const value = digits.join('');
        return /^\d{1,2}$/.test(value) ? value : '';
      }
      const visible = (part.innerText || '').trim();
      return /^\d{1,2}$/.test(visible) ? visible : '';
    };
    const score = scoreParts.length === 2
      ? readGoal(scoreParts[0]) + ' - ' + readGoal(scoreParts[1])
      : (scoreHeading?.innerText || '');
    const actaLink = [...row.querySelectorAll('a')].find(link =>
      /NFG_CmpPartido/i.test(link.href) || /acta del partido/i.test(link.innerText || ''));
    return {
      home: (cells[0].innerText || '').replace(/\s+/g, ' ').trim(),
      score: score.replace(/\s+/g, ' ').trim(),
      away: (cells[2].innerText || '').replace(/\s+/g, ' ').trim(),
      actaUrl: actaLink?.href || null
    };
  }).filter(row => row && row.home && row.away);

}
module.exports = { snapshotRoundResults };
