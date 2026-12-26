// Fenster „Personen einer Organisationseinheit“ (aus der Tabelle „WiMi-Ausstattung“ der Ansicht Betreuung & WiMi)
import {$, $$, esc} from '../../kern/util.js';
import {isActive} from '../../kern/vertrag.js';
import {fmtD} from '../util.js';
import {CATS, PS} from '../state.js';
import {clusterOf, kreisColor, kreisOf} from '../parse.js';
import {fmtV, unit, used, valAt} from '../model.js';
import {oeOf} from './detail.js';
import {showPerson} from './person.js';

/** Zuletzt gezeigte Organisationseinheit (für „In Detailliste zeigen“) */
export const OEF = {c: null, oe: null};
const oeName = r => [r.name, r.vorname].filter(Boolean).join(', ');
/** Personen mit aktivem Vertrag am Stichtag D in Organisationseinheit oe des Clusters c – wie in der Tabelle gezählt.
 *  Sortiert nach Gruppe (Professor/in, LfbA, WiMi, Sonstige), dann Name. */
export function oePersonen(c, oe, D) {
  const rang = r => { const i = CATS.indexOf(PS.catMap[kreisOf(r)]); return i < 0 ? CATS.length : i; };
  return used().filter(r => isActive(r, D) && clusterOf(r) === c && oeOf(r) === oe)
    .sort((a, b) => rang(a) - rang(b) || oeName(a).localeCompare(oeName(b), 'de'));
}
/** Kompakte Personenliste als Overlay; ein Klick auf eine Zeile öffnet das Personenfenster. */
export function showOE(c, oe, D) {
  OEF.c = c; OEF.oe = oe;
  const rs = oePersonen(c, oe, D), mitProf = rs.some(r => r.prof), mitLab = rs.some(r => r.labor), vz = PS.measure === 'vzae';
  const je = {}; rs.forEach(r => { const g = PS.catMap[kreisOf(r)] || 'Sonstige'; je[g] = (je[g] || 0) + valAt(r, D); });
  $('#oeTitle').innerHTML = `${esc(oe)} <span class="note">· ${esc(c)}</span>`;
  $('#oeSub').textContent = `${rs.length} ${rs.length === 1 ? 'Person' : 'Personen'} mit aktivem Vertrag am ${fmtD(D)}` +
    (rs.length ? ' · ' + CATS.filter(g => je[g]).map(g => `${g}: ${fmtV(je[g])}`).join(' · ') + (vz ? ' ' + unit() : '') : '');
  $('#oeBody').innerHTML = rs.length ? `<table class="kompakt"><tr><th>Name</th><th>Mitarbeiterkreis</th>${mitLab ? '<th>Laborbereich</th>' : ''}${mitProf ? '<th>Professur</th>' : ''}<th class="n">${vz ? 'VZÄ' : 'Kopf'}</th><th>bis</th></tr>` +
    rs.map(r => `<tr class="click" data-oerow="${r.row}" tabindex="0"><td>${esc(oeName(r) || '(ohne Namen)')}${r.plan ? ' <span class="pill plan-pill">Planung</span>' : ''}</td>` +
      `<td><span class="sw" style="background:${kreisColor(kreisOf(r))}"></span>${esc(kreisOf(r))}</td>${mitLab ? `<td>${esc(r.labor || '')}</td>` : ''}${mitProf ? `<td>${esc(r.prof || '')}</td>` : ''}` +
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
export function closeOE() {
  $('#oeOverlay').classList.add('hidden'); document.body.style.overflow = ''; $('#oeBody').innerHTML = '';
}
