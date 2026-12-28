// Fenster „Personen einer SAP-OE, eines Laborbereichs oder eines Labors“ (zuerst aus der Tabelle „WiMi-Ausstattung“ der Ansicht Betreuung & WiMi)
import {$, $$, esc} from '../../kern/util.js';
import {isActive} from '../../kern/vertrag.js';
import {zeigt} from '../../kern/ebenen.js';
import {ebenenWort, typWort} from '../../kern/typ.js';
import {fmtD} from '../util.js';
import {CATS, PS} from '../state.js';
import {clusterOf, kreisColor, kreisOf} from '../parse.js';
import {clusterKurz, fmtV, laborKurz, leitungText, unit, used, valAt} from '../model.js';
import {elabOf, labOf, oeOf, profOf} from './detail.js';
import {showPerson} from './person.js';

/** Zuletzt gezeigte Einheit (für „In Detailliste zeigen“): type 'oe', 'labor' (Laborbereich), 'elab' (Labor), 'prof', 'cluster' oder 'kreis', Cluster c (null = ganze Fakultät), Name */
export const OEF = {type: 'oe', c: null, oe: null};
const fensterSchluessel = type => ({labor: labOf, elab: elabOf, prof: profOf, cluster: clusterOf, kreis: kreisOf})[type] || oeOf;   // erst beim Aufruf: detail.js importiert dieses Modul
/** Spalten des Fensters: die jeweils anderen Einheiten, soweit eine Person sie hat; der Laborbereich als Kürzel mit dem Namen als Tooltip */
const FENSTER_SPALTEN = [['labor', 'Laborbereich', laborKurz, r => r.labor], ['elab', 'Labor', r => r.elab], ['oe', 'SAP-OE', r => r.oe], ['prof', 'Professur', r => r.prof]];
const fensterArt = (type, name) => ({oe: '', prof: 'Professur · '})[type] ?? `${typWort(type, name).name} · `;
/** Überschrift einer Spalte: Laborbereich und Labor nach den Typen der gezeigten Personen */
const spaltenName = (k, titel, rs) => ['labor', 'elab'].includes(k) ? ebenenWort(k, rs.map(r => r[k])).name : titel;
const oeName = r => [r.name, r.vorname].filter(Boolean).join(', ');
/** Personen mit aktivem Vertrag am Stichtag D in der Einheit name (SAP-OE, Laborbereich oder Professur) des Clusters c (c null: ganze Fakultät).
 *  Sortiert nach Gruppe (Professor/in, LfbA, WiMi, Sonstige), dann Name. */
export function einheitPersonen(type, c, name, D) {
  const rang = r => { const i = CATS.indexOf(PS.catMap[kreisOf(r)]); return i < 0 ? CATS.length : i; }, von = fensterSchluessel(type);
  return used().filter(r => isActive(r, D) && (c == null || clusterOf(r) === c) && von(r) === name)
    .sort((a, b) => rang(a) - rang(b) || oeName(a).localeCompare(oeName(b), 'de'));
}
export const oePersonen = (c, oe, D) => einheitPersonen('oe', c, oe, D);
export const labPersonen = (c, lab, D) => einheitPersonen('labor', c, lab, D);
export const profPersonen = (c, prof, D) => einheitPersonen('prof', c, prof, D);
/** Kompakte Personenliste als Overlay; ein Klick auf eine Zeile öffnet das Personenfenster.
 *  Die Tabelle nennt die jeweils anderen Einheiten (bei einer SAP-OE Laborbereich und Professur usw.). */
