// Bedienung der Bereiche Personal, Lehrkapazität und Freistellung & LVVO: Laden, Entladen, Ereignisse
import {$, $$, heuteNr} from '../kern/util.js';
import {S} from '../kern/state.js';
import {setzeTypen} from '../kern/typ.js';
import {isoD, parseIso} from './util.js';
import {PS} from './state.js';
import {readWorkbook} from './parse.js';
import {renderCapacity} from './ansichten/capacity.js';
import {renderPCheck} from './ansichten/check.js';
import {detailCsv, DT, isNarrow, renderDetail, renderDetailList} from './ansichten/detail.js';
import {fcMode, renderPrognose, setFcMode} from './ansichten/forecast.js';
import {renderFreistellungen} from './ansichten/freistellungen.js';
import {renderLvvo} from './ansichten/lvvo.js';
import {closeOE, fensterKlick, OEF} from './ansichten/oe-fenster.js';
import {closePerson} from './ansichten/person.js';
import {renderRatio} from './ansichten/ratio.js';
import {renderSemDetail, renderSemester} from './ansichten/semester.js';
import {closeDoku, printDoku, renderKonto, saveDoku, saveKontoblatt, showDoku, zeitkontoCsv} from './ansichten/zeitkonto.js';
import {baueBedarf} from './bedarf.js';
import {chartDefaults, charts} from './charts.js';
import {runChecks} from './checks.js';
import {loadPlan, savePlan} from './plan/file.js';
import {closePlanForm, openPlanForm, submitPlanForm} from './plan/form.js';
import {renderGoals, setGSel} from './plan/goals.js';
import {planDirty, planTouch, renderPlanBadge, SPLAN} from './plan/scenario.js';
import {renderTimeline} from './plan/timeline.js';
import {renderStellen, setPlSub} from './plan/view.js';
import {GS, gsClear, gsClose, gsKey, gsRender, showInDetail, showUnitInDetail} from './search.js';
import {initTableSort} from './tablesort.js';
import {renderAll} from '../render.js';
import {showTab} from '../main.js';

/** Reiter mit der Leiste für Suche, Stichtag und Maßeinheit */
export const PERSONAL_REITER = ['pcheck', 'overview', 'semester', 'ratio', 'detail', 'cap', 'fs', 'lvvo', 'konto', 'forecast'];

/* Auswertungen in Arbeit (WIP) in den übrigen Bereichen ein- und ausblenden. Die Bereiche Lehrkapazität und Freistellung & LVVO sind immer sichtbar.
   Die Wahl merkt sich der Browser, sonst wird nichts gespeichert. */
const WIP_KEY = 'fakultaetsmanagement.showWip';
export function setWip(on, persist = true) {
  PS.showWip = on;
  document.body.classList.toggle('show-wip', on);
  $('#wipToggle').checked = on;
  if (persist) try { localStorage.setItem(WIP_KEY, on ? '1' : '0'); } catch (e) { /* Speicher nicht verfügbar */ }
  if (PS.raw) showTab(S.tab);
}
const GELESEN = ['raw', 'recs', 'students', 'reductions', 'rollen', 'teaching', 'konten', 'colMap', 'missingCols', 'catMap', 'kreisOrder', 'kreisCounts', 'parseIssues'];
function leere() {
  closeDoku();   // Bericht mit personenbezogenen Daten schließen
  closePerson(); closeOE(); closePlanForm(); gsClear();
  Object.keys(charts).forEach(id => { charts[id].destroy(); delete charts[id]; });
  Object.assign(PS, {raw: null, bedarf: null, recs: [], students: [], reductions: [], rollen: [], teaching: [], konten: [], issues: [], colMap: {}, missingCols: [], catMap: {}, kreisOrder: [], kreisCounts: {}, checkFilter: null, isDemo: false, applyPlan: true, mitErm: true});
  Object.assign(SPLAN, {name: 'Planung 1', items: [], seq: 1, cache: null, saved: null});
  setGSel(null); planTouch(); renderPlanBadge();
  $('#dtSearch').value = ''; setzeTypen(null);
}
/** Personaldatei übernehmen; datei = {name, data} oder null (keine Personalliste geladen). fremd: Blätter, die zur Raumplanung gehören; bedarf: Blätter der Tabelle „Lehrbedarf“ (raw.bedarf). */
export function uebernehmePersonal(datei, demo, fremd = [], bedarf = null) {
  if (!datei) { leere(); return; }
  const vorher = {...PS};
  try { readWorkbook(datei.data, datei.name); } catch (e) { Object.assign(PS, vorher); setzeTypen(PS.raw?.einheiten); throw e; }   // die geladenen Daten bleiben dann unverändert
  const neu = Object.fromEntries(GELESEN.map(k => [k, PS[k]]));
  leere();
  Object.assign(PS, neu); setzeTypen(PS.raw.einheiten);
  PS.raw.sheetInfo = PS.raw.sheetInfo.filter(s => s.kind || !fremd.includes(s.sn));
  PS.bedarf = baueBedarf(bedarf, PS.raw.einheiten);
  PS.isDemo = demo;
  PS.today ??= heuteNr();
  runChecks();
}
export const entladePersonal = leere;

