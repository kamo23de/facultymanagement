// Ansicht Kapazität
import {$, $$, esc, nf0, r2} from '../../kern/util.js';
import {inRestPeriod, isActive} from '../../kern/vertrag.js';
import {typTitel} from '../../kern/typ.js';
import {css, fmtD, nf1, pctR, semIdx, semLabel, semStart, sumR} from '../util.js';
import {PS} from '../state.js';
import {catColor, clusterOf} from '../parse.js';
import {clusterList, isPartlyResting, used} from '../model.js';
import {elabOf, fillElabAuswahl, fillLabAuswahl, fillOEAuswahl, fillProfAuswahl, labKey, labSort, labTitel, oeOf, profOf} from './detail.js';
import {clusterLink, feinsteEinheit} from './oe-fenster.js';
import {fillClusterSelect} from './semester.js';
import {aufnahmejahre, bedarfAm, bedarfDatei, bedarfImJahr, studienjahrName, studienjahrVon} from '../bedarf.js';
import {renderCurriculum} from './curriculum.js';
import {axis, barDs, charts, endLabels, legendHtml, mkChart} from '../charts.js';
import {capBeitrag, capStats} from '../teaching.js';

/* Lehrangebot: Summe LVS je Semester der Personen mit aktivem Vertrag (Quelle: LVVO-Soll oder Deputat, siehe capBeitrag);
   Jahreslehrangebot = 2 × LVS je Semester
   (KapVO: jährliche Aufnahmekapazität = 2 × Lehrangebot je Semester / Curricularanteil).
   Erforderliche Kapazität je Studiengang = CNW × Studienplätze × Aufnahmen pro Jahr; mit der Tabelle „Lehrbedarf“ stattdessen
   CNW der Studienordnung × Aufnahme des Studienjahrs (bedarf.js). */
