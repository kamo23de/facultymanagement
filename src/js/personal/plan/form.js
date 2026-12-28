// Planung: Formular für Planmaßnahmen
import {$, esc, r2} from '../../kern/util.js';
import {zeigt} from '../../kern/ebenen.js';
import {ebenenWort} from '../../kern/typ.js';
import {fmtD, isoD, parseIso, semIdx, semStart} from '../util.js';
import {PS} from '../state.js';
import {clusterOf, kreisOf} from '../parse.js';
import {clusterList, usedBase} from '../model.js';
import {planTouch, SPLAN} from './scenario.js';
import {renderAll} from '../../render.js';

export let PF = null;
export function openPlanForm(mode, ctx) {
  PF = {mode, ctx};
  // ebene: Feld einer Organisationsebene. Ist sie abgewählt, bleibt es verborgen im Formular, damit eine schon eingetragene Einheit erhalten bleibt
  const f = (lbl, html, hint, ebene) => { const a = ebene ? ` data-ebene="${ebene}"` : ''; return `<label${a}>${lbl}</label><div${a}>${html}</div>${hint ? `<div class="hint"${a}>${hint}</div>` : ''}`; };
  const dateIn = (id, d) => `<input type="date" id="${id}" value="${d == null ? '' : isoD(d)}">`;
  let title = '', body = '';
  if (mode === 'nach') {
    const r = ctx.prev, it = ctx.item;
    title = it ? 'Nachbesetzung bearbeiten' : 'Stelle nachbesetzen';
    body = `<div class="pf">${f('Bisherige Stelle', `<b>${esc([r.vorname, r.name].filter(Boolean).join(' '))}</b> · ${esc(kreisOf(r))} · ${esc(clusterOf(r))}${r.oe && zeigt('oe') ? ' · ' + esc(r.oe) : ''}<br><span class="note">${r.endType === 'Ruhestand' ? 'Ruhestand' : 'Vertragsende'} ${fmtD(r.ende)}</span>`)}
      ${f('Beginn der Nachfolge', dateIn('pfBeginn', it ? it.beginn : r.ende + 1), 'Lücke oder Überlappung ergibt sich aus dem Datum.')}
      ${f('Ende', dateIn('pfEnde', it ? it.ende : null), 'leer = unbefristet')}
      ${f('Umfang (VZÄ)', `<input type="number" id="pfVz" min="0.05" max="1" step="0.05" value="${it ? it.vz : (r.vz || 1)}">`)}
      ${f('Bezeichnung', `<input type="text" id="pfLabel" value="${esc(it ? it.label || '' : 'Nachbesetzung')}">`)}</div>`;
  } else if (mode === 'neu') {
    const it = ctx.item || {}, pre = ctx.pre || {};
    title = it.id ? 'Neue Stelle bearbeiten' : 'Neue Stelle planen';
    const kreisOpts = PS.kreisOrder.filter(k => k !== '(ohne Angabe)').map(k => `<option${(it.kreis || pre.kreis) === k ? ' selected' : ''}>${esc(k)}</option>`).join('');
    const clOpts = clusterList().filter(c => c !== '(ohne Cluster)').map(c => `<option${(it.cluster || pre.cluster || $('#tlCluster').value) === c ? ' selected' : ''}>${esc(c)}</option>`).join('');
    body = `<div class="pf">${f('Bezeichnung', `<input type="text" id="pfLabel" value="${esc(it.label || pre.label || 'Neue Stelle')}">`)}
      ${f('Mitarbeiterkreis', `<select id="pfKreis">${kreisOpts}</select>`)}
      ${f('Cluster', `<select id="pfCluster">${clOpts}</select>`)}
      ${f(ebenenWort('labor').name, `<select id="pfLab"></select><input type="text" id="pfLabNeu" class="hidden" placeholder="Name ${ebenenWort('labor').genitiv}">`, 'Auswahl aus dem gewählten Cluster', 'labor')}
      ${mitLabor() ? f(ebenenWort('elab').name, `<select id="pfElab"></select><input type="text" id="pfElabNeu" class="hidden" placeholder="Name ${ebenenWort('elab').genitiv}">`, 'Auswahl aus dem gewählten Cluster', 'elab') : ''}
      ${f('SAP-OE', `<select id="pfOe"></select><input type="text" id="pfOeNeu" class="hidden" placeholder="Name der SAP-OE">`, 'Auswahl aus dem gewählten Cluster', 'oe')}
      ${mitProfessur() ? f('Professur', `<select id="pfProf"></select><input type="text" id="pfProfNeu" class="hidden" placeholder="Name der Professur">`, 'Auswahl aus dem gewählten Cluster', 'prof') : ''}
      ${f('Beginn', dateIn('pfBeginn', it.beginn ?? pre.beginn ?? semStart(semIdx(PS.today) + 1)))}
      ${f('Ende', dateIn('pfEnde', it.ende ?? pre.ende ?? null), 'leer = unbefristet')}
      ${f('Umfang (VZÄ)', `<input type="number" id="pfVz" min="0.05" max="1" step="0.05" value="${it.vz ?? pre.vz ?? 1}">`, pre.hint || '')}
      ${'deputat' in PS.colMap ? f('Deputat (LVS)', `<input type="number" id="pfDep" min="0" step="0.5" value="${it.deputat ?? ''}"> <span class="note">für WiMi und sonstiges Personal; Professuren und LfbA zählen mit der Regellehrverpflichtung nach LVVO</span>`) : ''}
      ${f('kw-Vermerk', `<label class="ctl"><input type="checkbox" id="pfKw"${it.kw ? ' checked' : ''}> Stelle entfällt nach Vertragsende</label>`)}</div>`;
  } else if (mode === 'ende') {
    const r = ctx.prev, it = ctx.item;
    title = 'Vertragsende ändern';
    body = `<div class="pf">${f('Vertrag', `<b>${esc([r.vorname, r.name].filter(Boolean).join(' '))}</b> · ${esc(kreisOf(r))} · ${esc(clusterOf(r))}`)}
      ${f('Bisheriges Ende', r.ende == null ? 'unbefristet' : `${fmtD(r.ende)} <span class="note">(${r.endType})</span>`)}
      ${f('Neues Ende', dateIn('pfEnde', it ? it.ende : r.ende), 'Später = Verlängerung, früher = Verkürzung')}
      ${f('', `<label class="ctl"><input type="checkbox" id="pfUnbef"${it && it.ende == null ? ' checked' : ''}> unbefristet (Entfristung)</label>`)}</div>`;
  }
  $('#plFormTitle').textContent = title; $('#plFormBody').innerHTML = body;
  if (mode === 'neu') {
    const it = ctx.item || {}, pre = ctx.pre || {};
    const c = () => $('#pfCluster').value;
    unitSelect('pfOe', 'oe', c(), it.oe || pre.oe || tlOE(c())); unitSelect('pfLab', 'labor', c(), it.labor || pre.labor || tlLabor(c()));
    if ($('#pfElab')) unitSelect('pfElab', 'elab', c(), it.elab || pre.elab || tlElab(c()));
    if ($('#pfProf')) unitSelect('pfProf', 'prof', c(), it.prof || pre.prof || ($('#tlProf').value && $('#tlProf').value !== encodeURIComponent('(ohne Professur)') ? decodeURIComponent($('#tlProf').value) : ''));
    // Clusterwechsel: Listen neu füllen; eine gewählte Einheit bleibt nur, wenn es sie im neuen Cluster gibt
    // (ein unter „andere / neu …“ eingegebener Name bleibt stehen)
    const keep = (id, field) => $('#' + id).value === '__neu' ? unitValue(id) : (unitsInCluster(c(), field).includes(unitValue(id)) ? unitValue(id) : '');
    $('#pfCluster').onchange = () => {
      const o = keep('pfOe', 'oe'), l = keep('pfLab', 'labor'), e = $('#pfElab') && keep('pfElab', 'elab'), p = $('#pfProf') && keep('pfProf', 'prof');
      unitSelect('pfOe', 'oe', c(), o); unitSelect('pfLab', 'labor', c(), l);
      if ($('#pfElab')) unitSelect('pfElab', 'elab', c(), e);
      if ($('#pfProf')) unitSelect('pfProf', 'prof', c(), p);
    };
  }
  $('#plOverlay').classList.remove('hidden');
}
/** Vorbelegung aus dem Stellenplan-Filter „Laborbereich“, wenn er zum Cluster der Stelle passt */
const tlLabor = cl => { const v = $('#tlLab').value ? decodeURIComponent($('#tlLab').value) : ''; const [c, l] = v.split('\u0000');
  return v && c === cl && !l.startsWith('(ohne ') ? l : ''; };
