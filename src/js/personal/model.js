// Rechenkern: aktive Verträge, Ruhen, Teilruhen, Vertretungen, Stichtagsbestand
import {esc, nf0, r2} from '../kern/util.js';
import {inContract, inRestPeriod, isActive, isVertretung, pnrKey, restShare} from '../kern/vertrag.js';
import {leitungsWort} from '../kern/typ.js';
import {nf1} from './util.js';
import {PS} from './state.js';
import {clusterOf, kreisOf} from './parse.js';
import {planRecords, SPLAN} from './plan/scenario.js';

/* Datenbasis. Ist das Szenario aktiv (überall eingerechnet oder vorübergehend für die Planungssicht),
   liefert used() die Ist-Verträge mit den Planänderungen plus die geplanten Stellen. */
export const usedBase = () => PS.recs.filter(r => !r.excluded);
export const used = () => (!PS.forceBase && (PS.applyPlan || PS.usePlan) && SPLAN.items.length) ? planRecords() : usedBase();
export function withPlan(on, fn) { const a = PS.usePlan, b = PS.forceBase; PS.usePlan = on; PS.forceBase = !on; try { return fn(); } finally { PS.usePlan = a; PS.forceBase = b; } }
export const val = r => PS.measure === 'vzae' ? (r.vz || 0) : 1;
export const fmtV = v => PS.measure === 'vzae' ? nf1.format(r2(v)) : nf0.format(Math.round(v));
export const unit = () => PS.measure === 'vzae' ? 'VZÄ' : 'Personen';
/* Regeln je Vertrag (inContract, isResting, isActive, restShare …) stehen in kern/vertrag.js. Nur aktive Verträge werden in allen Auswertungen gezählt. */
export const isPartlyResting = (r, D) => inRestPeriod(r, D) && restShare(r) < 0.9999;     // ruht teilweise
/* Wirksamer (nicht ruhender) Anteil am Tag D: 0 außerhalb des Vertrags, 1 − Ruheanteil während der Ruhe, sonst 1 */
export const activeShare = (r, D) => !inContract(r, D) ? 0 : inRestPeriod(r, D) ? 1 - restShare(r) : 1;
export const effVz = (r, D) => r2((r.vz || 0) * activeShare(r, D));
export const effDep = (r, D) => r.deputat == null ? null : r2(r.deputat * activeShare(r, D));
export const restVz = (r, D) => inRestPeriod(r, D) ? r2((r.vz || 0) * restShare(r)) : 0;    // ruhende VZÄ am Tag D
/* Zählwert am Tag D: Köpfe = 1 bei aktivem Vertrag, VZÄ = nur nicht ruhender Anteil */
export const valAt = (r, D) => PS.measure === 'vzae' ? effVz(r, D) : (isActive(r, D) ? 1 : 0);
export const returnsBetween = (r, T, D) => inRestPeriod(r, T) && !inRestPeriod(r, D) && inContract(r, D);   // Rückkehr nach Ruhen zwischen T und D
/* 'b' = besetzt, 'v' = offene (nicht-kw) Stelle nach Vertragsende, nur im Szenario „weiterführen“ */
export function status(r, D) {
  if (isActive(r, D)) return 'b';
  // offene Stelle nur bis zum Beginn einer geplanten Nachbesetzung – danach zählt die Nachfolge (sonst doppelt)
  if (PS.refill && D > PS.today && !r.kw && !isVertretung(r) && r.ende != null && r.ende >= PS.today && r.ende < D && !(r.beginn != null && r.beginn > r.ende) && !(r.nachAb != null && r.nachAb <= D)) return 'v';
  return null;
}
export function snapshot(D, clusterFilter, keep) {
  const res = {total: 0, b: 0, v: 0, byKreis: {}, byCluster: {}, cell: {}};
  for (const r of used()) {
    if (clusterFilter && clusterOf(r) !== clusterFilter) continue;
    if (keep && !keep(r)) continue;
    const st = status(r, D); if (!st) continue;
    // besetzt: wirksamer Anteil am Tag D; offene Stelle (Szenario): voller Stellenumfang des ausgelaufenen Vertrags
    const w = st === 'v' ? (PS.measure === 'vzae' ? (r.vz || 0) : 1) : valAt(r, D), k = kreisOf(r), c = clusterOf(r);
    res.total = r2(res.total + w); res[st] = r2(res[st] + w);
    const o1 = res.byKreis[k] = res.byKreis[k] || {b: 0, v: 0}; o1[st] = r2(o1[st] + w);
    const o2 = res.byCluster[c] = res.byCluster[c] || {b: 0, v: 0}; o2[st] = r2(o2[st] + w);
    const key = c + '\u0000' + k, o3 = res.cell[key] = res.cell[key] || {b: 0, v: 0}; o3[st] = r2(o3[st] + w);
  }
  return res;
}
export const clusterList = () => [...new Set(used().map(clusterOf))].sort((a, b) => (a.startsWith('(') - b.startsWith('(')) || a.localeCompare(b, 'de'));
export const tot = o => o ? r2(o.b + o.v) : 0;
/* Gruppenbildung: P = Professor/innen, L = LfbA, W = WiMi, O = sonstige Mitarbeitende */
export const grpOf = r => { const c = PS.catMap[kreisOf(r)]; return c === 'Professor/in' ? 'P' : c === 'LfbA' ? 'L' : c === 'WiMi' ? 'W' : 'O'; };
/** Kürzel des Laborbereichs für schmale Spalten; ohne Eintrag im Blatt „Laborbereiche“ die Angabe selbst */
export const laborKurz = r => PS.raw?.einheiten?.bereiche?.liste.find(e => e.label === r.labor)?.kz || r.labor || '';
/** „Cluster …“ für Überschriften und Summenzeilen; Namen, die selbst mit „Cluster“ beginnen, bleiben, wie sie sind */
export const clusterTitel = c => /^cluster/i.test(c) ? c : 'Cluster ' + c;
/** Kürzel eines Clusters für die Zeilen in Detailansicht und Personenlisten (c: voller Name). Überschriften, Summenzeilen und das Fenster einer Person nennen den Namen; ohne Blatt „Cluster“ oder ohne Kürzel die Angabe selbst */
export const clusterKurz = c => PS.raw?.einheiten?.cluster?.liste.find(e => e.label === c)?.kz || c;
/** Dasselbe als HTML mit dem vollen Namen als Tooltip */
export const clusterKurzHtml = c => clusterKurz(c) === c ? esc(c) : `<span title="${esc(c)}">${esc(clusterKurz(c))}</span>`;
/** Leitung eines Labors (art 'labore') oder Sprecher*in eines Laborbereichs (art 'bereiche') laut Personaldatei, mit Stellvertretung; '' ohne Angabe */
export function leitungText(art, name) {
  const e = PS.raw?.einheiten?.[art]?.liste.find(x => x.label === name);
  if (!e) return '';
  const r = e.pk && PS.recs.find(x => x.pk === e.pk), stellv = e.stellv && (PS.recs.find(x => x.pk && x.pk === pnrKey(e.stellv)) || e.stellv);
  const nm = x => typeof x === 'string' ? x : [x.vorname, x.name].filter(Boolean).join(' ');
  return [e.pk && `${leitungsWort(art, name)}: ${r ? nm(r) : `Personalnummer ${e.leitung} (nicht gefunden)`}`, stellv && `Stellvertretung: ${nm(stellv)}`].filter(Boolean).join(' · ');
}
