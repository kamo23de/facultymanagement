// Ansicht LVVO-Zeitkonten: Kontostände je Semester, gehaltene Lehre und Dokumentation nach § 18
import {$, $$, esc, nf0} from '../../kern/util.js';
import {nf1, semIdx, semLabel, semStart, sumR} from '../util.js';
import {PS} from '../state.js';
import {clusterOf} from '../parse.js';
import {clusterKurz, clusterKurzHtml, used} from '../model.js';
import {einheitenAuswahl} from './einheitenauswahl.js';
import {sortByCols, sortHead, toggleSort} from './lvvo.js';
import {showPerson} from './person.js';
import {fillClusterSelect} from './semester.js';
import {DOKU_CSS, dokuDatei, dokuDaten, dokuHtml, sjLabel, sjStart, studienjahre} from '../doku.js';
import {erfassteSemester, kontoblattDatei} from '../kontoblatt.js';
import {ermName} from '../rollen.js';
import {lehreStats, lvvo, zeitkonto} from '../teaching.js';

/* ---------- Gehaltene Lehre und Zeitkonto ---------- */
export function renderKonto() {
  const erfasst = erfassteSemester(), mitLehre = new Set(erfasst.map(t => t.pk)), fest = (PS.konten || []).filter(z => z.ok).length;
  const A = einheitenAuswahl('kt', r => mitLehre.has(r.pk));
  renderDokuAuswahl();
  const sems = [...new Set(erfasst.map(t => t.sem))].sort((a, b) => a - b);
  const sel = $('#lvSem'), prev = sel.value;
  $('#ktSub').textContent = sems.length ? `${semLabel(sems[0])} bis ${semLabel(sems[sems.length - 1])}${A.titel}. Grundlage ${PS.raw.konto ? `sind die Blätter „Lehre“ und „Zeitkonto“ der Personaldatei; ${fest === 1 ? 'ein Semesterstand ist' : `${nf0.format(fest)} Semesterstände sind`} festgestellt` : 'ist das Blatt „Lehre“ der Personaldatei'}.` : '';
  $('#ktDaten').classList.toggle('hidden', !sems.length);
  if (!sems.length) {
    sel.innerHTML = ''; ['#ktVerlauf', '#lvLehreKpis', '#lvKonto'].forEach(s => { $(s).innerHTML = ''; });
    KT_LIST = {ps: [], st: null};
    $('#ktFehlt').innerHTML = `ℹ ${PS.raw.lehre ? 'Das Blatt „Lehre“ enthält keine gültigen Zeilen.' : 'Kein Blatt <b>Lehre</b> gefunden, deshalb gibt es noch keine Zeitkonten. Erwartete Spalten: Personalnummer, Semester (z. B. „WS 2026/27“), Veranstaltung, Art, SWS, optional Anteil, Anzahl und LVS.'}`;
    $('#ktFehlt').classList.remove('hidden');
    return;
  }
  $('#ktFehlt').classList.add('hidden');
  sel.innerHTML = sems.map(i => `<option value="${i}">${semLabel(i)}</option>`).join('');
  const cur = semIdx(PS.today);
  sel.value = sems.includes(+prev) ? prev : String(sems.includes(cur) ? cur : sems[sems.length - 1]);
  const s = +sel.value, nf = v => nf1.format(v);
  const list = used().filter(r => !r.plan && A.inAuswahl(r));
  const st = lehreStats(list, s);
  const sgn = v => `<span class="${v < 0 ? 'down' : 'up'}">${v < 0 ? '−' : v > 0 ? '+' : ''}${nf(Math.abs(v))}</span>`;
  $('#lvLehreKpis').innerHTML = [
    ['Personen mit Lehre', nf0.format(st.n), `${semLabel(s)}${s > cur ? ' (geplant)' : s === cur ? ' (laufend)' : ''}`],
    ['Soll', nf(st.soll) + ' LVS', 'nach LVVO am Semesterbeginn'],
    ['Gehalten', nf(st.ist) + ' LVS', 'angerechnet nach § 14, § 15'],
    ['Saldo', sgn(st.saldo), 'LVS im Semester'],
    ['Zeitkonten', `${sgn(st.guthaben)} / ${sgn(st.fehlbetrag)}`, 'Summe Guthaben / Fehlbeträge am Semesterende' + (st.verfallen ? ` · ${nf(st.verfallen)} LVS verfallen` : '')],
  ].map(([l, v, d]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="d">${d}</div></div>`).join('');
  KT_LIST = {ps: st.personen, st};
  drawKonto();
  drawVerlauf(list, sems, cur);
}

/** Stand eines Semesters im Zeitkonto; leer ohne Konto */
const kontoStand = e => e.ende == null ? '' : e.fest ? 'festgestellt' : 'vorläufig';
/** Fortgeschriebenes Blatt „Zeitkonto“ für die Personaltabelle speichern */
export function saveKontoblatt() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([kontoblattDatei()], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download = 'Zeitkonto.xlsx'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
/** Zeitkonto aller Personen mit Lehre als CSV: eine Zeile je Person und Semester (Grundlage für § 18). */
export function zeitkontoCsv() {
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"', n = v => v == null ? '' : nf1.format(v);
  const head = ['Personalnummer', 'Name', 'Vorname', 'Cluster', 'LVVO-Gruppe', 'Semester', 'Regellehrverpflichtung (LVS)', 'Ermäßigungen (LVS)', 'Ermäßigungsgründe', 'Soll (LVS)',
    'Lehre (LVS)', 'Betreuung (LVS)', 'Gehalten (LVS)', 'Saldo (LVS)', 'Übertrag (LVS)', 'Konto Anfang (LVS)', 'Konto Ende (LVS)', 'verfallen (LVS)', 'Stand', 'Hinweise', 'Lehrveranstaltungen'];
  const lines = [head.map(q).join(';')];
  const rs = used().filter(r => !r.plan && zeitkonto(r)).sort((a, b) => clusterOf(a).localeCompare(clusterOf(b), 'de') || a.name.localeCompare(b.name, 'de'));
  for (const r of rs) for (const e of zeitkonto(r).semester) {
    const x = lvvo(r, semStart(e.sem)), F = x.F;
    const gr = x.erm.map(m => `${ermName(m.e, F)} ${n(m.lvs)}`).join(', ');
    const hinweise = [e.ohneEintrag ? 'keine Lehre eingetragen' : '', e.unterHaelfte && !e.ohneEintrag ? 'unter der Hälfte' : '', e.fehlbetragZuHoch ? 'Fehlbetrag zu hoch' : '', e.betreuungGekappt ? 'Betreuung gekappt (§ 15)' : ''].filter(Boolean).join(', ');
    const lv = e.zeilen.map(t => `${t.titel || '(ohne Titel)'} (${t.artRaw || 'Art ?'}${t.sws != null ? ', ' + n(t.sws) + ' SWS' : ''}${t.anteil !== 1 ? ', Anteil ' + n(t.anteil * 100) + ' %' : ''}${t.anzahl !== 1 ? ', ' + n(t.anzahl) + '×' : ''}: ${n(t.lvs)} LVS)`).join(' | ');
    lines.push([r.pnr, r.name, r.vorname, clusterOf(r), e.gruppe.label, semLabel(e.sem), n(e.regelLvs), n(e.fest?.erm ?? x.ermSum), gr, n(e.soll), n(e.lehre), n(e.betreuung), n(e.ist), n(e.saldo),
      n(e.uebertrag), n(e.anfang), n(e.ende), n(e.verfallen), kontoStand(e), hinweise, lv].map(q).join(';'));
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], {type: 'text/csv;charset=utf-8'}));
  a.download = 'Zeitkonto_LVVO.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Übersicht der Zeitkonten: je Person der Kontostand am Ende jedes Semesters. Nur Gruppen mit Regellehrverpflichtung führen ein Konto.
 *  Nach dem letzten eigenen Eintrag bleibt die Zelle leer, weil für das Semester noch nichts erfasst ist. */
export function kontoVerlauf(list) {
  const gesehen = new Set();   // bei mehreren Verträgen mit derselben Personalnummer nur ein Konto
  return list.map(r => ({r, k: zeitkonto(r)})).filter(o => o.k && o.k.konto != null && !gesehen.has(o.r.pk) && gesehen.add(o.r.pk))
    .map(({r, k}) => ({r, konto: k.konto, ende: new Map(k.semester.filter(e => e.ende != null).map(e => [e.sem, e]))}))
    .sort((a, b) => clusterOf(a.r).localeCompare(clusterOf(b.r), 'de') || a.r.name.localeCompare(b.r.name, 'de') || a.r.vorname.localeCompare(b.r.vorname, 'de'));
}
function drawVerlauf(list, sems, cur) {
  const ps = kontoVerlauf(list), nf = v => nf1.format(v);
  if (!ps.length) { $('#ktVerlauf').innerHTML = '<p class="note">In der Auswahl gibt es keine Professuren oder LfbA mit Lehre oder festgestelltem Zeitkonto.</p>'; return; }
  const alle = Array.from({length: sems[sems.length - 1] - sems[0] + 1}, (_, i) => sems[0] + i);
  const sgn = v => `<span class="${v < 0 ? 'down' : 'up'}">${v < 0 ? '−' : v > 0 ? '+' : ''}${nf(Math.abs(v))}</span>`;
  const zelle = e => !e ? '<td class="n">–</td>' : `<td class="n"${e.fehlbetragZuHoch || e.verfallen ? ` title="${e.verfallen ? `${nf(e.verfallen)} LVS über der Grenze von ${nf(e.kappung)} LVS verfallen` : `Fehlbetrag über ${nf(e.fehlGrenze)} LVS`}"` : ''}>${e.fest ? '<span class="note" title="festgestellt">✓</span> ' : ''}${sgn(e.ende)}${e.fehlbetragZuHoch ? ' ⚠' : e.verfallen ? ' *' : ''}</td>`;
  $('#ktVerlauf').innerHTML = `<table><tr><th>Name</th><th>Cluster</th><th>LVVO-Gruppe</th>${alle.map(s => `<th class="n">${semLabel(s)}${s === cur ? ' (laufend)' : s > cur ? ' (geplant)' : ''}</th>`).join('')}</tr>` +
    ps.map(({r, ende}) => `<tr><td><a href="#" data-row="${r.row}">${esc([r.name, r.vorname].filter(Boolean).join(', '))}</a></td><td>${clusterKurzHtml(clusterOf(r))}</td><td>${esc([...ende.values()].pop().gruppe.label)}</td>${alle.map(s => zelle(ende.get(s))).join('')}</tr>`).join('') +
    `<tr class="tot"><td>Summe</td><td></td><td></td>${alle.map(s => `<td class="n">${sgn(sumR(ps, o => o.ende.get(s)?.ende ?? 0))}</td>`).join('')}</tr></table>`;
  $$('#ktVerlauf a[data-row]').forEach(a => a.onclick = ev => { ev.preventDefault(); showPerson(+a.dataset.row); });
}

/* ---------- Dokumentation nach § 18 ---------- */
let DK = null;   // zuletzt erzeugte Dokumentation: {daten, opts}
function renderDokuAuswahl() {
  const sel = $('#dkJahr'), prev = sel.value, jahre = studienjahre();
  sel.innerHTML = jahre.map(w => `<option value="${w}">${sjLabel(w)}${w === sjStart(semIdx(PS.today)) ? ' (laufend)' : ''}</option>`).join('');
  // vorgeschlagen: das letzte abgeschlossene Studienjahr mit erfasster Lehre, sonst das laufende
  const lauf = sjStart(semIdx(PS.today)), fertig = jahre.find(w => w < lauf);
  sel.value = jahre.includes(+prev) ? prev : String(fertig ?? lauf);
  fillClusterSelect($('#dkCluster'));
  const w = +sel.value;
  $('#dkInfo').textContent = !PS.raw.lehre && !PS.raw.konto ? 'Hinweis: Es gibt kein Blatt „Lehre“ – der Bericht enthält dann nur Soll und Ermäßigungen, keine gehaltene Lehre.'
    : w >= lauf ? `Das Studienjahr ${sjLabel(w)} ist noch nicht abgeschlossen; die Dokumentation ist vorläufig.` : '';
}
export function showDoku() {
  const w = +$('#dkJahr').value, cluster = $('#dkCluster').value || null;
  const now = new Date(), erstellt = `${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}.${now.getFullYear()}`;
  DK = {daten: dokuDaten(w, {cluster}), opts: {seiteJePerson: $('#dkSeite').checked, erstellt: erstellt + (PS.isDemo ? ' · DEMO, fiktive Daten' : '')}};
  $('#dkBody').innerHTML = `<style>${DOKU_CSS}</style>` + dokuHtml(DK.daten, DK.opts);
  $('#dkOverlay').classList.remove('hidden'); document.body.classList.add('dk-open'); document.body.style.overflow = 'hidden';
}
export function closeDoku() {
  $('#dkOverlay').classList.add('hidden'); document.body.classList.remove('dk-open'); document.body.style.overflow = ''; $('#dkBody').innerHTML = ''; DK = null;
}
export function printDoku() { window.print(); }
export function saveDoku() {
  if (!DK) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([dokuDatei(DK.daten, DK.opts)], {type: 'text/html;charset=utf-8'}));
  a.download = `Dokumentation_LVVO_18_Studienjahr_${sjLabel(DK.daten.w).replace('/', '-')}${DK.daten.cluster ? '_' + DK.daten.cluster.replace(/[^\wäöüÄÖÜß-]+/g, '_') : ''}.html`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- Gehaltene Lehre und Zeitkonto: sortierbare Tabelle ---------- */
const ktFlags = e => [e.ohneEintrag && 'keine Lehre eingetragen', e.unterHaelfte && !e.ohneEintrag && 'unter der Hälfte', e.fehlbetragZuHoch && 'Fehlbetrag zu hoch',
  e.verfallen && `${nf1.format(e.verfallen)} verfallen`, e.betreuungGekappt && 'Betreuung gekappt', e.uebertrag && `Übertrag ${nf1.format(e.uebertrag)}`].filter(Boolean);
const KT_COLS = [
  ['name', 'Name', o => [o.r.name, o.r.vorname].filter(Boolean).join(', ')],
  ['cluster', 'Cluster', o => clusterKurz(clusterOf(o.r))],
  ['gruppe', 'LVVO-Gruppe', o => o.e.gruppe.label],
  ['soll', 'Soll', o => o.e.soll, true],
  ['lehre', 'Lehre', o => o.e.lehre, true],
  ['betreuung', 'Betreuung', o => o.e.betreuung, true],
  ['ist', 'Gehalten', o => o.e.ist, true],
  ['saldo', 'Saldo', o => o.e.saldo, true],
  ['anfang', 'Konto Anfang', o => o.e.anfang ?? null, true],
  ['ende', 'Konto Ende', o => o.e.ende ?? null, true],
  ['stand', 'Stand', o => kontoStand(o.e) || null],   // nur mit dem Blatt „Zeitkonto“
  ['hinweise', 'Hinweise', o => ktFlags(o.e).length || null, true],   // nach Zahl der Hinweise; ohne Hinweis am Ende
];
let KT_LIST = {ps: [], st: null};
export const KT_SORT = {key: null, dir: 1};   // key null: Grundordnung (Cluster, Name)
export function setKtSort(k) { toggleSort(KT_SORT, k); }
export function sortKonto(ps, key = KT_SORT.key, dir = KT_SORT.dir) {
  const base = (a, b) => clusterOf(a.r).localeCompare(clusterOf(b.r), 'de') || a.r.name.localeCompare(b.r.name, 'de') || a.r.vorname.localeCompare(b.r.vorname, 'de');
  return sortByCols(ps, KT_COLS, key, dir, base);
}
function drawKonto() {
  const {ps, st} = KT_LIST, nf = v => nf1.format(v);
  if (!st) return;
  if (!ps.length) { $('#lvKonto').innerHTML = '<p class="note">Im gewählten Semester und Cluster ist keine Lehre eingetragen.</p>'; return; }
  const sgn = v => `<span class="${v < 0 ? 'down' : 'up'}">${v < 0 ? '−' : v > 0 ? '+' : ''}${nf(Math.abs(v))}</span>`;
  const k = v => v == null ? '<span class="note">–</span>' : sgn(v);
  const pill = t => `<span class="pill ${/verfallen|Übertrag/.test(t) ? (/verfallen/.test(t) ? 'sev-I' : '') : 'sev-W'}">${esc(t)}</span>`;
  $('#lvKonto').innerHTML = `<table>${sortHead(KT_COLS.filter(c => c[0] !== 'stand' || PS.raw.konto), KT_SORT)}` +
    sortKonto(ps).map(({r, e}) => `<tr><td><a href="#" data-row="${r.row}">${esc([r.name, r.vorname].filter(Boolean).join(', '))}</a></td><td>${clusterKurzHtml(clusterOf(r))}</td><td>${esc(e.gruppe.label)}</td>` +
      `<td class="n">${nf(e.soll)}</td><td class="n">${nf(e.lehre)}</td><td class="n">${nf(e.betreuung)}</td><td class="n"><b>${nf(e.ist)}</b></td><td class="n">${sgn(e.saldo)}</td>` +
      `<td class="n">${k(e.anfang)}</td><td class="n">${k(e.ende)}</td>${PS.raw.konto ? `<td>${kontoStand(e)}</td>` : ''}<td>${ktFlags(e).map(pill).join(' ')}</td></tr>`).join('') +
    `<tr class="tot"><td>Summe</td><td></td><td></td><td class="n">${nf(st.soll)}</td><td class="n">${nf(sumR(ps, o => o.e.lehre))}</td><td class="n">${nf(sumR(ps, o => o.e.betreuung))}</td><td class="n">${nf(st.ist)}</td><td class="n">${sgn(st.saldo)}</td><td></td><td></td>${PS.raw.konto ? '<td></td>' : ''}<td></td></tr></table>` +
    '<p class="note">LVS je Semester. Konto nur für Professuren und LfbA (Regellehrverpflichtung); bei WiMi wird die gehaltene Lehre mit dem Deputat verglichen. Klick auf eine Spaltenüberschrift sortiert, erneuter Klick kehrt die Richtung um; Klick auf den Namen zeigt das Zeitkonto über alle Semester.</p>';
  $$('#lvKonto th.sortable').forEach(th => th.onclick = () => { setKtSort(th.dataset.k); drawKonto(); });
  $$('#lvKonto a[data-row]').forEach(a => a.onclick = ev => { ev.preventDefault(); showPerson(+a.dataset.row); });
}
