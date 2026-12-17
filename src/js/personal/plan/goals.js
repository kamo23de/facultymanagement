// Planung: Zielwerte mit Ampel
import {$, $$, esc, nf0, r2} from '../../kern/util.js';
import {isActive} from '../../kern/vertrag.js';
import {fmtD, nf1, semIdx, semLabel, semStart} from '../util.js';
import {PS} from '../state.js';
import {clusterOf} from '../parse.js';
import {clusterList, effVz, grpOf, used, withPlan} from '../model.js';
import {openPlanForm} from './form.js';
import {GOALS} from './scenario.js';

export let G_SEL = null;
export const setGSel = v => { G_SEL = v; };
export function goalEval(cl, D) {
  const stud = PS.students.filter(s => s.n > 0 && s.cluster === cl).reduce((t, s) => t + s.n, 0);
  let P = 0, L = 0, W = 0;
  for (const r of used()) { if (clusterOf(r) !== cl || !isActive(r, D)) continue; const g = grpOf(r), v = effVz(r, D); if (g === 'P') P = r2(P + v); else if (g === 'L') L = r2(L + v); else if (g === 'W') W = r2(W + v); }
  const PL = r2(P + L);
  const studRatio = stud && PL ? r2(stud / PL) : null, wimiRatio = P ? r2(W / P) : null;
  const needProf = stud ? Math.max(0, r2(stud / GOALS.stud - PL)) : 0;
  const needWimi = Math.max(0, r2(GOALS.wimi * P - W));
  const tol = GOALS.tol / 100;
  const lvlStud = !stud ? 'na' : studRatio == null ? 'bad' : studRatio <= GOALS.stud ? 'ok' : studRatio <= GOALS.stud * (1 + tol) ? 'warn' : 'bad';
  const lvlWimi = !P ? 'na' : wimiRatio >= GOALS.wimi ? 'ok' : wimiRatio >= GOALS.wimi * (1 - tol) ? 'warn' : 'bad';
  return {stud, P, L, PL, W, studRatio, wimiRatio, needProf, needWimi, lvlStud, lvlWimi};
}
export function renderGoals() {
  GOALS.stud = Math.max(1, +$('#gStud').value || 40); GOALS.wimi = Math.max(0, +$('#gWimi').value || 0); GOALS.tol = Math.max(0, +$('#gTol').value || 0);
  const kpi = $('#gKpi').value, withP = $('#gWithPlan').checked;
  const cur = semIdx(PS.today), sems = []; for (let i = cur; i <= cur + 20; i++) sems.push(i);
  const cls = clusterList().filter(c => c !== '(ohne Cluster)' && PS.students.some(s => s.cluster === c && s.n > 0));
  const ord = {ok: 0, na: 0, warn: 1, bad: 2}, ic = {ok: '✓', warn: '!', bad: '✕', na: '–'};
  const res = withPlan(withP, () => Object.fromEntries(cls.map(c => [c, sems.map(i => goalEval(c, semStart(i)))])));
  const cell = (c, j) => { const e = res[c][j]; const lv = kpi === 'stud' ? e.lvlStud : kpi === 'wimi' ? e.lvlWimi : (ord[e.lvlStud] >= ord[e.lvlWimi] ? e.lvlStud : e.lvlWimi);
    const txt = kpi === 'wimi' ? (e.wimiRatio == null ? '–' : nf1.format(e.wimiRatio)) : kpi === 'stud' ? (e.studRatio == null ? '–' : nf0.format(e.studRatio)) : '';
    const sel = G_SEL && G_SEL.c === c && G_SEL.j === j;
    return `<td class="c g-${lv}${sel ? ' sel' : ''}" data-c="${esc(c)}" data-j="${j}" title="${semLabel(sems[j])}: ${e.studRatio == null ? '–' : nf1.format(e.studRatio)} Stud./Prof. · ${e.wimiRatio == null ? '–' : nf1.format(e.wimiRatio)} WiMi/Prof."><span class="ic">${ic[lv]}</span>${txt}</td>`; };
  const firstMiss = c => { const j = res[c].findIndex(e => (kpi !== 'wimi' && e.lvlStud === 'bad') || (kpi !== 'stud' && e.lvlWimi === 'bad')); return j < 0 ? '<span class="note">–</span>' : semLabel(sems[j]); };
  $('#gMatrix').innerHTML = `<table class="gm"><tr><th>Cluster</th>${sems.map(i => `<th${i === cur ? ' style="color:var(--text-primary)"' : ''}>${semLabel(i).replace(' ', '<br>')}</th>`).join('')}<th>erstmals verfehlt</th></tr>` +
    cls.map(c => `<tr><td><b>${esc(c)}</b></td>${sems.map((_, j) => cell(c, j)).join('')}<td>${firstMiss(c)}</td></tr>`).join('') + '</table>' +
    (cls.length ? '' : '<p class="note">Keine Cluster mit Studierenden – im Studierendenblatt fehlen Daten.</p>');
  $$('#gMatrix td.c').forEach(td => td.onclick = () => { G_SEL = {c: td.dataset.c, j: +td.dataset.j}; renderGoals(); });
  if (G_SEL && res[G_SEL.c]) {
    const e = res[G_SEL.c][G_SEL.j], sem = sems[G_SEL.j];
    $('#gDetailTitle').textContent = `Fehlbedarf – ${G_SEL.c}, ${semLabel(sem)} (Stand ${fmtD(semStart(sem))})${withP ? ' · mit Planmaßnahmen' : ''}`;
    const profK = PS.kreisOrder.find(k => PS.catMap[k] === 'Professor/in'), wimiK = PS.kreisOrder.find(k => PS.catMap[k] === 'WiMi');
    const rnd = v => Math.ceil(v * 2 - 1e-9) / 2;   // auf halbe Stellen aufrunden
    $('#gDetail').innerHTML = `<table><tr><th></th><th class="n">Ist-Wert</th><th class="n">Ziel</th><th>Bewertung</th><th class="n">Fehlbedarf</th><th></th></tr>
      <tr><td>Studierende je Professur (inkl. LfbA)</td><td class="n">${e.studRatio == null ? '–' : nf1.format(e.studRatio)}<div class="note">${nf0.format(e.stud)} Stud. / ${nf1.format(e.PL)} VZÄ</div></td><td class="n">≤ ${nf0.format(GOALS.stud)}</td><td>${ic[e.lvlStud]} ${{ok: 'erreicht', warn: 'knapp', bad: 'verfehlt', na: '–'}[e.lvlStud]}</td>
        <td class="n">${e.needProf > 0 ? `<b>${nf1.format(e.needProf)} VZÄ Professur</b>` : '–'}</td><td>${e.needProf > 0 && profK ? `<button data-take="prof">Als Planmaßnahme übernehmen …</button>` : ''}</td></tr>
      <tr><td>WiMi je Professur (ohne LfbA)</td><td class="n">${e.wimiRatio == null ? '–' : nf1.format(e.wimiRatio)}<div class="note">${nf1.format(e.W)} / ${nf1.format(e.P)} VZÄ</div></td><td class="n">≥ ${nf1.format(GOALS.wimi)}</td><td>${ic[e.lvlWimi]} ${{ok: 'erreicht', warn: 'knapp', bad: 'verfehlt', na: '–'}[e.lvlWimi]}</td>
        <td class="n">${e.needWimi > 0 ? `<b>${nf1.format(e.needWimi)} VZÄ WiMi</b>` : '–'}</td><td>${e.needWimi > 0 && wimiK ? `<button data-take="wimi">Als Planmaßnahme übernehmen …</button>` : ''}</td></tr></table>
      <p class="note">Der Fehlbedarf ist die Menge an VZÄ, die zu Semesterbeginn zusätzlich nötig wäre, um den Zielwert genau zu erreichen. Beim Übernehmen wird er auf halbe Stellen aufgerundet; Sie können Umfang, Beginn und Ende im Formular anpassen.</p>`;
    $$('#gDetail [data-take]').forEach(b => b.onclick = () => { const prof = b.dataset.take === 'prof', need = prof ? e.needProf : e.needWimi;
      const beg = Math.max(semStart(sem), PS.today + 1);
      openPlanForm('neu', {pre: {kreis: prof ? profK : wimiK, cluster: G_SEL.c, beginn: beg, ende: prof ? null : beg + 3 * 365 - 1, vz: Math.min(1, rnd(need)), label: prof ? 'Neue Professur' : 'Neue WiMi-Stelle',
        hint: `Fehlbedarf ${nf1.format(need)} VZÄ${rnd(need) > 1 ? ' – für mehr als eine Stelle bitte mehrfach übernehmen' : ''}.`}}); });
  }
}