/** Vorbelegung aus dem Stellenplan-Filter „SAP-OE“, wenn es sie im Cluster der Stelle gibt */
const tlOE = cl => { const v = $('#tlOE').value ? decodeURIComponent($('#tlOE').value) : '';
  return v && usedBase().some(r => clusterOf(r) === cl && r.oe === v) ? v : ''; };
/** Vorbelegung aus dem Stellenplan-Filter „Labor“, wenn es das Labor im Cluster der Stelle gibt */
const tlElab = cl => { const v = $('#tlElab').value ? decodeURIComponent($('#tlElab').value) : ''; return unitsInCluster(cl, 'elab').includes(v) ? v : ''; };
/** Labor und Professur im Formular nur, wenn die Personalliste sie ausdrücklich nennt */
const mitLabor = () => usedBase().some(r => r.elab);
const mitProfessur = () => usedBase().some(r => r.prof);
/** SAP-OE, Laborbereiche, Labore bzw. Professuren (field = 'oe' | 'labor' | 'elab' | 'prof') der Ist-Verträge im Cluster, alphabetisch. */
export const unitsInCluster = (cluster, field) => [...new Set(usedBase().filter(r => clusterOf(r) === cluster).map(r => r[field]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de'));
/* Auswahlliste füllen: (keine Angabe), Einträge des Clusters, „andere …“ mit Eingabefeld für einen neuen Namen.
   keep = gewünschter Wert; gibt es ihn im Cluster nicht (z. B. geladene Planung), steht er unter „andere / neu …“. */
function unitSelect(id, field, cluster, keep) {
  const list = unitsInCluster(cluster, field), sel = $('#' + id), neu = $('#' + id + 'Neu');
  const andere = keep && !list.includes(keep);
  sel.innerHTML = `<option value="">(keine Angabe)</option>` + list.map(o => `<option>${esc(o)}</option>`).join('') + `<option value="__neu">andere / neu …</option>`;
  sel.value = !keep ? '' : andere ? '__neu' : keep;
  neu.value = andere ? keep : '';
  neu.classList.toggle('hidden', sel.value !== '__neu');
  sel.onchange = () => { neu.classList.toggle('hidden', sel.value !== '__neu'); if (sel.value === '__neu') neu.focus(); };
}
const unitValue = id => $('#' + id).value === '__neu' ? $('#' + id + 'Neu').value.trim() : $('#' + id).value;
export function closePlanForm() { $('#plOverlay').classList.add('hidden'); $('#plFormBody').innerHTML = ''; PF = null; }
export function submitPlanForm() {
  if (!PF) return;
  const d = id => parseIso(($('#' + id) || {}).value || ''), num = id => { const v = parseFloat((($('#' + id) || {}).value || '').replace(',', '.')); return isFinite(v) ? v : null; };
  const {mode, ctx} = PF;
  let it = ctx.item ? ctx.item : {id: SPLAN.seq++, type: mode};
  if (mode === 'nach') {
    const b = d('pfBeginn'); if (b == null) return alert('Bitte einen Beginn angeben.');
    Object.assign(it, {row: ctx.prev.row, beginn: b, ende: d('pfEnde'), vz: r2(num('pfVz') || ctx.prev.vz || 1), label: $('#pfLabel').value.trim()});
    if (it.ende != null && it.ende < it.beginn) return alert('Das Ende liegt vor dem Beginn.');
  } else if (mode === 'neu') {
    const b = d('pfBeginn'); if (b == null) return alert('Bitte einen Beginn angeben.');
    Object.assign(it, {label: $('#pfLabel').value.trim() || 'Neue Stelle', kreis: $('#pfKreis').value, cluster: $('#pfCluster').value, oe: unitValue('pfOe'), labor: unitValue('pfLab'), elab: $('#pfElab') ? unitValue('pfElab') : it.elab || '', prof: $('#pfProf') ? unitValue('pfProf') : it.prof || '',
      beginn: b, ende: d('pfEnde'), vz: r2(num('pfVz') || 1), deputat: $('#pfDep') ? num('pfDep') : null, kw: $('#pfKw').checked});
    if (it.ende != null && it.ende < it.beginn) return alert('Das Ende liegt vor dem Beginn.');
  } else if (mode === 'ende') {
    const unbef = $('#pfUnbef').checked, e = d('pfEnde');
    if (!unbef && e == null) return alert('Bitte ein Datum angeben oder „unbefristet“ wählen.');
    Object.assign(it, {row: ctx.prev.row, ende: unbef ? null : e});
    SPLAN.items = SPLAN.items.filter(x => !(x.type === 'ende' && x.row === it.row && x !== it));
  }
  if (!SPLAN.items.includes(it)) SPLAN.items.push(it);
  closePlanForm(); planTouch(); renderAll();
}
export function deletePlanItem(id) { SPLAN.items = SPLAN.items.filter(i => i.id !== id); planTouch(); renderAll(); }
export function editPlanItem(id) {
  const it = SPLAN.items.find(i => i.id === id); if (!it) return;
  const prev = it.row != null ? usedBase().find(r => r.row === it.row) : null;
  openPlanForm(it.type, {item: it, prev});
}
