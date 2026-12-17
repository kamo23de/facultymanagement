// Planung: Speichern und Laden als JSON-Datei (bleibt lokal, kein Upload)
import {$, r2} from '../../kern/util.js';
import {pnrKey} from '../../kern/vertrag.js';
import {isoD, parseIso} from '../util.js';
import {PS} from '../state.js';
import {usedBase} from '../model.js';
import {GOALS, markPlanSaved, planDirty, planTouch, SPLAN} from './scenario.js';
import {renderAll} from '../../render.js';

export const PLAN_FORMAT = 'Personalplanung IuI – Planung';
const FORMATE = [PLAN_FORMAT, 'Personalplanung IuI – Szenario'];   // ältere Dateien (Version 1) bleiben lesbar
const TYPEN = ['nach', 'neu', 'ende'];

/* Bezug einer Planmaßnahme auf einen Ist-Vertrag: Personalnummer, Name und bisheriges Ende.
   Zeilennummern taugen dafür nicht, weil sie sich mit jeder neuen Fassung der Excel-Datei ändern. */
const refOf = r => r ? {pnr: r.pnr, name: r.name, vorname: r.vorname, beginn: r.beginn == null ? null : isoD(r.beginn), ende: r.ende == null ? null : isoD(r.ende)} : null;

/** Planung als Objekt für die Datei (Datumsangaben als JJJJ-MM-TT). */
export function planToJson() {
  const base = usedBase();
  return {format: PLAN_FORMAT, version: 2, name: SPLAN.name, created: new Date().toISOString(), goals: {...GOALS},
    items: SPLAN.items.map(it => ({...it, beginn: it.beginn == null ? null : isoD(it.beginn), ende: it.ende == null ? null : isoD(it.ende),
      ref: it.row != null ? refOf(base.find(x => x.row === it.row)) : null}))};
}

/* Passenden Ist-Vertrag finden: Personalnummer (ohne Leerzeichen und führende Nullen); bei mehreren Verträgen
   derselben Person entscheidet der Beginn, sonst der Name. Ohne Personalnummer: eindeutiger Name. */
function findRef(ref, base, row) {
  if (!ref) return row != null ? base.find(b => b.row === row) || null : null;
  const pk = pnrKey(ref.pnr);
  let c = pk ? base.filter(b => b.pk === pk) : [];
  if (c.length > 1 && ref.beginn) { const d = parseIso(ref.beginn), x = c.filter(b => b.beginn === d); if (x.length) c = x; }
  if (c.length > 1 && ref.name) { const x = c.filter(b => b.name === ref.name); if (x.length) c = x; }
  if (c.length) return c[0];
  if (ref.name) { const x = base.filter(b => b.name === ref.name && (b.vorname || '') === (ref.vorname || '')); if (x.length === 1) return x[0]; }
  return null;
}

const planDatum = v => { if (v == null || v === '') return {ok: true, v: null}; const d = parseIso(String(v)); return d == null ? {ok: false} : {ok: true, v: d}; };

/** Datei-Inhalt prüfen und auf die geladenen Ist-Daten abbilden.
 *  Rückgabe: {name, goals, items, skipped: [Text je übersprungener Maßnahme]}; wirft bei unbrauchbarer Datei. */
export function planFromJson(d, base = usedBase()) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.items)) throw new Error('Die Datei enthält keine Planmaßnahmen.');
  if (d.format && !FORMATE.includes(d.format)) throw new Error(`Unbekanntes Dateiformat „${d.format}“.`);
  const items = [], skipped = [];
  const wer = it => it.ref ? [it.ref.vorname, it.ref.name].filter(Boolean).join(' ') + (it.ref.pnr ? ` (${it.ref.pnr})` : '') : (it.label || 'Neue Stelle');
  const art = {nach: 'Nachbesetzung', neu: 'Neue Stelle', ende: 'Vertragsende'};
  for (const it of d.items) {
    if (!it || !TYPEN.includes(it.type)) { skipped.push('unbekannte Planmaßnahme'); continue; }
    const b = planDatum(it.beginn), e = planDatum(it.ende);
    if (!b.ok || !e.ok) { skipped.push(`${art[it.type]} ${wer(it)}: ungültiges Datum`); continue; }
    const x = {...it, id: items.length + 1, beginn: b.v, ende: e.v};
    delete x.ref;
    if (it.type === 'ende') delete x.beginn;   // Änderung des Vertragsendes hat keinen eigenen Beginn
    if (it.type !== 'ende' && x.beginn == null) { skipped.push(`${art[it.type]} ${wer(it)}: Beginn fehlt`); continue; }
    if (x.beginn != null && x.ende != null && x.ende < x.beginn) { skipped.push(`${art[it.type]} ${wer(it)}: Ende vor Beginn`); continue; }
    if (it.type !== 'ende') x.vz = r2(Math.min(1, Math.max(0.05, +it.vz || 1)));
    if (it.type === 'neu') { if (!it.kreis || !it.cluster) { skipped.push(`Neue Stelle ${wer(it)}: Mitarbeiterkreis oder Cluster fehlt`); continue; } }
    else {
      const r = findRef(it.ref, base, it.row);
      if (!r) { skipped.push(`${art[it.type]} für ${wer(it)}: Vertrag nicht in der geladenen Tabelle`); continue; }
      x.row = r.row;
    }
    items.push(x);
  }
  // je Vertrag nur eine Änderung des Vertragsendes (die letzte gilt)
  const ende = new Map(); items.filter(i => i.type === 'ende').forEach(i => ende.set(i.row, i));
  const out = items.filter(i => i.type !== 'ende' || ende.get(i.row) === i).map((i, k) => ({...i, id: k + 1}));
  const goals = d.goals && typeof d.goals === 'object' ? Object.fromEntries(Object.entries(d.goals).filter(([k, v]) => k in GOALS && isFinite(+v)).map(([k, v]) => [k, +v])) : {};
  return {name: String(d.name || 'Planung').slice(0, 80), goals, items: out, skipped};
}

const dateiname = () => { const n = (SPLAN.name || '').replace(/^planung[ _-]*/i, '').replace(/[^\wäöüÄÖÜß-]+/g, '_').replace(/^_+|_+$/g, '');
  return ['Planung', n, isoD(PS.today)].filter(Boolean).join('_') + '.json'; };
export function savePlan() {
  if (!SPLAN.items.length && !confirm('Die Planung enthält noch keine Planmaßnahmen. Trotzdem speichern?')) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(planToJson(), null, 2)], {type: 'application/json'}));
  a.download = dateiname(); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  markPlanSaved();
}
export async function loadPlan(file) {
  try {
    if (planDirty() && !confirm('Die aktuelle Planung wurde nicht gespeichert und wird durch die geladene ersetzt. Fortfahren?')) return;
    const res = planFromJson(JSON.parse(await file.text()));
    SPLAN.items = res.items; SPLAN.name = res.name; SPLAN.seq = res.items.length + 1;
    Object.assign(GOALS, res.goals); $('#gStud').value = GOALS.stud; $('#gWimi').value = GOALS.wimi; $('#gTol').value = GOALS.tol;
    PS.applyPlan = true;
    planTouch(); markPlanSaved(); renderAll();
    const n = res.items.length;
    if (res.skipped.length) alert(`${n} Planmaßnahme${n === 1 ? '' : 'n'} geladen, ${res.skipped.length} übersprungen:\n\n• ${res.skipped.join('\n• ')}`);
  } catch (e) { alert('Die Planung konnte nicht geladen werden:\n' + e.message); }
}
