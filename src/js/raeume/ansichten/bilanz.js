// Ansicht „Flächenbilanz“ und die Erläuterung der DIN 277
import {$, esc, nf0, nf2, pct, qm, toCsv} from '../../kern/util.js';
import {S} from '../../kern/state.js';
import {sortiere, tabelleHtml} from '../../kern/liste.js';
import {bilanzNach, bilanzSumme, DIN277, dinGruppe, FORSCHUNG, istNuf, merkmalWerte, NUTZFORM, passtBilanz, RECHT} from '../bilanz.js';

const MAX_LISTE = 1500;   // längere Listen machen den Browser träge
const GRUPPEN = {geb: 'Gebäude', lieg: 'Liegenschaft', org: 'Org.-Zuordnung'};
const FARBE = {Eigentum: '--s1', Anmietung: '--s2'};
const rechtFarbe = v => `var(${FARBE[v] || '--s0'})`;
const flaecheOder = v => v ? qm(v) : '–';
const auswahl = () => S.bilanz.filter(z => passtBilanz(z, S.bil));
/** Spalten mit der Fläche je Merkmal (Rechtsverhältnis oder Nutzung) */
const merkmalSpalten = (feld, werte) => werte.map(v => ({id: feld + werte.indexOf(v), t: esc(v), n: true, w: g => g[feld][v] || null, z: g => flaecheOder(g[feld][v])}));
const summenZeile = (titel, s, werte, spanne = 1) => `<tr class="tot"><td colspan="${spanne}">${titel}</td><td class="n">${nf0.format(s.raeume)}</td><td class="n">${qm(s.flaeche)}</td>${werte}</tr>`;
const zellen = (s, feld, werte) => werte.map(v => `<td class="n">${flaecheOder(s[feld][v])}</td>`).join('');

