// Ansicht „Campus“: Gebäudeplan, eingefärbt nach einer Kennzahl, mit Tabelle je Gebäude
import {$, esc, nf0, qm} from '../util.js';
import {S} from '../state.js';
import {nachGebaeude} from '../model.js';
import {GEBAEUDE, NAMEN, ORTE, STRASSEN, UMFELD} from '../campusplan.js';

const KARTE = {
  frei: {name: 'Freie Arbeitsplätze', f: g => g.frei, fmt: x => nf0.format(x)},
  flaeche: {name: 'Fläche', f: g => g.flaeche, fmt: x => qm(x)},
  raeume: {name: 'Räume', f: g => g.raeume, fmt: x => nf0.format(x)}
};
const pfad = p => 'M' + p.trim().split(' ').join('L') + 'Z';

export function renderCampus() {
  const m = KARTE[S.karte], gs = nachGebaeude(S.raeume), by = new Map(gs.map(g => [g.geb, g]));
  const max = Math.max(1, ...gs.map(m.f));
  // Eine Farbe von hell nach dunkel; 0 bleibt blass, damit „genutzt, aber nichts frei“ von „nicht genutzt“ unterscheidbar ist
  const stufe = v => v <= 0 ? 12 : Math.round(25 + 75 * v / max);
  const geb = Object.entries(GEBAEUDE).map(([id, g]) => {
    const d = by.get(id);
    const tip = d ? `Gebäude ${id}\nFreie Arbeitsplätze: ${nf0.format(d.frei)} von ${nf0.format(d.soll)}\nFläche: ${qm(d.flaeche)}\nRäume: ${nf0.format(d.raeume)}` : `Gebäude ${id}\nKeine Räume in den Daten`;
    return `<g class="geb${d ? ' hat' : ''}" ${d ? `data-geb="${id}" tabindex="0" role="button" aria-label="${esc(tip.replace(/\n/g, ', '))}"` : ''} data-tip="${esc(tip)}">` +
      `<path fill-rule="evenodd" d="${g.p.map(pfad).join('')}"${d ? ` style="fill:color-mix(in srgb,var(--s1) ${stufe(m.f(d))}%,var(--card))"` : ''}/>` +
      `<circle cx="${g.l[0]}" cy="${g.l[1]}" r="19"/><text x="${g.l[0]}" y="${g.l[1] + 7}">${id}</text></g>`;
  }).join('');
  $('#cpMap').innerHTML = `<svg viewBox="0 0 1848 1724" role="group" aria-label="Campusplan Westerberg">` +
    UMFELD.map(p => `<path class="umfeld" d="${pfad(p)}"/>`).join('') +
    STRASSEN.map(([w, p]) => `<polyline class="str" stroke-width="${w}" points="${p}"/>`).join('') +
    NAMEN.map(([t, x, y, r]) => `<text class="strn" transform="translate(${x} ${y}) rotate(${r})">${t}</text>`).join('') +
    ORTE.map(o => `<path class="ort" d="${pfad(o.p)}"/><text class="ortn" transform="translate(${o.l[0]} ${o.l[1]}) rotate(${o.d || 0})">${o.name}</text>`).join('') + geb + '</svg>';
  $('#cpLegend').innerHTML = `<span>${m.name}: 0</span><i class="verlauf"></i><span>${m.fmt(max)}</span><span><i class="leer"></i>keine Räume in den Daten</span>`;
  $('#cpTable').innerHTML = '<table><thead><tr><th>Gebäude</th><th class="n">Räume</th><th class="n">Fläche</th><th class="n">Arbeitsplätze</th><th class="n">frei</th></tr></thead><tbody>' +
    gs.map(g => `<tr class="click" data-geb="${esc(g.geb)}" tabindex="0"><td><b>${esc(g.geb)}</b>${GEBAEUDE[g.geb] ? '' : ' <span class="note">nicht auf dem Plan</span>'}</td><td class="n">${nf0.format(g.raeume)}</td><td class="n">${g.ohneFlaeche === g.raeume ? '–' : qm(g.flaeche)}</td><td class="n">${g.apRaeume ? nf0.format(g.soll) : '–'}</td><td class="n">${g.apRaeume ? nf0.format(g.frei) : '–'}</td></tr>`).join('') + '</tbody></table>';
}
