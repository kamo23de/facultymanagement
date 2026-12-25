// Ansicht „Freie Plätze“: freie Kapazitäten an Büroarbeitsplätzen
import {$, esc, nf0, pct, toCsv} from '../../kern/util.js';
import {S} from '../../kern/state.js';
import {einheitenText, pebenen, raumEinheiten} from '../../kern/personal.js';
import {kennzahlen, nachGebaeude} from '../model.js';
import {raumTabelle, sortiereRaeume} from './gebaeude.js';

const apListe = () => S.raeume.filter(r => r.soll != null);
export function freieRaeume() {
  const q = S.frei.suche.trim().toLowerCase();
  return apListe().filter(r => r.frei >= S.frei.min && (!S.frei.geb || r.geb === S.frei.geb) && (!q || `${r.label} ${r.key} ${r.name} ${einheitenText(r)}`.toLowerCase().includes(q)))
    .sort((a, b) => b.frei - a.frei || a.key.localeCompare(b.key));
}
export function renderFrei() {
  const l = apListe(), k = kennzahlen(l), gs = nachGebaeude(l);
  $('#frKpis').innerHTML = [['Arbeitsplätze', k.soll, `in ${nf0.format(k.apRaeume)} Räumen`], ['belegt', k.belegt, `${pct(k.belegt, k.soll)} % der Arbeitsplätze`],
    ['frei', k.frei, `in ${nf0.format(l.filter(r => r.frei > 0).length)} Räumen`], ['ganz leere Räume', l.filter(r => r.soll > 0 && r.belegt === 0).length, ''],
    ['überzählig belegt', k.ueber, k.ueber ? `in ${nf0.format(l.filter(r => r.ueber > 0).length)} Räumen, nicht mit freien Plätzen verrechnet` : '']]
    .map(([a, v, d]) => `<div class="kpi"><div class="l">${a}</div><div class="v">${nf0.format(v)}</div><div class="d">${d}</div></div>`).join('');
  const max = Math.max(1, ...gs.map(g => Math.max(g.soll, g.belegt)));
  $('#frBars').innerHTML = !gs.length ? '<p class="note">Keine Angaben zu Arbeitsplätzen.</p>' : gs.map(g => {
    const besetzt = g.belegt - g.ueber;   // belegte reguläre Plätze; besetzt + frei = Soll
    return `<div class="bz click" data-frgeb="${esc(g.geb)}" tabindex="0"><b>${esc(g.geb)}</b><div class="bahn"><div class="stapel" style="width:${g.soll / max * 100}%" data-tip="${esc(`Gebäude ${g.geb}\n${g.frei} frei, ${besetzt} belegt von ${g.soll}${g.ueber ? `\n${g.ueber} überzählig belegt` : ''}`)}">` +
      `${besetzt ? `<i style="flex:${besetzt} 1 0;background:var(--s0)"></i>` : ''}${g.frei ? `<i style="flex:${g.frei} 1 0;background:var(--s1)"></i>` : ''}</div></div><span><b>${g.frei}</b> von ${g.soll}</span></div>`;
  }).join('');
  if (S.frei.geb && !gs.some(g => g.geb === S.frei.geb)) S.frei.geb = '';
  $('#frGeb').innerHTML = '<option value="">Alle Gebäude</option>' + gs.map(g => `<option${g.geb === S.frei.geb ? ' selected' : ''}>${esc(g.geb)}</option>`).join('');
  $('#frMin').value = S.frei.min;
  renderFreiListe();
}
export function renderFreiListe() {
  const l = freieRaeume();
  $('#frCount').textContent = `${nf0.format(l.length)} Räume mit ${nf0.format(l.reduce((t, r) => t + r.frei, 0))} freien Arbeitsplätzen`;
  $('#frList').innerHTML = l.length ? raumTabelle('freiRaeume', l) : '<p class="note">Kein Raum passt zur Auswahl.</p>';
}
export const freiCsv = () => { const E = pebenen(S.personal); return toCsv([['Raum', 'Gebäude', 'Bezeichnung', 'Fläche m²', 'Soll', 'Belegt', 'Frei', ...E.map(e => e.name)], ...sortiereRaeume('freiRaeume', freieRaeume()).map(r => [r.label, r.geb, r.name, r.flaeche, r.soll, r.belegt, r.frei, ...E.map(e => raumEinheiten(r, e.id).join(', '))])]); };