export function renderBilanz() {
  const da = S.bilanz.length > 0, W = S.bil;
  $('#blInhalt').classList.toggle('hidden', !da);
  $('#blLeer').classList.toggle('hidden', da);
  if (!da) return;
  const rechte = merkmalWerte(S.bilanz, 'recht', RECHT), formen = merkmalWerte(S.bilanz, 'form', NUTZFORM);
  const inOrg = S.bilanz.filter(z => !W.org || z.org === W.org), gebs = merkmalWerte(inOrg, 'geb');
  if (W.geb && !gebs.includes(W.geb)) W.geb = '';
  $('#blFilter').innerHTML = [['org', 'Org.-Zuordnung', 'Ganze Hochschule', merkmalWerte(S.bilanz, 'org')], ['geb', 'Gebäude', 'Alle', gebs], ['recht', 'Rechtsverhältnis', 'Alle', rechte], ['form', 'Nutzung', 'Alle', formen]]
    .map(([f, t, alle, l]) => `<label class="ctl">${t} <select data-bilwahl="${f}"><option value="">${alle}</option>${l.map(v => `<option${v === W[f] ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`).join('');

  const liste = auswahl(), s = bilanzSumme(liste), anteil = v => `${pct(v || 0, s.flaeche)} % der Fläche`;
  const fremd = s.flaeche - (s.form.Eigennutzung || 0) - (s.form[FORSCHUNG] || 0);
  $('#blKpis').innerHTML = [['Fläche', qm(s.flaeche), `${nf0.format(s.raeume)} Räume`], ...RECHT.map(r => [r, flaecheOder(s.recht[r]), anteil(s.recht[r])]),
    ['Forschung, drittmittelfinanziert', flaecheOder(s.form[FORSCHUNG]), anteil(s.form[FORSCHUNG])], ['Vermietet oder überlassen', flaecheOder(fremd), anteil(fremd)]]
    .map(([l, v, d]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="d">${d}</div></div>`).join('');

  // Nutzung × Rechtsverhältnis
  const rs = merkmalWerte(liste, 'recht', RECHT), raeume = {id: 'raeume', t: 'Räume', n: true, w: g => g.raeume, z: g => nf0.format(g.raeume)}, flaeche = {id: 'flaeche', t: 'Fläche', n: true, w: g => g.flaeche, z: g => flaecheOder(g.flaeche)};
  const anteilSp = {id: 'anteil', t: 'Anteil', n: true, w: g => g.flaeche, z: g => pct(g.flaeche, s.flaeche) + ' %'};
  $('#blMatrix').innerHTML = tabelleHtml('bilNutzung', [{id: 'wert', t: 'Nutzung', w: g => g.wert}, raeume, flaeche, ...merkmalSpalten('recht', rs), anteilSp],
    bilanzNach(liste, 'form', merkmalWerte(liste, 'form', NUTZFORM)), {fuss: summenZeile('Summe', s, zellen(s, 'recht', rs) + '<td class="n"></td>')});

  // DIN 277: alle Gruppen der Norm, dazu unbekannte Werte aus den Daten
  const ids = [...DIN277.map(d => d.id), ...merkmalWerte(liste, 'din').filter(v => !dinGruppe(v))];
  const nuf = bilanzSumme(liste.filter(z => istNuf(z.din)));
  $('#blDin').innerHTML = tabelleHtml('bilDin', [{id: 'wert', t: 'Gruppe', nw: true, w: g => ids.indexOf(g.wert), z: g => `<b>${esc(g.wert)}</b>`},
    {id: 'name', t: 'Bezeichnung', w: g => dinGruppe(g.wert)?.name || 'unbekannt'}, raeume, flaeche, ...merkmalSpalten('recht', rs), anteilSp],
  bilanzNach(liste, 'din', ids), {fuss: summenZeile('Nutzungsfläche (NUF 1 bis 7 und SF)', nuf, zellen(nuf, 'recht', rs) + `<td class="n">${pct(nuf.flaeche, s.flaeche)} %</td>`, 2) + summenZeile('Summe', s, zellen(s, 'recht', rs) + '<td class="n"></td>', 2)});
  $('#blDinHinweis').classList.toggle('hidden', !W.org || liste.some(z => z.din === 'VF' || z.din === 'TF'));

  // Gebäude, Liegenschaften oder Einheiten im Vergleich
  $('#blSeg').innerHTML = Object.entries(GRUPPEN).map(([f, t]) => `<button data-bilgruppe="${f}" class="${f === W.gruppe ? 'on' : ''}">${t}</button>`).join('');
  const gs = bilanzNach(liste, W.gruppe), gross = [...gs].filter(g => g.flaeche).sort((a, b) => b.flaeche - a.flaeche), max = Math.max(1, ...gross.map(g => g.flaeche));
  const ziel = g => W.gruppe === 'lieg' ? '' : `class="click" data-bilziel="${esc(g.wert)}" tabindex="0"`;
  $('#blLegend').innerHTML = rs.map(r => `<span><i style="background:${rechtFarbe(r)}"></i>${esc(r)}</span>`).join('');
  $('#blBars').innerHTML = gross.slice(0, 30).map(g => `<div class="bz breit"><b>${esc(g.wert)}</b><div class="bahn"><div class="stapel" style="width:${g.flaeche / max * 100}%">` +
    rs.filter(r => g.recht[r]).map(r => `<i style="flex:${g.recht[r]} 1 0;background:${rechtFarbe(r)}" data-tip="${esc(`${g.wert}: ${r}\n${qm(g.recht[r])} (${pct(g.recht[r], g.flaeche)} %)`)}"></i>`).join('') + `</div></div><span>${qm(g.flaeche)}</span></div>`).join('') +
    (gross.length > 30 ? `<p class="note">Gezeigt sind die 30 größten von ${gross.length}. Die Tabelle enthält alle.</p>` : '');
  $('#blGruppen').innerHTML = tabelleHtml('bilGruppe-' + W.gruppe, gruppenSpalten(liste), gs, {zeile: ziel, fuss: summenZeile('Summe', s, zellen(s, 'recht', rs) + zellen(s, 'form', merkmalWerte(liste, 'form', NUTZFORM)))});

  $('#blCount').textContent = `${nf0.format(liste.length)} Einträge`;
  $('#blListe').innerHTML = liste.length > MAX_LISTE ? `<p class="note">Die Liste wird ab ${nf0.format(MAX_LISTE)} Einträgen nicht mehr gezeigt. Bitte oben ein Gebäude oder eine Einheit wählen.</p>` : tabelleHtml('bilListe', [
    {id: 'raum', t: 'Raum', nw: true, w: z => z.rang, z: z => `<b>${esc(z.raum)}</b>`}, {id: 'bez', t: 'Bezeichnung', w: z => z.bez}, {id: 'din', t: 'DIN 277', nw: true, w: z => z.din},
    {id: 'recht', t: 'Rechtsverhältnis', w: z => z.recht}, {id: 'form', t: 'Nutzung', w: z => z.form}, {id: 'org', t: 'Org.-Zuordnung', w: z => z.org},
    {id: 'flaeche', t: 'Fläche (Anteil)', n: true, w: z => z.flaeche || null, z: z => z.flaeche ? nf2.format(z.flaeche) + ' m²' : '–'}
  ], liste, {zeile: z => S.raeume.some(r => r.key === z.key) ? `class="click" data-raum="${esc(z.key)}" tabindex="0"` : ''});
}
const gruppenSpalten = liste => [{id: 'wert', t: GRUPPEN[S.bil.gruppe], w: g => g.wert}, {id: 'raeume', t: 'Räume', n: true, w: g => g.raeume, z: g => nf0.format(g.raeume)},
  {id: 'flaeche', t: 'Fläche', n: true, w: g => g.flaeche, z: g => flaecheOder(g.flaeche)},
  ...merkmalSpalten('recht', merkmalWerte(liste, 'recht', RECHT)), ...merkmalSpalten('form', merkmalWerte(liste, 'form', NUTZFORM))];
export function bilanzCsv() {
  const liste = auswahl(), rs = merkmalWerte(liste, 'recht', RECHT), fs = merkmalWerte(liste, 'form', NUTZFORM), rund = x => Math.round((x || 0) * 100) / 100;
  const zeile = (t, g) => [t, g.raeume, rund(g.flaeche), ...rs.map(r => rund(g.recht[r])), ...fs.map(f => rund(g.form[f]))];
  return toCsv([[GRUPPEN[S.bil.gruppe], 'Räume', 'Fläche m²', ...rs.map(r => r + ' m²'), ...fs.map(f => f + ' m²')],
    ...sortiere('bilGruppe-' + S.bil.gruppe, gruppenSpalten(liste), bilanzNach(liste, S.bil.gruppe)).map(g => zeile(g.wert, g)), zeile('Summe', bilanzSumme(liste))]);
}

/** Erläuterung der Flächengliederung, erreichbar aus Flächenbilanz, Gebäude & Flächen und Raumfenster */
export function zeigeDin() {
  $('#dinBody').innerHTML = `<p>Die DIN 277 legt fest, wie Grundflächen von Gebäuden ermittelt und nach ihrer Nutzung gegliedert werden. Dadurch lassen sich Flächen verschiedener Gebäude und Einheiten vergleichen.</p>
    <div class="dinbaum"><div><b>Brutto-Grundfläche (BGF)</b><span class="note">gesamte Grundfläche aller Geschosse</span></div>
      <div class="e1"><b>Konstruktions-Grundfläche (KGF)</b><span class="note">Wände, Stützen; nicht in den Daten</span></div>
      <div class="e1"><b>Netto-Raumfläche (NRF)</b><span class="note">alle nutzbaren und begehbaren Räume</span></div>
      <div class="e2"><b>Nutzungsfläche (NUF 1 bis 7)</b><span class="note">dient dem Zweck des Gebäudes</span></div>
      <div class="e2"><b>Technikfläche (TF)</b><span class="note">versorgt das Gebäude</span></div>
      <div class="e2"><b>Verkehrsfläche (VF)</b><span class="note">erschließt das Gebäude</span></div></div>
    <table><thead><tr><th>Gruppe</th><th>Bezeichnung</th><th>Beispiele aus der Hochschule</th></tr></thead><tbody>${DIN277.map(d => `<tr><td class="nw"><b>${d.id}</b></td><td>${d.name}</td><td>${d.text}</td></tr>`).join('')}</tbody></table>
    <h3>Hinweise zu den Daten</h3><ul>
      <li>Die erste Ziffer der „DIN 277-1 ID“ nennt die Gruppe: 1 bis 7 Nutzungsfläche, 8 Technikfläche, 9 Verkehrsfläche. Die weiteren Ziffern verfeinern sie.</li>
      <li>Maßgeblich ist, wofür der Raum eingestuft ist, nicht wie er heißt. Ein PC-Pool ist NUF 5, auch wenn er „Labor“ genannt wird.</li>
      <li>Die Farben im Reiter „Gebäude &amp; Flächen“ folgen einer eigenen, feineren Einteilung nach der Raumbezeichnung. Die DIN-Gruppe dient dort nur als Ersatz, wenn die Bezeichnung nichts hergibt.</li>
      <li>Aktuelle Ausgabe ist die DIN 277:2021-08. Sie hat die in den Daten genannte DIN 277-1 abgelöst, die Gruppen NUF 1 bis 7 sind geblieben.</li></ul>`;
  $('#dinDlg').showModal();
}