function showEinheit(type, c, name, D) {
  Object.assign(OEF, {type, c, oe: name}); $('#oeToList').classList.remove('hidden');
  const rs = einheitPersonen(type, c, name, D), vz = PS.measure === 'vzae';
  const leitung = type === 'elab' ? leitungText('labore', name) : type === 'labor' ? leitungText('bereiche', name) : '';
  const sp = FENSTER_SPALTEN.filter(([k, , w]) => k !== type && zeigt(k) && rs.some(w));
  const je = {}; rs.forEach(r => { const g = PS.catMap[kreisOf(r)] || 'Sonstige'; je[g] = (je[g] || 0) + valAt(r, D); });
  $('#oeTitle').innerHTML = type === 'cluster' ? `${esc(name)} <span class="note">· Cluster</span>`
    : type === 'kreis' ? `<span class="sw" style="background:${kreisColor(name)}"></span>${esc(name)} <span class="note">· Mitarbeiterkreis · ${c == null ? 'ganze Fakultät' : esc(c)}</span>` : `${esc(name)} <span class="note">· ${fensterArt(type, name)}${c == null ? 'ganze Fakultät' : esc(c)}</span>`;
  $('#oeSub').textContent = `${rs.length} ${rs.length === 1 ? 'Person' : 'Personen'} mit aktivem Vertrag am ${fmtD(D)}` +
    (rs.length ? ' · ' + CATS.filter(g => je[g]).map(g => `${g}: ${fmtV(je[g])}`).join(' · ') + (vz ? ' ' + unit() : '') : '') + (leitung ? ' · ' + leitung : '');
  $('#oeBody').innerHTML = rs.length ? `<table class="kompakt"><tr><th>Name</th><th>Mitarbeiterkreis</th>${sp.map(([k, t]) => `<th>${spaltenName(k, t, rs)}</th>`).join('')}<th class="n">${vz ? 'VZÄ' : 'Kopf'}</th><th>bis</th></tr>` +
    rs.map(r => `<tr class="click" data-oerow="${r.row}" tabindex="0"><td>${esc(oeName(r) || '(ohne Namen)')}${r.plan ? ' <span class="pill plan-pill">Planung</span>' : ''}</td>` +
      `<td><span class="sw" style="background:${kreisColor(kreisOf(r))}"></span>${esc(kreisOf(r))}</td>${sp.map(([, , w, titel]) => `<td${titel && titel(r) !== w(r) ? ` title="${esc(titel(r))}"` : ''}>${esc(w(r) || '')}</td>`).join('')}` +
      `<td class="n">${fmtV(valAt(r, D))}</td><td>${r.ende == null ? '<span class="note">unbefristet</span>' : fmtD(r.ende)}</td></tr>`).join('') + '</table>'
    : '<p class="note">Keine Person mit aktivem Vertrag.</p>';
  $$('#oeBody [data-oerow]').forEach(el => {
    const auf = () => { closeOE(); showPerson(+el.dataset.oerow); };
    el.onclick = auf; el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); auf(); } };
  });
  $('#oeOverlay').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  $('#oeClose').focus();
}
export const showOE = (c, oe, D) => showEinheit('oe', c, oe, D);
export const showLab = (c, lab, D) => showEinheit('labor', c, lab, D);
export const showElab = (c, elab, D) => showEinheit('elab', c, elab, D);
export const showProf = (c, prof, D) => showEinheit('prof', c, prof, D);
const SAP_OE = {name: 'SAP-OE', mehrzahl: 'SAP-OE', genitiv: 'der SAP-OE', keine: 'Keine SAP-OE'};
/** Eingeschaltete Einheiten unterhalb des Clusters, von oben nach unten.
 *  von: Name der Einheit eines Vertrags, zeige: Fenster mit ihren Personen; name, mehrzahl, genitiv und keine für alle Einheiten der Ebene, wort(namen) für bestimmte */
export const einheitenUnterCluster = () => [{id: 'labor', ...ebenenWort('labor'), wort: l => ebenenWort('labor', l), von: labOf, zeige: showLab},
  {id: 'elab', ...ebenenWort('elab'), wort: l => ebenenWort('elab', l), von: elabOf, zeige: showElab},
  {id: 'oe', ...SAP_OE, wort: () => SAP_OE, von: oeOf, zeige: showOE}].filter(e => zeigt(e.id) && e.id in PS.colMap);
/** Feinste davon: SAP-OE, sonst Labor, sonst Laborbereich, sonst null */
export const feinsteEinheit = () => einheitenUnterCluster().at(-1) || null;
export const showCluster = (c, D) => showEinheit('cluster', c, c, D);
export const showKreis = (c, kreis, D) => showEinheit('kreis', c, kreis, D);
/** Link auf das Fenster einer Einheit am Stichtag D (Klick: bedienung.js, in der Einfangphase, damit Zeilen und Überschriften darum nicht zusätzlich reagieren).
 *  c null: ganze Fakultät (nur Mitarbeiterkreis). */
export const fensterLink = (type, c, name, D, html, title) => `<a href="#" data-fenster="${type}" data-fcl="${c == null ? '' : encodeURIComponent(c)}" data-fname="${encodeURIComponent(name)}" data-fstag="${D}" title="${title}">${html}</a>`;
/** Cluster als Link auf sein Fenster; kurz: Kürzel statt des vollen Namens (Detailansicht) */
export const clusterLink = (c, D, kurz = false) => fensterLink('cluster', c, c, D, esc(kurz ? clusterKurz(c) : c), `${kurz && clusterKurz(c) !== c ? esc(c) + ': ' : ''}Personen des Clusters anzeigen`);
/** Mitarbeiterkreis im Cluster c (null: ganze Fakultät); html: Linktext, sonst der Name */
export const kreisLink = (c, kreis, D, html = esc(kreis)) => fensterLink('kreis', c, kreis, D, html, `Personen des Mitarbeiterkreises${c == null ? '' : ' im Cluster'} anzeigen`);
/** Klick auf einen solchen Link */
export function fensterKlick(a) {
  const c = a.dataset.fcl ? decodeURIComponent(a.dataset.fcl) : null;
  showEinheit(a.dataset.fenster, c, decodeURIComponent(a.dataset.fname), +a.dataset.fstag);
}
export function closeOE() {
  $('#oeOverlay').classList.add('hidden'); document.body.style.overflow = ''; $('#oeBody').innerHTML = '';
}
