// Ansicht „Organisation“: Räume, Flächen und Arbeitsplätze nach den Ebenen der Organisationsstruktur (org.js)
import {$, esc, nf0, pct, qm} from '../../kern/util.js';
import {S} from '../../kern/state.js';
import {OHNE, ORG, orgEbenen, passtOrg} from '../../kern/org.js';
import {tabelleHtml} from '../../kern/liste.js';
import {kennzahlen, nachOrg} from '../model.js';
import {balken, nutzungLegende, raumTabelle} from './gebaeude.js';
import {renderNutzung} from './nutzung.js';

const einheit = (g, i) => g.pfad[i] ? esc(g.pfad[i]) : `<span class="note">ohne ${ORG[i].name}</span>`;

export function renderOrg() {
  const O = S.org, person = O.basis === 'person';
  $('#orBasis').innerHTML = [['person', 'Nutzung durch Personen'], ['raum', 'Zuordnung laut Flächenliste']].map(([v, t]) => `<button data-orgbasis="${v}" class="${v === O.basis ? 'on' : ''}">${t}</button>`).join('');
  $('#nuInhalt').classList.toggle('hidden', !person || !S.personal);
  $('#nuLeer').classList.toggle('hidden', !person || !!S.personal);
  $('#orRaum').classList.toggle('hidden', person);
  if (person) { if (S.personal) renderNutzung(); return; }
  const da = orgEbenen(S.raeume).length > 0;
  $('#orInhalt').classList.toggle('hidden', !da);
  $('#orLeer').classList.toggle('hidden', da);
  if (!da) return;
  const tiefe = ORG.findIndex(e => e.id === O.ebene);
  $('#orSeg').innerHTML = ORG.map(e => `<button data-orgebene="${e.id}" class="${e.id === O.ebene ? 'on' : ''}">${e.mehrzahl}</button>`).join('');
  // Auswahl je Ebene; angeboten wird, was zu den Ebenen darüber passt
  const oben = {};
  $('#orFilter').innerHTML = ORG.map(e => {
    const l = S.raeume.filter(r => passtOrg(r, oben)), werte = [...new Set(l.map(r => r.org[e.id]))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'de'));
    oben[e.id] = O.wahl[e.id];
    const opt = (v, t) => `<option value="${esc(v)}"${v === (O.wahl[e.id] || '') ? ' selected' : ''}>${esc(t)}</option>`;
    return `<label class="ctl">${e.name} <select data-orgwahl="${e.id}">${opt('', 'Alle')}${werte.map(v => opt(v, v)).join('')}${l.some(r => !r.org[e.id]) ? opt(OHNE, `ohne ${e.name}`) : ''}</select></label>`;
  }).join('');

  const liste = S.raeume.filter(r => passtOrg(r, O.wahl)), gs = nachOrg(liste, tiefe), k = kennzahlen(liste);
  const mit = liste.filter(r => ORG.some(e => r.org[e.id])), km = kennzahlen(mit);
  $('#orKpis').innerHTML = [...ORG.map((e, i) => [e.mehrzahl, nf0.format(nachOrg(liste, i).filter(g => g.pfad[i]).length), '']),
    ['Räume mit Zuordnung', nf0.format(km.raeume), `von ${nf0.format(k.raeume)} Räumen der Auswahl`],
    ['Fläche mit Zuordnung', km.ohneFlaeche === km.raeume ? '–' : qm(km.flaeche), k.flaeche ? `${pct(km.flaeche, k.flaeche)} % der Auswahl` : ''],
    ['Büroarbeitsplätze mit Zuordnung', km.apRaeume ? nf0.format(km.soll) : '–', km.apRaeume ? `davon ${nf0.format(km.frei)} frei` : 'keine Angaben']]
    .map(([l, v, d]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="d">${d}</div></div>`).join('');

  const mitFl = gs.filter(g => g.flaeche && g.pfad.some(Boolean)).sort((a, b) => b.flaeche - a.flaeche), max = Math.max(1, ...mitFl.map(g => g.flaeche));
  const ziel = g => `data-orgpfad="${esc(JSON.stringify(g.pfad))}" tabindex="0"`;
  $('#orLegend').innerHTML = nutzungLegende(mitFl.flatMap(g => g.liste));
  $('#orBars').innerHTML = mitFl.map(g => `<div class="bz breit click" ${ziel(g)}><b>${einheit(g, tiefe)}</b><div class="bahn">${balken(g.liste, g.flaeche / max * 100)}</div><span>${qm(g.flaeche)}</span></div>`).join('')
    || '<p class="note">Für diese Auswahl sind keine Flächen mit Zuordnung hinterlegt.</p>';

  const gebs = g => [...new Set(g.liste.map(r => r.geb))].join(', ');
  $('#orTable').innerHTML = tabelleHtml('org-' + O.ebene, [
    ...ORG.slice(0, tiefe + 1).map((e, i) => ({id: e.id, t: e.name, w: g => g.pfad[i], z: g => einheit(g, i)})),
    {id: 'geb', t: 'Gebäude', w: gebs}, {id: 'raeume', t: 'Räume', n: true, w: g => g.raeume, z: g => nf0.format(g.raeume)},
    {id: 'flaeche', t: 'Fläche', n: true, w: g => g.ohneFlaeche === g.raeume ? null : g.flaeche, z: g => g.ohneFlaeche === g.raeume ? '–' : qm(g.flaeche)},
    {id: 'soll', t: 'Arbeitsplätze', n: true, w: g => g.apRaeume ? g.soll : null, z: g => g.apRaeume ? nf0.format(g.soll) : '–'},
    {id: 'frei', t: 'frei', n: true, w: g => g.apRaeume ? g.frei : null, z: g => g.apRaeume ? nf0.format(g.frei) : '–'}
  ], gs, {zeile: g => `class="click" ${ziel(g)}`});
  $('#orCount').textContent = `${nf0.format(liste.length)} Räume`;
  $('#orList').innerHTML = raumTabelle('orgRaeume', liste);
}
/** Einheit aus Tabelle oder Balken wählen und, wenn vorhanden, die nächste Ebene zeigen */
export function waehleOrg(pfad) {
  S.org.wahl = Object.fromEntries(pfad.map((v, i) => [ORG[i].id, v || OHNE]));
  S.org.ebene = ORG[Math.min(pfad.length, ORG.length - 1)].id;
}
export function waehleOrgEbene(id, wert) {
  const i = ORG.findIndex(e => e.id === id);
  ORG.slice(i).forEach(e => { delete S.org.wahl[e.id]; });
  if (wert) S.org.wahl[id] = wert;
}