export function initPersonal() {
  initTableSort();   // Tabellen des Bereichs per Klick auf die Spaltenüberschrift sortierbar
  chartDefaults();
  PS.today = heuteNr();
  $('#today').value = isoD(PS.today);
  $('#today').onchange = () => { const d = parseIso($('#today').value); if (d != null) { PS.today = d; renderAll(); } };
  $$('#measureSeg button').forEach(b => b.onclick = () => { PS.measure = b.dataset.v; $$('#measureSeg button').forEach(x => x.classList.toggle('on', x === b)); renderAll(); });
  $('#refill').onchange = e => { PS.refill = e.target.checked; renderAll(); };
  $('#exclDup').onchange = e => { PS.excludeDup = e.target.checked; renderAll(); };
  $$('#sevSeg button').forEach(b => b.onclick = () => { PS.sevFilter = b.dataset.v; $$('#sevSeg button').forEach(x => x.classList.toggle('on', x === b)); renderPCheck(); });
  $('#clearIssueFilter').onclick = () => { PS.checkFilter = null; renderPCheck(); };
  $('#csvIssues').onclick = () => {
    const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const lines = [['Schwere', 'Prüfung', 'Blatt', 'Zeile', 'Personalnummer', 'Person/Studiengang', 'Feld', 'Befund'].map(q).join(';')]
      .concat(PS.issues.map(i => [{E: 'Fehler', W: 'Warnung', I: 'Hinweis'}[i.sev], i.check, i.row ? i.sheet : '', i.row, i.pnr, i.person, i.field, i.msg].map(q).join(';')));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], {type: 'text/csv;charset=utf-8'}));
    a.download = 'Pruefbericht_Personaldaten.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  ['#semCluster', '#semPast', '#semAhead'].forEach(s => $(s).onchange = renderSemester);
  $('#semDetail').onchange = renderSemDetail;
  $('#semCum').onchange = renderSemDetail;
  $$('#fcMode button').forEach(b => b.onclick = () => { setFcMode(b.dataset.v); $$('#fcMode button').forEach(x => x.classList.toggle('on', x === b)); $('#fcSem').classList.toggle('hidden', fcMode !== 'sem'); $('#fcDate').classList.toggle('hidden', fcMode !== 'date'); renderPrognose(); });
  ['#fcSem', '#fcDate', '#fcCluster'].forEach(s => $(s).onchange = renderPrognose);
  $('#raWhen').onchange = renderRatio;
  $('#dtCluster').onchange = renderDetail;
  $('#dtLab').onchange = renderDetail;
  $('#dtElab').onchange = renderDetail;
  $('#dtEbene').onchange = e => { DT.ebene = e.target.value; renderDetail(); };
  $('#dtOE').onchange = renderDetail;
  $('#dtProf').onchange = renderDetail;
  ['#capWhen', '#capCluster', '#capLab', '#capElab', '#capOE', '#capProf', '#capIntakes', '#capSource'].forEach(x => $(x).onchange = renderCapacity);
  ['#lvWhen', '#lvCluster', '#lvLab', '#lvElab', '#lvOE', '#lvProf'].forEach(x => $(x).onchange = renderLvvo);
  ['#fsWhen', '#fsCluster', '#fsLab', '#fsElab', '#fsOE', '#fsProf', '#fsAlte'].forEach(x => $(x).onchange = renderFreistellungen);
  ['#ktCluster', '#ktLab', '#ktElab', '#ktOE', '#ktProf', '#lvSem', '#dkJahr'].forEach(x => $(x).onchange = renderKonto);
  ['#capErm', '#lvErm'].forEach(x => $(x).onchange = e => { PS.mitErm = e.target.checked; renderAll(); });   // ein Schalter, in beiden Ansichten
  $('#dkShow').onclick = showDoku; $('#dkPrint').onclick = printDoku; $('#dkSave').onclick = saveDoku; $('#dkClose').onclick = closeDoku;
  $('#lvCsv').onclick = zeitkontoCsv; $('#ktBlatt').onclick = saveKontoblatt;
  $$('#dtGroup button').forEach(b => b.onclick = () => { DT.group = b.dataset.v; $$('#dtGroup button').forEach(x => x.classList.toggle('on', x === b)); renderDetailList(); });
  $('#dtAll').onchange = renderDetail;   // auch die Auswahl der Laborbereiche hängt davon ab
  $('#dtSoon').onchange = renderDetailList;
  $('#dtSearch').oninput = renderDetailList;
  $('#dtCsv').onclick = detailCsv;
  $('#dtExpand').onclick = () => { DT.expanded = !DT.expanded; renderDetailList(); };
  $('#pdClose').onclick = closePerson;
  $$('#plSub button').forEach(b => b.onclick = () => { setPlSub(b.dataset.v); renderStellen(); });
  ['#tlCluster', '#tlLab', '#tlElab', '#tlOE', '#tlProf', '#tlGroup', '#tlKreis', '#tlRange', '#tlNeed'].forEach(x => $(x).onchange = renderTimeline);
  ['#gStud', '#gWimi', '#gTol', '#gKpi', '#gWithPlan'].forEach(x => $(x).onchange = renderGoals);
  $('#plName').onchange = () => { SPLAN.name = $('#plName').value.trim() || 'Planung'; renderPlanBadge(); };
  $('#plNew').onclick = () => openPlanForm('neu', {});
  $('#plSave').onclick = savePlan;
  $('#plLoad').onchange = e => { if (e.target.files[0]) loadPlan(e.target.files[0]); e.target.value = ''; };
  $('#plClear').onclick = () => { if (!SPLAN.items.length || confirm('Alle Planmaßnahmen der Stellenplanung löschen? Umzüge im Reiter Raumbelegung bleiben.' + (planDirty() ? '\nSie wurde seit dem letzten Speichern geändert.' : ''))) { SPLAN.items = []; planTouch(); renderAll(); } };
  $('#plApply').onchange = e => { PS.applyPlan = e.target.checked; planTouch(); renderAll(); };
  $('#wipToggle').onchange = e => setWip(e.target.checked);
  let wip = false; try { wip = localStorage.getItem(WIP_KEY) === '1'; } catch (e) { /* Speicher nicht verfügbar */ }
  setWip(wip, false);
  $('#plFormClose').onclick = closePlanForm; $('#plFormCancel').onclick = closePlanForm; $('#plFormOk').onclick = submitPlanForm;
  $('#plOverlay').onclick = e => { if (e.target.id === 'plOverlay') closePlanForm(); };
  document.addEventListener('click', e => { if (!e.target.closest('#tlMenu')) $('#tlMenu').classList.add('hidden'); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { $('#tlMenu').classList.add('hidden'); if (!$('#plOverlay').classList.contains('hidden')) closePlanForm(); } });
  $('#pdToList').onclick = () => showInDetail(+$('#pdOverlay').dataset.row);
  $('#gsInput').oninput = () => { GS.sel = -1; gsRender(); };
  $('#gsInput').onfocus = () => { if ($('#gsInput').value.trim()) gsRender(); };
  $('#gsInput').onblur = () => setTimeout(() => { if (document.activeElement !== $('#gsInput')) gsClose(); }, 120);
  $('#gsInput').onkeydown = gsKey;
  // Tastenkürzel: „/“ oder Strg/⌘+K setzt den Cursor in die Suche
  // Tastenkürzel: „/“ oder Strg/⌘+K setzt den Cursor in die Suche, solange ein Reiter des Bereichs offen ist
  document.addEventListener('keydown', e => {
    if (!PS.raw || !PERSONAL_REITER.includes(S.tab) || !$('#pdOverlay').classList.contains('hidden') || !$('#oeOverlay').classList.contains('hidden') || document.querySelector('dialog[open]')) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
    if ((e.key === '/' && !typing) || (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); $('#gsInput').focus(); $('#gsInput').select(); }
  });
  $('#pdOverlay').onclick = e => { if (e.target.id === 'pdOverlay') closePerson(); };
  $('#oeOverlay').onclick = e => { if (e.target.id === 'oeOverlay') closeOE(); };
  $('#oeClose').onclick = closeOE;
  // Links auf das Fenster (Cluster, Mitarbeiterkreis): in der Einfangphase, damit Zeile oder Überschrift darum nicht zusätzlich reagiert
  document.addEventListener('click', e => { const a = e.target.closest?.('a[data-fenster]'); if (!a) return; e.preventDefault(); e.stopPropagation(); fensterKlick(a); }, true);
  document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('a[data-fenster]')) e.stopPropagation(); }, true);
  $('#oeToList').onclick = () => { closeOE(); showUnitInDetail({type: OEF.type, name: OEF.oe, cluster: OEF.c}); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#pdOverlay').classList.contains('hidden')) closePerson(); else if (e.key === 'Escape' && !$('#oeOverlay').classList.contains('hidden')) closeOE(); else if (e.key === 'Escape' && !$('#dkOverlay').classList.contains('hidden')) closeDoku(); });
  $('#dtOpen').onclick = () => { const d = $$('#dtLists details'); const open = !d.every(x => x.open); d.forEach(x => x.open = open); };
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { chartDefaults(); if (PS.raw) renderAll(); });
  let rsT;
  window.addEventListener('resize', () => {
    // Spaltenauswahl der Personalliste anpassen, wenn sich die Breite über die Schwelle ändert (z. B. iPad drehen)
    clearTimeout(rsT); rsT = setTimeout(() => { if (PS.raw && S.tab === 'detail' && DT.lastNarrow !== isNarrow()) renderDetailList(); }, 150);
  });
}