export const CAP_GROUPS = [['P', 'Professor/innen', 'Professor/in'], ['L', 'LfbA', 'LfbA'], ['W', 'WiMi', 'WiMi'], ['O', 'Sonstige', 'Sonstige']];
export const ART_COL = {Bachelor: '--s7', Master: '--s5', Sonstige: '--muted', '': '--muted'};
/* Zwei nebeneinanderstehende Diagramme mit gleicher Kategorie-Reihenfolge vertikal deckungsgleich machen */
export function alignCharts(a, b) {
  for (let pass = 0; pass < 2; pass++) {
    const A = a.chartArea, B = b.chartArea;
    const dt = Math.round(A.top - B.top), db = Math.round(A.bottom - B.bottom);
    if (!dt && !db) return;
    const pad = (c, top, bottom) => { const p = c.options.layout.padding = Object.assign({top: 0, bottom: 0, left: 0, right: 0}, c.options.layout.padding || {}); p.top += top; p.bottom += bottom; c.update('none'); };
    if (dt > 0) pad(b, dt, 0); else if (dt < 0) pad(a, -dt, 0);
    if (db < 0) pad(b, 0, -db); else if (db > 0) pad(a, 0, db);
  }
}
const CAP_OPEN = new Map();   // Cluster → aufgeklappt? (Liste je SAP-OE; bleibt beim Neuzeichnen erhalten)
export function renderCapacity() {
  const cur = semIdx(PS.today), sel = $('#capWhen'), prev = sel.value;
  sel.innerHTML = `<option value="today">heute (${fmtD(PS.today)})</option>` + Array.from({length: 20}, (_, j) => cur + 1 + j).map(i => `<option value="${i}">${semLabel(i)}</option>`).join('');
  sel.value = [...sel.options].some(o => o.value === prev) ? prev : 'today';
  const D = sel.value === 'today' ? PS.today : semStart(+sel.value);
  fillClusterSelect($('#capCluster'));
  const cf = $('#capCluster').value || null, intakes = +$('#capIntakes').value;
  // Laborbereich, SAP-OE und Professur wirken nur auf die Kapazität je SAP-OE; Bilanz und Studiengänge
  // bleiben je Cluster. Angeboten werden nur Laborbereiche und SAP-OE mit aktivem Vertrag am Stichtag (sonst bliebe
  // die Liste leer); jede Auswahl richtet sich nach den davor
  const lf = fillLabAuswahl('capLab', cf, r => (!cf || clusterOf(r) === cf) && isActive(r, D));
  const ef = fillElabAuswahl('capElab', 'capElabCtl', r => (!cf || clusterOf(r) === cf) && (!lf || labKey(r) === lf) && isActive(r, D));
  const oef = fillOEAuswahl('capOE', r => (!cf || clusterOf(r) === cf) && (!lf || labKey(r) === lf) && (!ef || elabOf(r) === ef) && isActive(r, D));
  const pf = fillProfAuswahl('capProf', 'capProfCtl', r => (!cf || clusterOf(r) === cf) && (!lf || labKey(r) === lf) && (!ef || elabOf(r) === ef) && (!oef || oeOf(r) === oef));
  const Q = $('#capSource').value || 'lvvo', LV = Q === 'lvvo';
  $('#capErm').checked = PS.mitErm; $('#capErm').disabled = !LV;   // die Spalte „Deputat“ kennt keine getrennten Freistellungen
  const hasDep = 'deputat' in PS.colMap, sm = PS.raw.stud ? PS.raw.stud.map : {}, LB = PS.bedarf, hasReq = LB ? ['sg', 'so', 'au'].every(a => LB.blaetter[a]) : 'cnw' in sm && 'pl' in sm;
  const ws = studienjahrVon(semIdx(D));
  $('#capIntakesCtl').classList.toggle('hidden', !!LB);   // die Aufnahmen je Jahr stehen dann in der Tabelle
  $('#capMissing').innerHTML = [!hasDep ? (LV ? '⚠ Im Personalblatt fehlt die Spalte <b>Deputat</b> – die Lehre der WiMi kann nicht berücksichtigt werden; Professuren und LfbA zählen mit dem Soll nach LVVO.' : '⚠ Im Personalblatt fehlt die Spalte <b>Deputat</b> – das Lehrangebot kann nicht berechnet werden.') : '',
    !hasReq && LB ? '⚠ In der Tabelle zum Lehrbedarf fehlt mindestens eines der Blätter <b>Studiengänge</b>, <b>Studienordnungen</b> und <b>Aufnahme</b> – die erforderliche Kapazität kann nicht berechnet werden.' :
    !hasReq ? '⚠ Im Studierendenblatt fehlen die Spalten <b>CNW</b> und/oder <b>Studienplätze</b> – die erforderliche Kapazität kann nicht berechnet werden.' : ''].filter(Boolean).join('<br>');
  $('#capMissing').classList.toggle('hidden', hasDep && hasReq);
  const act = used().filter(r => isActive(r, D));
  const T = capStats(act, D, Q);
  // Erforderliche Kapazität je Studiengang
  const sg = LB ? bedarfAm(LB, D) : PS.students.map(s => ({...s, req: (s.cnw > 0 && s.pl >= 0 && !s.cnwErr && !s.plErr) ? r2(s.cnw * s.pl * intakes) : null}));
  const reqTot = sumR(sg, s => s.req);
  const reqBy = {}; sg.forEach(s => { if (s.req != null) reqBy[s.cluster || '(ohne Cluster)'] = r2((reqBy[s.cluster || '(ohne Cluster)'] || 0) + s.req); });
  const fmtS = v => nf1.format(v);
  const bal = r2(T.year - reqTot), util = T.year ? r2(reqTot / T.year * 100) : null;
  const utilPill = u => u == null ? '<span class="note">–</span>' : `<span class="pill ${u > 100 ? 'sev-E' : u >= 90 ? 'sev-W' : ''}" ${u < 90 ? 'style="border-color:var(--good)"' : ''}>${nf1.format(u)} %${u > 100 ? ' · Überlast' : u >= 90 ? ' · knapp' : ''}</span>`;
  const balTxt = b => `<span class="${b < 0 ? 'down' : 'up'}">${b < 0 ? '−' : '+'}${fmtS(Math.abs(b))}</span>`;
  $('#capKpis').innerHTML = [
    ['Lehrangebot je Semester', fmtS(T.sws) + ' LVS', LV ? `${T.teach} Lehrende · Soll nach LVVO, ${PS.raw.erm ? `genehmigte Freistellungen ${fmtS(T.erm)} LVS ${PS.mitErm ? '' : 'nicht '}abgezogen` : 'kein Blatt „Ermäßigungen“ geladen'}` : `${T.teach} Lehrende mit Deputat · ${T.support} unterstützend (Deputat 0)`],
    ['Lehrangebot je Jahr', fmtS(T.year), 'Deputatstunden (2 × LVS je Semester)'],
    ['Erforderliche Kapazität je Jahr', fmtS(reqTot), LB ? `Studienjahr ${studienjahrName(ws)}: CNW × Aufnahme, ${sg.filter(s => s.req != null && s.posten.length).length} Studiengänge` : `CNW × Studienplätze${intakes === 2 ? ' × 2 Aufnahmen' : ''}, ${sg.filter(s => s.req != null).length} Studiengänge`],
    ['Bilanz', balTxt(bal), bal < 0 ? 'Deputatstunden fehlen' : 'Deputatstunden Reserve'],
    ['Auslastung', util == null ? '–' : nf1.format(util) + ' %', util == null ? '' : util > 100 ? '⛔ Lehrangebot reicht nicht aus' : util >= 90 ? '⚠ knapp' : '✓ ausreichend'],
  ].map(([l, v, d]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="d">${d}</div></div>`).join('');
  const restDep = used().filter(r => inRestPeriod(r, D) && capBeitrag(r, D, Q, true) > 0);
  // Vertretungen: nur aktive Verträge zählen – die Vertretung zählt, der vertretene ruhende Vertrag nicht
  const vtAct = used().filter(r => r.vertretene && isActive(r, D));
  const vtDouble = vtAct.filter(r => !inRestPeriod(r.vertretene, D));
  $('#capSub').textContent = `Stand ${fmtD(D)}${sel.value === 'today' ? '' : ' (' + semLabel(+sel.value) + ')'} · nur Personen mit aktivem Vertrag · ${LV ? 'Professuren und LfbA mit dem Soll nach LVVO (Regellehrverpflichtung anteilig' + (PS.mitErm ? ' − Ermäßigungen' : ', genehmigte Freistellungen nicht berücksichtigt') + '), WiMi und sonstiges Personal mit dem Deputat' : 'Deputat aus der Tabelle (ohne LVVO)'} · ${LB ? `Bedarf für das Studienjahr ${studienjahrName(ws)} aus ${bedarfDatei()}` : 'Studierenden- und Studiengangsdaten unverändert.'}` +
    (restDep.length ? ` · Nicht gezählt, da ruhend: ${nf1.format(sumR(restDep, r => r2(capBeitrag(r, D, Q, true) - (capBeitrag(r, D, Q) || 0))))} LVS aus ${restDep.length} ${restDep.length === 1 ? 'Vertrag' : 'Verträgen'}${restDep.some(r => isPartlyResting(r, D)) ? ` (davon ${restDep.filter(r => isPartlyResting(r, D)).length} teilweise ruhend)` : ''}.` : '') +
    (vtAct.length ? ` · Gezählt als aktive Vertretung: ${vtAct.length} ${vtAct.length === 1 ? 'Vertrag' : 'Verträge'} mit ${nf1.format(sumR(vtAct, r => capBeitrag(r, D, Q) || 0))} LVS.` : '');
  $('#capDouble').innerHTML = vtDouble.length ? `⚠ ${vtDouble.length} ${vtDouble.length === 1 ? 'Vertretung bezieht' : 'Vertretungen beziehen'} sich auf ${vtDouble.length === 1 ? 'einen Vertrag, der' : 'Verträge, die'} am Stichtag nicht ruh${vtDouble.length === 1 ? 't' : 'en'} – beide Verträge sind aktiv und werden gezählt (${vtDouble.map(r => esc(r.name) + ' → ' + esc(r.vertretene.name)).join(', ')}). Bitte in der Datenprüfung klären.` : '';
  $('#capDouble').classList.toggle('hidden', !vtDouble.length);

  // ---- je Cluster ----
  const cls = clusterList().filter(c => act.some(r => clusterOf(r) === c));
  Object.keys(reqBy).forEach(c => { if (!cls.includes(c)) cls.push(c); });
  cls.sort((a, b) => a.localeCompare(b, 'de'));
  const cs = Object.fromEntries(cls.map(c => [c, capStats(act.filter(r => clusterOf(r) === c), D, Q)]));
  const ohneAngebot = cls.filter(c => !(cs[c].sws > 0));   // ausgeblendet; mit Bedarf werden sie unter der Tabelle genannt
  cls.splice(0, cls.length, ...cls.filter(c => cs[c].sws > 0));
  const grpDs = (labels, stats) => CAP_GROUPS.map(([k, l, cat]) => barDs(l, labels.map((_, i) => stats[i][k]), catColor(cat), {stack: 's', borderRadius: 0, borderWidth: {right: 2}, borderColor: css('--card'), maxBarThickness: 22}));
  $('#lgCapCl').innerHTML = legendHtml(CAP_GROUPS.map(([, l, cat]) => [catColor(cat), l]));
  $('#capClBox').style.height = Math.max(200, cls.length * 44 + 60) + 'px';
  const totLbl = (vals) => ({id: 'totLbl', afterDatasetsDraw(c) { const ctx = c.ctx; ctx.save(); ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = css('--text-secondary'); ctx.textBaseline = 'middle';
    vals.forEach((v, j) => { let x = c.scales.x.left; c.data.datasets.forEach((_, i) => { const el = c.getDatasetMeta(i).data[j]; if (el && el.x > x) x = el.x; }); if (v) ctx.fillText(fmtS(v), x + 5, c.scales.y.getPixelForValue(j)); }); ctx.restore(); }});
  mkChart('cCapCl', {type: 'bar', plugins: [totLbl(cls.map(c => cs[c].sws))], data: {labels: cls, datasets: grpDs(cls, cls.map(c => cs[c]))},
    options: {indexAxis: 'y', layout: {padding: {right: 50}}, scales: {x: axis({stacked: true, beginAtZero: true, title: {display: true, text: 'LVS je Semester'}}), y: axis({stacked: true, grid: {display: false}})},
      plugins: {tooltip: {mode: 'index', filter: x => x.raw > 0, callbacks: {label: c => ` ${c.dataset.label}: ${fmtS(c.raw)} LVS`, footer: it => 'Summe: ' + fmtS(cs[cls[it[0].dataIndex]].sws) + ' LVS'}}}}});
  // verfügbar vs. erforderlich je Cluster
  const balCls = cls;
  $('#lgCapBal').innerHTML = legendHtml([[css('--s1'), 'Lehrangebot je Jahr (verfügbar)'], [css('--s2'), 'Erforderliche Kapazität je Jahr']]);
  $('#capBalBox').style.height = Math.max(200, balCls.length * 52 + 60) + 'px';
  mkChart('cCapBal', {type: 'bar', plugins: [endLabels], data: {labels: balCls, datasets: [
      barDs('Lehrangebot je Jahr', balCls.map(c => cs[c].year), css('--s1'), {maxBarThickness: 14}),
      barDs('Erforderliche Kapazität je Jahr', balCls.map(c => reqBy[c] || 0), css('--s2'), {maxBarThickness: 14})]},
    options: {indexAxis: 'y', layout: {padding: {right: 60}}, scales: {x: axis({beginAtZero: true, title: {display: true, text: 'Deputatstunden je Jahr'}}), y: axis({grid: {display: false}})},
      plugins: {endLabels: {enabled: true, fmt: fmtS}, tooltip: {callbacks: {label: c => ` ${c.dataset.label}: ${fmtS(c.raw)}`,
        footer: it => { const c = balCls[it[0].dataIndex], y = cs[c].year, q = reqBy[c] || 0; return [`Bilanz: ${y - q < 0 ? '−' : '+'}${fmtS(Math.abs(r2(y - q)))}`, `Auslastung: ${y ? nf1.format(r2(q / y * 100)) + ' %' : '–'}`]; }}}}}});
  const row = (lbl, st, req, cls2) => { const b = req == null ? null : r2(st.year - req), u = (req != null && st.year) ? r2(req / st.year * 100) : null;
    return `<tr class="${cls2 || ''}"><td>${lbl}</td><td class="n">${st.teach}</td><td class="n">${st.support}</td>${CAP_GROUPS.map(([k]) => `<td class="n">${fmtS(st[k])}</td>`).join('')}<td class="n"><b>${fmtS(st.sws)}</b></td><td class="n">${fmtS(st.year)}</td><td class="n">${req == null ? '<span class="note">–</span>' : fmtS(req)}</td><td class="n">${b == null ? '<span class="note">–</span>' : balTxt(b)}</td><td class="n">${req == null ? '<span class="note">–</span>' : utilPill(u)}</td></tr>`; };
  const head = (first) => `<tr><th>${first}</th><th class="n">Lehrende</th><th class="n">unterstützend</th>${CAP_GROUPS.map(([, l, cat]) => `<th class="n"><span class="sw" style="background:${catColor(cat)}"></span>${l} (LVS)</th>`).join('')}<th class="n">LVS je Semester</th><th class="n">Lehrangebot je Jahr</th><th class="n">Erforderlich je Jahr</th><th class="n">Bilanz</th><th class="n">Auslastung</th></tr>`;
  const fehlend = ohneAngebot.filter(c => reqBy[c]);
  $('#capClTable').innerHTML = `<table>${head('Cluster')}${cls.map(c => row(clusterLink(c, D), cs[c], reqBy[c] ?? null)).join('')}${row('Fakultät gesamt', T, reqTot, 'tot')}</table>` +
    (fehlend.length ? `<p class="note">Ohne Lehrangebot und deshalb nicht dargestellt, aber mit erforderlicher Kapazität: ${fehlend.map(c => `${esc(c)} (${fmtS(reqBy[c])} je Jahr)`).join(', ')} – in „Fakultät gesamt“ enthalten.</p>` : '');

  // ---- je SAP-OE (ohne diese Ebene je Labor oder Laborbereich) ----
  const E = feinsteEinheit(), einheitOf = E ? E.von : () => 'alle Einheiten';
  $('#capOeCard').classList.toggle('hidden', !E);
  $('#capOeTitel').textContent = `Verfügbare Kapazität je ${E?.name}`; $('#capOeArt').textContent = E?.mehrzahl;
  const oeAct = act.filter(r => (!cf || clusterOf(r) === cf) && (!lf || labKey(r) === lf) && (!ef || elabOf(r) === ef) && (!oef || oeOf(r) === oef) && (!pf || profOf(r) === pf));
  const oeKeys = [...new Set(oeAct.map(r => clusterOf(r) + '\u0000' + einheitOf(r)))].sort(labSort);
  const os = Object.fromEntries(oeKeys.map(k => [k, capStats(oeAct.filter(r => clusterOf(r) + '\u0000' + einheitOf(r) === k), D, Q)]));
  const oeLabels = oeKeys.map(k => { const [c, o] = k.split('\u0000'); return cf ? o : `${o} (${c})`; });
  const oeShown = oeKeys.filter(k => os[k].sws > 0);
  $('#lgCapOe').innerHTML = legendHtml(CAP_GROUPS.map(([, l, cat]) => [catColor(cat), l]));
  $('#capOeBox').style.height = Math.max(200, oeShown.length * 30 + 60) + 'px';
  const oeL = oeShown.map(k => oeLabels[oeKeys.indexOf(k)]);
  mkChart('cCapOe', {type: 'bar', plugins: [totLbl(oeShown.map(k => os[k].sws))], data: {labels: oeL, datasets: grpDs(oeL, oeShown.map(k => os[k]))},
    options: {indexAxis: 'y', layout: {padding: {right: 50}}, scales: {x: axis({stacked: true, beginAtZero: true, title: {display: true, text: 'LVS je Semester'}}), y: axis({stacked: true, grid: {display: false}})},
      plugins: {tooltip: {mode: 'index', filter: x => x.raw > 0, callbacks: {label: c => ` ${c.dataset.label}: ${fmtS(c.raw)} LVS`, footer: it => 'Summe: ' + fmtS(os[oeShown[it[0].dataIndex]].sws) + ' LVS'}}}}});
  const oeCl = [...new Set(oeShown.map(k => k.split('\u0000')[0]))];
  const rowO = (k, st, share) => `<tr class="click" data-capoe="${encodeURIComponent(k)}" tabindex="0" title="Personen ${E?.wort([k.split('\u0000')[1]]).genitiv} anzeigen"><td>${esc(k.split('\u0000')[1])}</td><td class="n">${st.teach}</td><td class="n">${st.support}</td>${CAP_GROUPS.map(([k]) => `<td class="n">${fmtS(st[k])}</td>`).join('')}<td class="n"><b>${fmtS(st.sws)}</b></td><td class="n">${fmtS(st.year)}</td><td class="n">${share == null ? '' : nf1.format(share) + ' %'}</td></tr>`;
  const namen = l => l.map(k => k.split('\u0000')[1]), zahl = l => { const w = E?.wort(namen(l)); return `${l.length} ${l.length === 1 ? w?.name : w?.mehrzahl}`; };
  const headO = l => `<tr><th>${E?.wort(namen(l)).name}</th><th class="n">Lehrende</th><th class="n">unterstützend</th>${CAP_GROUPS.map(([, l, cat]) => `<th class="n"><span class="sw" style="background:${catColor(cat)}"></span>${l} (LVS)</th>`).join('')}<th class="n">LVS je Semester</th><th class="n">Lehrangebot je Jahr</th><th class="n">Anteil am Cluster</th></tr>`;
  const offen = c => CAP_OPEN.has(c) ? CAP_OPEN.get(c) : oeCl.length === 1 || !!cf;
  $('#capOeTable').innerHTML = !oeCl.length ? `<p class="note">${E?.keine} mit Lehrangebot am Stichtag${lf ? ` in ${esc(labTitel(lf, !cf))}` : ''}${ef ? ` in ${esc(typTitel('elab', ef))}` : ''}${oef ? ` in ${esc(oef)}` : ''}${pf ? ` für die Professur ${esc(pf)}` : ''}.</p>` :
    `<div class="row" style="margin-bottom:8px"><button data-cap-all="1">Alle aufklappen</button><button data-cap-all="0">Alle zuklappen</button>` +
    `<span class="note">${zahl(oeShown)} mit Lehrangebot in ${oeCl.length} ${oeCl.length === 1 ? 'Cluster' : 'Clustern'}${lf ? ` · nur ${esc(labTitel(lf, !cf))}` : ''}${ef ? ` · nur ${esc(typTitel('elab', ef))}` : ''}${oef ? ` · nur ${esc(oef)}` : ''}${pf ? ` · nur Professur ${esc(pf)}` : ''}</span></div>` +
    oeCl.map(c => {
      const cst = capStats(oeAct.filter(r => clusterOf(r) === c), D, Q), keys = oeShown.filter(k => k.startsWith(c + '\u0000'));
      return `<details class="kreis" data-cluster="${esc(c)}"${offen(c) ? ' open' : ''}><summary><b>${clusterLink(c, D)}</b>` +
        `<span class="ksum">${zahl(keys)} · ${cst.teach} Lehrende · ${fmtS(cst.sws)} LVS je Semester · Lehrangebot je Jahr ${fmtS(cst.year)}</span></summary>` +
        `<div style="overflow-x:auto"><table>${headO(keys)}${keys.map(k => rowO(k, os[k], pctR(os[k].sws, cst.sws))).join('')}</table></div></details>`;
    }).join('');
  $$('#capOeTable details[data-cluster]').forEach(d => d.addEventListener('toggle', () => CAP_OPEN.set(d.dataset.cluster, d.open)));
  // Klick auf eine SAP-OE: Personen als Overlay (wie in Betreuung & WiMi)
  $$('#capOeTable [data-capoe]').forEach(el => {
    const [c, oe] = decodeURIComponent(el.dataset.capoe).split('\u0000'), auf = () => E.zeige(c, oe, D);
    el.onclick = auf; el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); auf(); } };
  });
  $$('#capOeTable button[data-cap-all]').forEach(btn => btn.onclick = () => { const on = btn.dataset.capAll === '1'; oeCl.forEach(c => CAP_OPEN.set(c, on)); $$('#capOeTable details[data-cluster]').forEach(d => { d.open = on; }); });

  // ---- erforderliche Kapazität je Studiengang ----
  const sgs = [...sg].sort((a, b) => (b.req ?? -1) - (a.req ?? -1) || a.sg.localeCompare(b.sg, 'de'));
  const sgL = sgs.map(s => s.sg || '(ohne Namen)');
  const arts = [...new Set(sgs.map(s => s.art || ''))];
  $('#lgCapSg').innerHTML = legendHtml(arts.map(a => [css(ART_COL[a]), a || 'Art unbekannt']));
  const h = Math.max(220, sgs.length * 30 + 60) + 'px'; $('#capSgBox').style.height = h; $('#capStBox').style.height = h;
  const colors = sgs.map(s => css(ART_COL[s.art || '']));
  mkChart('cCapSg', {type: 'bar', plugins: [endLabels], data: {labels: sgL, datasets: [barDs('Erforderliche Kapazität je Jahr', sgs.map(s => s.req), colors, {maxBarThickness: 18})]},
    options: {indexAxis: 'y', layout: {padding: {right: 60}}, scales: {x: axis({beginAtZero: true, afterFit: sc => { sc.height = 48; }, title: {display: true, text: `Deputatstunden je Jahr (CNW × ${LB ? 'Aufnahme' : 'Studienplätze'})`}}), y: axis({grid: {display: false}})},
      plugins: {endLabels: {enabled: true, fmt: fmtS}, tooltip: {callbacks: {label: c => { const s = sgs[c.dataIndex]; return s.req == null ? ' nicht berechenbar (CNW/Studienplätze fehlen)' : LB ? [...s.posten.map(p => ` ${semLabel(p.sem)}: ${nf0.format(p.aufnahme)} × CNW ${fmtS(p.so.cnw)} (${p.so.kz}) = ${fmtS(p.req)}`), ` ${s.art || 'Art unbekannt'} · ${s.cluster || 'ohne Cluster'}`] : [` ${fmtS(s.req)} = CNW ${fmtS(s.cnw)} × ${s.pl} Plätze${intakes === 2 ? ' × 2' : ''}`, ` ${s.art || 'Art unbekannt'} · ${s.cluster || 'ohne Cluster'}`]; }}}}}});
  mkChart('cCapSt', {type: 'bar', plugins: [endLabels], data: {labels: sgL, datasets: [barDs('Eingeschriebene Studierende', sgs.map(s => s.n), colors, {maxBarThickness: 18})]},
    options: {indexAxis: 'y', layout: {padding: {right: 50}}, scales: {x: axis({beginAtZero: true, afterFit: sc => { sc.height = 48; }, title: {display: true, text: 'Eingeschriebene Studierende'}}), y: axis({grid: {display: false}, ticks: {display: false}})},
      plugins: {endLabels: {enabled: true, fmt: v => nf0.format(v)}, tooltip: {callbacks: {title: it => sgL[it[0].dataIndex], label: c => { const s = sgs[c.dataIndex]; return [` ${nf0.format(s.n ?? 0)} Studierende`, ` ${s.pl ? nf1.format(r2((s.n ?? 0) / s.pl)) + ' je Studienplatz einer Kohorte' : ''}`]; }}}}}});
  alignCharts(charts.cCapSg, charts.cCapSt);
  const artSum = a => { const l = sg.filter(s => (s.art || '') === a); return {req: sumR(l, s => s.req), pl: l.reduce((t, s) => t + (s.pl || 0), 0), n: l.reduce((t, s) => t + (s.n || 0), 0)}; };
  const sgRow = s => `<tr><td><span class="sw" style="background:${css(ART_COL[s.art || ''])}"></span>${esc(s.sg)}</td><td>${esc(s.art || s.artRaw || '–')}</td><td>${esc(s.cluster || '–')}</td><td class="n">${s.cnw == null ? '<span class="note">–</span>' : fmtS(s.cnw)}</td><td class="n">${s.pl == null ? '<span class="note">–</span>' : nf0.format(s.pl)}</td><td class="n"><b>${s.req == null ? '<span class="sev-E">nicht berechenbar</span>' : fmtS(s.req)}</b></td><td class="n">${s.req == null || !reqTot ? '' : nf1.format(pctR(s.req, reqTot)) + ' %'}</td><td class="n">${s.n == null ? '–' : nf0.format(s.n)}</td><td class="n">${s.pl ? nf1.format(r2((s.n || 0) / s.pl)) : '–'}</td></tr>`;
  $('#capVerlaufCard').classList.toggle('hidden', !LB);
  $('#capSgFormel').textContent = LB ? 'CNW der Studienordnung × Aufnahme des Studienjahrs (Deputatstunden je Jahr). Es zählen die Anfänger, solange sie fehlen die Studienplätze.' : 'CNW × Studienplätze (Deputatstunden je Jahr bei der gewählten Zahl an Aufnahmen).';
  renderCurriculum(LB, ws, sg, c => c == null ? T.year : cs[c]?.year ?? 0);
  if (LB) { renderSgBedarf(sg, reqTot, ws, arts, artSum); renderVerlauf(LB, D, ws, Q); return; }
  $('#capSgTable').innerHTML = `<table><tr><th>Studiengang</th><th>Art</th><th>Cluster</th><th class="n">CNW</th><th class="n">Studienplätze</th><th class="n">Erforderliche Kapazität je Jahr</th><th class="n">Anteil</th><th class="n">Eingeschriebene Studierende</th><th class="n">Studierende je Studienplatz</th></tr>` +
    sgs.map(sgRow).join('') +
    arts.map(a => { const x = artSum(a); return `<tr class="tot"><td>Summe ${esc(a || 'Art unbekannt')}</td><td></td><td></td><td></td><td class="n">${nf0.format(x.pl)}</td><td class="n">${fmtS(x.req)}</td><td class="n">${reqTot ? nf1.format(pctR(x.req, reqTot)) + ' %' : ''}</td><td class="n">${nf0.format(x.n)}</td><td></td></tr>`; }).join('') +
    `<tr class="tot"><td>Gesamt</td><td></td><td></td><td></td><td class="n">${nf0.format(sg.reduce((t, s) => t + (s.pl || 0), 0))}</td><td class="n">${fmtS(reqTot)}</td><td class="n">100,00 %</td><td class="n">${nf0.format(sg.reduce((t, s) => t + (s.n || 0), 0))}</td><td></td></tr></table>`;
}

const strich = '<span class="note">–</span>', zahl = v => v == null ? strich : nf0.format(v);
/** Tabelle je Studiengang aus der Tabelle „Lehrbedarf“: Studienordnungen, Studienplätze und Anfänger des Studienjahrs */
function renderSgBedarf(sg, reqTot, ws, arts, artSum) {
  const fort = sg.filter(s => s.fort != null), summe = (liste, f) => liste.reduce((t, s) => t + (s[f] || 0), 0);
  const zusatz = s => !s.posten.length ? 'keine Aufnahme' : s.fort != null ? `wie ${studienjahrName(s.fort)}` : '';
  $('#capSgTable').innerHTML = `<table><tr><th>Studiengang</th><th>Art</th><th>Cluster</th><th>Studienordnung</th><th class="n">CNW</th><th class="n">Studienplätze ${studienjahrName(ws)}</th><th class="n">Anfänger ${studienjahrName(ws)}</th><th class="n">Erforderliche Kapazität je Jahr</th><th class="n">Anteil</th><th class="n">Eingeschriebene Studierende</th></tr>` +
    sg.map(s => `<tr><td><span class="sw" style="background:${css(ART_COL[s.art || ''])}"></span>${esc(s.sg)}</td><td>${esc(s.art || s.artRaw || '–')}</td><td>${esc(s.cluster || '–')}</td><td>${esc(s.ordnungen.join(', ')) || strich}${zusatz(s) ? ` <span class="note">${zusatz(s)}</span>` : ''}</td>` +
      `<td class="n">${s.cnw != null ? nf1.format(s.cnw) : s.ordnungen.length > 1 ? 'je Ordnung' : strich}</td><td class="n">${zahl(s.plaetze)}</td><td class="n">${zahl(s.anf)}</td><td class="n"><b>${s.req == null ? '<span class="sev-E">nicht berechenbar</span>' : nf1.format(s.req)}</b></td>` +
      `<td class="n">${s.req == null || !reqTot ? '' : nf1.format(pctR(s.req, reqTot)) + ' %'}</td><td class="n">${zahl(s.n)}</td></tr>`).join('') +
    [...arts.map(a => [`Summe ${a || 'Art unbekannt'}`, sg.filter(s => (s.art || '') === a), artSum(a).req]), ['Gesamt', sg, reqTot]].map(([name, liste, req]) =>
      `<tr class="tot"><td>${esc(name)}</td><td></td><td></td><td></td><td></td><td class="n">${nf0.format(summe(liste, 'plaetze'))}</td><td class="n">${liste.some(s => s.anf != null) ? nf0.format(summe(liste, 'anf')) : strich}</td><td class="n">${nf1.format(req)}</td><td class="n">${reqTot ? nf1.format(pctR(req, reqTot)) + ' %' : ''}</td><td class="n">${nf0.format(summe(liste, 'n'))}</td></tr>`).join('') + '</table>' +
    (fort.length ? `<p class="note">Für ${studienjahrName(ws)} ist noch keine Aufnahme eingetragen bei: ${fort.map(s => esc(s.sg)).join(', ')}. Dort gelten die Studienplätze des letzten eingetragenen Studienjahrs weiter.</p>` : '');
}
/** Aufnahme und Bedarf im Verlauf der Studienjahre, dazu das Lehrangebot ab dem laufenden Jahr (frühere Verträge stehen nicht verlässlich in der Personalliste) */
function renderVerlauf(B, D, wahl, Q) {
  const jahre = aufnahmejahre(B, D), spalten = jahre.map(ws => bedarfImJahr(B, ws)), heute = studienjahrVon(semIdx(PS.today));
  const tag = ws => ws === wahl ? D : ws === heute ? PS.today : semStart(ws);
  const angebot = jahre.map(ws => ws < heute ? null : capStats(used().filter(r => isActive(r, tag(ws))), tag(ws), Q).year);
  const bedarf = spalten.map(z => sumR(z, x => x.req)), offen = spalten.map(z => z.some(x => x.ohneWert));
  const k = ws => ws === wahl ? ' style="background:var(--neutral-mid)"' : '';
  const zelle = (z, ws) => `<td class="n"${k(ws)}>${!z.posten.length ? strich : `<b>${nf0.format(z.aufnahme)}</b>${z.fort != null ? '**' : z.geplant ? '*' : ''}<br><span class="note">${z.req == null ? 'nicht berechenbar' : nf1.format(z.req)}</span>`}</td>`;
  const summe = (name, werte) => `<tr class="tot"><td>${name}</td>${werte.map((w, i) => `<td class="n"${k(jahre[i])}>${w ?? strich}</td>`).join('')}</tr>`;
  $('#capVerlauf').innerHTML = `<table data-nosort><tr><th>Studiengang</th>${jahre.map(ws => `<th class="n"${k(ws)}>${studienjahrName(ws)}</th>`).join('')}</tr>` +
    B.sg.filter(s => s.kz).map((s, i) => `<tr><td>${esc(s.name || s.kz)}</td>${spalten.map((z, j) => zelle(z[i], jahre[j])).join('')}</tr>`).join('') +
    summe('Aufnahme gesamt', spalten.map(z => nf0.format(z.reduce((t, x) => t + (x.aufnahme || 0), 0)))) +
    summe('Erforderliche Kapazität', bedarf.map((b, i) => nf1.format(b) + (offen[i] ? ' <span class="sev-W" title="Bei mindestens einem Studiengang fehlen Studienordnung oder CNW">unvollständig</span>' : ''))) +
    summe('Lehrangebot', angebot.map(a => a == null ? null : nf1.format(a))) +
    summe('Auslastung', angebot.map((a, i) => a ? nf1.format(pctR(bedarf[i], a)) + ' %' : null)) + '</table>';
}
