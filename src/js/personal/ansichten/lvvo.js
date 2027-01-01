// Ansicht Lehrverpflichtung (LVVO Niedersachsen, Fachhochschulen)
import {$, $$, esc, nf0, nf2, r2} from '../../kern/util.js';
import {inContract} from '../../kern/vertrag.js';
import {css, fmtD, nf1, parseIso, semIdx, semLabel, semStart, sumR} from '../util.js';
import {PS} from '../state.js';
import {lvvoFassung} from '../lvvo.js';
import {catColor, clusterOf} from '../parse.js';
import {clusterList, used} from '../model.js';
import {einheitenAuswahl} from './einheitenauswahl.js';
import {clusterLink, feinsteEinheit} from './oe-fenster.js';
import {showPerson} from './person.js';
import {axis, barDs, legendHtml, mkChart} from '../charts.js';
import {lvvo, lvvoStats} from '../teaching.js';

export function renderLvvo() {
  const cur = semIdx(PS.today), sel = $('#lvWhen'), prev = sel.value;
  sel.innerHTML = `<option value="today">heute (${fmtD(PS.today)})</option>` + Array.from({length: 20}, (_, j) => cur + 1 + j).map(i => `<option value="${i}">${semLabel(i)}</option>`).join('');
  sel.value = [...sel.options].some(o => o.value === prev) ? prev : 'today';
  const D = sel.value === 'today' ? PS.today : semStart(+sel.value);
  const A = einheitenAuswahl('lv', r => inContract(r, D)), {cf, lf, ef, oef, pf, inAuswahl} = A;   // Einheiten nur mit Vertrag am Stichtag
  const F = lvvoFassung(D), nf = v => nf1.format(v), lvs = v => nf(v) + ' LVS';

  const hasDep = 'deputat' in PS.colMap, hasErm = !!PS.raw.erm;
  $('#lvMissing').innerHTML = [!hasDep ? 'ℹ Ohne Spalte <b>Deputat</b> zählt die Lehre der WiMi mit 0 LVS. Professuren und LfbA werden nach der LVVO gerechnet.' : '',
    !hasErm ? 'ℹ Kein Blatt <b>Ermäßigungen</b> gefunden – es werden keine Ermäßigungen berücksichtigt.' : ''].filter(Boolean).join('<br>');
  $('#lvMissing').classList.toggle('hidden', hasDep && hasErm);

  const mitErm = $('#lvErm').checked = PS.mitErm;
  const act = used().filter(r => inContract(r, D) && inAuswahl(r));
  const st = lvvoStats(act, D);
  const pctOfRegel = v => st.regel ? nf(r2(v / st.regel * 100)) + ' %' : '–';
  $('#lvSub').textContent = `Stand ${fmtD(D)}${sel.value === 'today' ? '' : ' (' + semLabel(+sel.value) + ')'}${A.titel} · ${F.titel}, ${F.fassung}.${mitErm ? '' : ' Genehmigte Freistellungen sind nicht berücksichtigt: Das Soll entspricht der Regellehrverpflichtung.'}`;
  $('#lvKpis').innerHTML = [
    ['Regellehrverpflichtung', lvs(st.regel), `Professuren und LfbA, anteilig nach VZÄ (${(st.byGruppe.prof || {}).n || 0} Professuren, ${((st.byGruppe.lfba20 || {}).n || 0) + ((st.byGruppe.lfba24 || {}).n || 0)} LfbA)`],
    ['Ermäßigungen', lvs(st.erm), `${pctOfRegel(st.erm)} der Regellehrverpflichtung${mitErm ? '' : ', nicht abgezogen'}`],
    ['Soll Professuren und LfbA', lvs(st.soll), mitErm ? 'Regellehrverpflichtung abzüglich Ermäßigungen' : 'Regellehrverpflichtung ohne Abzug der Ermäßigungen'],
    ['Lehre der WiMi', lvs(st.wimi), `festgelegt (Deputat); Höchstlehrverpflichtung ${lvs(st.wimiHoechst)}`],
    ['Lehrverpflichtung gesamt', lvs(st.lehre), 'LVS je Semester'],
  ].map(([l, v, d]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="d">${d}</div></div>`).join('');

  // ---- je Cluster ----
  const cls = clusterList().filter(c => act.some(r => clusterOf(r) === c));
  const cs = Object.fromEntries(cls.map(c => [c, lvvoStats(act.filter(r => clusterOf(r) === c), D)]));
  const part = (o, keys) => sumR(keys, k => (o.byGruppe[k] || {}).soll || 0);
  const series = [['Professuren', ['prof'], catColor('Professor/in')], ['LfbA', ['lfba20', 'lfba24'], catColor('LfbA')], ['WiMi', ['wimi', 'wimiQ'], catColor('WiMi')]];
  $('#lgLvCl').innerHTML = legendHtml([...series.map(([l, , c]) => [c, l]), ...(mitErm ? [[css('--muted'), 'Ermäßigungen']] : [])]);
  $('#lvClBox').style.height = Math.max(200, cls.length * 44 + 60) + 'px';
  mkChart('cLvCl', {type: 'bar', data: {labels: cls, datasets: [
    ...series.map(([l, keys, c]) => barDs(l, cls.map(k => part(cs[k], keys)), c, {stack: 's'})),
    ...(mitErm ? [barDs('Ermäßigungen', cls.map(k => cs[k].erm), css('--muted'), {stack: 's'})] : []),   // sonst schon im Soll enthalten
  ]}, options: {indexAxis: 'y', scales: {x: axis({stacked: true, beginAtZero: true, title: {display: true, text: 'LVS je Semester'}}), y: axis({stacked: true, grid: {display: false}})},
    plugins: {tooltip: {mode: 'index', filter: x => x.raw > 0, callbacks: {label: c => ` ${c.dataset.label}: ${lvs(c.raw)}`}}}}});

  const head = '<tr><th>Cluster</th><th class="n">Personen</th><th class="n">Regellehr­verpflichtung</th><th class="n">Ermäßigungen</th><th class="n">Soll Prof./LfbA</th><th class="n">Lehre WiMi</th><th class="n">Höchst WiMi</th><th class="n">Gesamt</th><th class="n">Quote § 9</th></tr>';
  const row = (lbl, o, cls_) => `<tr${cls_ ? ` class="${cls_}"` : ''}><td>${lbl}</td><td class="n">${nf0.format(o.n)}</td><td class="n">${nf(o.regel)}</td><td class="n">${nf(o.erm)}</td><td class="n">${nf(o.soll)}</td><td class="n">${nf(o.wimi)}</td><td class="n">${nf(o.wimiHoechst)}</td><td class="n"><b>${nf(o.lehre)}</b></td><td class="n">${o.p9Quote == null ? '–' : nf(o.p9Quote) + ' %'}</td></tr>`;
  $('#lvTable').innerHTML = `<table>${head}${cls.map(c => row(clusterLink(c, D), cs[c])).join('')}${row(pf || lf || ef || oef ? 'Auswahl gesamt' : cf ? 'Cluster gesamt' : 'Fakultät gesamt', st, 'tot')}</table>` +
    `<p class="note">LVS je Semester. Soll = Regellehrverpflichtung (anteilig nach VZÄ) ${mitErm ? 'abzüglich' : 'ohne Abzug der'} Ermäßigungen. Lehre WiMi = Spalte „Deputat“; die LVVO nennt für WiMi nur eine Höchstlehrverpflichtung.</p>`;

  // ---- je Person (sortierbar) ----
  LV_LIST = {people: act.map(r => ({r, x: lvvo(r, D, {mitErm})})).filter(o => lvPflicht(o.x) > 0.005), F, cf, D};
  drawLvPersons();

  // ---- Regelwerk ----
  const gr = Object.values(F.gruppen).filter(g => g.art !== 'keine');
  $('#lvRules').innerHTML = `<p class="note" style="margin-top:0">${esc(F.titel)} · ${esc(F.fassung)} · gültig ab ${fmtD(parseIso(F.gueltigAb))} · Quelle: <a href="${esc(F.quelle)}" target="_blank" rel="noopener">${esc(F.quelle)}</a></p>` +
    `<div class="layout-grid"><div><h3 class="layout-h">Lehrverpflichtung je Semester</h3><table class="layout">${gr.map(g => `<tr><td>${esc(g.label)}</td><td>${g.lvs} LVS ${g.art === 'regel' ? '(Regel)' : '(höchstens)'} · ${g.ref}</td></tr>`).join('')}` +
    `<tr><td>Teilzeit</td><td>anteilig nach VZÄ · § 2 Abs. 3</td></tr></table></div>` +
    `<div><h3 class="layout-h">Ermäßigungen</h3><table class="layout">${F.gruende.map(g => `<tr><td>${esc(g.label)}</td><td>${g.maxPct ? `bis ${g.maxPct} % · ` : ''}${g.ref}</td></tr>`).join('')}` +
    `<tr><td>Je Professur nach § 9</td><td>höchstens ${F.p9.profMax} LVS, für Forschung/Entwicklung/Transfer ${F.p9.profMaxForschung} LVS · ${F.p9.ref}</td></tr></table></div></div>` +
    `<p class="note">Annahmen dieser Auswertung: LfbA ab E13/A13 gehören zum zweiten Einstiegsamt (20 LVS), darunter 24 LVS. Befristete WiMi werden als „auch zur Weiterqualifikation beschäftigt“ gewertet (höchstens 4 LVS), unbefristete mit höchstens 8 LVS. ` +
    `Abweichungen lassen sich je Person in der Spalte „LVVO-Gruppe“ eintragen (Professur, LfbA 20, LfbA 24, WiMi, WiMi Qualifikation, keine). Ermäßigungen in Prozent beziehen sich auf die anteilige Lehrverpflichtung der Person. ` +
    `Die LVVO nennt das Dekanat nicht; seine Freistellung stützt sich auf das Niedersächsische Hochschulgesetz (NHG) und die Grundordnung der Hochschule. Sie zählt nicht zur Quote nach § 9 und hat hier keine Höchstgrenze. Ein Prodekanat zählt als Aufgabe nach § 9.</p>`;
}

/* ---------- Lehrverpflichtung je Person: sortierbare Tabelle ---------- */
// Spalten: Schlüssel, Überschrift, Sortierwert (null = leer, steht immer am Ende), Zahl?
// Abweichung wie angezeigt: Professuren/LfbA Deputat − Soll nach Ermäßigungen (unabhängig vom Schalter für Freistellungen); WiMi nur über der Höchstlehrverpflichtung
const lvDiff = x => x.deputat == null ? null : x.gruppe.art === 'regel' ? r2(x.deputat - x.sollLvvo) : x.gruppe.art === 'hoechst' && x.deputat > x.basis + 0.005 ? r2(x.deputat - x.basis) : null;
// Die Einheit ist die feinste eingeschaltete Ebene (SAP-OE, sonst Labor oder Laborbereich)
const lvCols = () => { const E = feinsteEinheit(); return [
  ['name', 'Name', o => [o.r.name, o.r.vorname].filter(Boolean).join(', ')],
  ...(E ? [['oe', E.name, o => E.von(o.r)]] : []),
  ['gruppe', 'LVVO-Gruppe', o => o.x.gruppe.label],
  ['vz', 'VZÄ', o => o.x.anteil, true],
  ['basis', 'Regel / Höchst', o => o.x.basis, true],
  ['erm', 'Ermäßigungen', o => o.x.ermSum || null, true],
  ['soll', 'Soll', o => o.x.soll, true],
  ['deputat', 'Deputat', o => o.x.deputat, true],
  ['abw', 'Abweichung', o => lvDiff(o.x), true],
]; };
let LV_LIST = {people: [], F: null, cf: null, D: null};
/** Lehrverpflichtung vor Ermäßigungen: Professuren/LfbA Regellehrverpflichtung (anteilig), WiMi und Sonstige das Deputat. */
export const lvPflicht = x => x.gruppe.art === 'regel' ? x.basis : x.gruppe.art === 'keine' ? 0 : (x.deputat ?? 0);
const LV_OPEN = new Map();   // Cluster → aufgeklappt? (bleibt beim Neuzeichnen erhalten)
export const LV_SORT = {key: null, dir: 1};   // key null: Grundordnung (Cluster, Gruppe, Name)
export function setLvSort(k) { toggleSort(LV_SORT, k); }
/** Sortierte Kopie einer Liste nach Spalte key (cols: [Schlüssel, Überschrift, Wert, Zahl?]): auf- (dir 1) oder
 *  absteigend (dir −1); leere Werte (null) stehen immer am Ende; Gleichstand und key null: Grundordnung base. */
export function sortByCols(list, cols, key, dir, base) {
  const col = cols.find(c => c[0] === key);
  if (!col) return [...list].sort(base);
  const v = col[2];
  return [...list].sort((a, b) => {
    const x = v(a), y = v(b);
    if (x == null || y == null) return (x == null) - (y == null) || base(a, b);
    const c = col[3] ? x - y : String(x).localeCompare(String(y), 'de');
    return dir * c || base(a, b);
  });
}
/** Umschalten wie bei einer Tabelle: neue Spalte aufsteigend, dieselbe Spalte erneut → Richtung umkehren. */
export const toggleSort = (state, k) => { if (state.key === k) state.dir = -state.dir; else { state.key = k; state.dir = 1; } };
export const sortHead = (cols, state) => `<tr>${cols.map(([k, l, , num]) => `<th class="sortable${num ? ' n' : ''}" data-k="${k}" title="Sortieren – erneuter Klick kehrt die Richtung um">${l}${state.key === k ? (state.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr>`;
/** Sortierte Kopie: gewählte Spalte auf- oder absteigend, leere Werte am Ende, sonst Grundordnung. */
export function sortLvPeople(people, F, key = LV_SORT.key, dir = LV_SORT.dir) {
  const ord = Object.keys(F.gruppen);
  const base = (a, b) => clusterOf(a.r).localeCompare(clusterOf(b.r), 'de') || ord.indexOf(a.x.key) - ord.indexOf(b.x.key) || a.r.name.localeCompare(b.r.name, 'de') || a.r.vorname.localeCompare(b.r.vorname, 'de');
  return sortByCols(people, lvCols(), key, dir, base);
}
function drawLvPersons() {
  const {people, F, cf, D} = LV_LIST, E = feinsteEinheit(), nf = v => nf1.format(v);
  if (!people.length) { $('#lvPersons').innerHTML = '<p class="note">Keine Personen mit Lehrverpflichtung am Stichtag.</p>'; return; }
  const abw = x => { if (x.deputat == null || x.gruppe.art !== 'regel') return x.gruppe.art === 'hoechst' && x.deputat > x.basis + 0.005; return Math.abs(x.deputat - x.sollLvvo) >= 0.005; };
  const diffTxt = x => {
    if (x.deputat == null) return '';
    if (x.gruppe.art === 'hoechst') return x.deputat > x.basis + 0.005 ? '<span class="pill sev-W">über Höchstwert</span>' : '';
    const d = r2(x.deputat - x.sollLvvo);
    return Math.abs(d) < 0.005 ? '<span class="note">✓</span>' : `<span class="pill sev-W">${d > 0 ? '+' : '−'}${nf(Math.abs(d))}</span>`;
  };
  const arrow = k => LV_SORT.key === k ? (LV_SORT.dir > 0 ? ' ▲' : ' ▼') : '';
  const head = `<tr>${lvCols().map(([k, l, , num]) => `<th class="sortable${num ? ' n' : ''}" data-k="${k}" title="Sortieren – erneuter Klick kehrt die Richtung um">${l}${arrow(k)}</th>`).join('')}</tr>`;
  const zeile = ({r, x}) => `<tr><td><a href="#" data-row="${r.row}">${esc([r.name, r.vorname].filter(Boolean).join(', '))}</a></td>` +
    (E ? `<td><a href="#" data-lvoe="${encodeURIComponent(clusterOf(r) + '\u0000' + E.von(r))}" title="Personen ${E.wort([E.von(r)]).genitiv} anzeigen">${esc(E.von(r))}</a></td>` : '') +
    `<td>${esc(x.gruppe.label)}${x.quelle === 'Spalte' ? ' <span class="pill" title="aus Spalte „LVVO-Gruppe“">Tabelle</span>' : ''}${x.annahme ? ` <span class="pill sev-I" title="${esc(x.annahme)}">angenommen</span>` : ''}</td>` +
    `<td class="n">${nf2.format(x.anteil)}</td><td class="n">${nf(x.basis)}${x.gruppe.art === 'hoechst' ? ' <span class="note">max.</span>' : ''}</td>` +
    `<td>${x.erm.map(e => `<span title="${esc([e.e.grundRaw, e.e.text].filter(Boolean).join(' – '))}">${esc((F.gruende.find(g => g.key === e.grund) || {kurz: e.e.grundRaw || 'unbekannt'}).kurz)}: ${nf(e.lvs)}</span>${e.e.text ? ` <span class="note">${esc(e.e.text)}</span>` : ''}`).join('<br>')}</td>` +
    `<td class="n">${x.soll == null ? '–' : nf(x.soll)}</td><td class="n">${x.deputat == null ? '–' : nf(x.deputat)}</td><td>${diffTxt(x)}</td></tr>`;
  const cls = [...new Set(people.map(o => clusterOf(o.r)))].sort((a, b) => (a.startsWith('(') - b.startsWith('(')) || a.localeCompare(b, 'de'));
  const sorted = sortLvPeople(people, F);
  const offen = c => LV_OPEN.has(c) ? LV_OPEN.get(c) : cls.length === 1 || !!cf;
  $('#lvPersons').innerHTML = `<div class="row" style="margin-bottom:8px"><button data-lv-all="1">Alle aufklappen</button><button data-lv-all="0">Alle zuklappen</button>` +
    `<span class="note">${people.length} Personen mit Lehrverpflichtung in ${cls.length} ${cls.length === 1 ? 'Cluster' : 'Clustern'}</span></div>` +
    cls.map(c => {
      const l = sorted.filter(o => clusterOf(o.r) === c), regel = l.filter(o => o.x.gruppe.art === 'regel');
      const k = l.filter(o => abw(o.x)).length;
      return `<details class="kreis" data-cluster="${esc(c)}"${offen(c) ? ' open' : ''}><summary><b>${clusterLink(c, D)}</b>` +
        `<span class="ksum">${l.length} ${l.length === 1 ? 'Person' : 'Personen'} · Lehrverpflichtung ${nf(sumR(l, o => lvPflicht(o.x)))} LVS · Ermäßigungen ${nf(sumR(regel, o => o.x.ermSum))} · Soll ${nf(sumR(l, o => o.x.soll || 0))} LVS` +
        `${k ? ` · <span class="pill sev-W">${k} ${k === 1 ? 'Abweichung' : 'Abweichungen'}</span>` : ''}</span></summary>` +
        `<div style="overflow-x:auto"><table>${head}${l.map(zeile).join('')}</table></div></details>`;
    }).join('');
  $$('#lvPersons details[data-cluster]').forEach(d => d.addEventListener('toggle', () => LV_OPEN.set(d.dataset.cluster, d.open)));
  $$('#lvPersons button[data-lv-all]').forEach(btn => btn.onclick = () => { const on = btn.dataset.lvAll === '1'; cls.forEach(c => LV_OPEN.set(c, on)); drawLvPersons(); });
  $$('#lvPersons th.sortable').forEach(th => th.onclick = () => { setLvSort(th.dataset.k); drawLvPersons(); });
  $$('#lvPersons a[data-row]').forEach(a => a.onclick = e => { e.preventDefault(); showPerson(+a.dataset.row); });
  // Klick auf die Einheit: alle ihre Personen im Fenster (wie in Betreuung & WiMi)
  $$('#lvPersons a[data-lvoe]').forEach(a => a.onclick = e => { e.preventDefault(); const [c, oe] = decodeURIComponent(a.dataset.lvoe).split('\u0000'); E.zeige(c, oe, D); });
}
