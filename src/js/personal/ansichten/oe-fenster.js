// Fenster „Personen einer Organisationseinheit oder eines Laborbereichs“ (zuerst aus der Tabelle „WiMi-Ausstattung“ der Ansicht Betreuung & WiMi)
import {$, $$, esc} from '../../kern/util.js';
import {isActive} from '../../kern/vertrag.js';
import {fmtD} from '../util.js';
import {CATS, PS} from '../state.js';
import {clusterOf, kreisColor, kreisOf} from '../parse.js';
import {fmtV, unit, used, valAt} from '../model.js';
import {labOf, oeOf} from './detail.js';
import {showPerson} from './person.js';

/** Zuletzt gezeigte Einheit (für „In Detailliste zeigen“): type 'oe' oder 'labor', Cluster c, Name */
export const OEF = {type: 'oe', c: null, oe: null};
const fensterSchluessel = type => type === 'labor' ? labOf : oeOf;   // erst beim Aufruf: detail.js importiert dieses Modul
const oeName = r => [r.name, r.vorname].filter(Boolean).join(', ');
/** Personen mit aktivem Vertrag am Stichtag D in der Einheit name (Organisationseinheit oder Laborbereich) des Clusters c.
 *  Sortiert nach Gruppe (Professor/in, LfbA, WiMi, Sonstige), dann Name. */
export function einheitPersonen(type, c, name, D) {
  const rang = r => { const i = CATS.indexOf(PS.catMap[kreisOf(r)]); return i < 0 ? CATS.length : i; }, von = fensterSchluessel(type);
  return used().filter(r => isActive(r, D) && clusterOf(r) === c && von(r) === name)
    .sort((a, b) => rang(a) - rang(b) || oeName(a).localeCompare(oeName(b), 'de'));
}
export const oePersonen = (c, oe, D) => einheitPersonen('oe', c, oe, D);
export const labPersonen = (c, lab, D) => einheitPersonen('labor', c, lab, D);
/** Kompakte Personenliste als Overlay; ein Klick auf eine Zeile öffnet das Personenfenster.
 *  Bei einer Organisationseinheit steht der Laborbereich in der Tabelle, bei einem Laborbereich die Organisationseinheit. */
function showEinheit(type, c, name, D) {
  Object.assign(OEF, {type, c, oe: name});
  const rs = einheitPersonen(type, c, name, D), mitProf = rs.some(r => r.prof), vz = PS.measure === 'vzae';
  const [sp, wert] = type === 'oe' ? ['Laborbereich', r => r.labor] : ['Organisationseinheit', r => r.oe], mitSp = rs.some(wert);
  const je = {}; rs.forEach(r => { const g = PS.catMap[kreisOf(r)] || 'Sonstige'; je[g] = (je[g] || 0) + valAt(r, D); });
  $('#oeTitle').innerHTML = `${esc(name)} <span class="note">· ${type === 'labor' ? 'Laborbereich · ' : ''}${esc(c)}</span>`;
  $('#oeSub').textContent = `${rs.length} ${rs.length === 1 ? 'Person' : 'Personen'} mit aktivem Vertrag am ${fmtD(D)}` +
    (rs.length ? ' · ' + CATS.filter(g => je[g]).map(g => `${g}: ${fmtV(je[g])}`).join(' · ') + (vz ? ' ' + unit() : '') : '');
  $('#oeBody').innerHTML = rs.length ? `<table class="kompakt"><tr><th>Name</th><th>Mitarbeiterkreis</th>${mitSp ? `<th>${sp}</th>` : ''}${mitProf ? '<th>Professur</th>' : ''}<th class="n">${vz ? 'VZÄ' : 'Kopf'}</th><th>bis</th></tr>` +
    rs.map(r => `<tr class="click" data-oerow="${r.row}" tabindex="0"><td>${esc(oeName(r) || '(ohne Namen)')}${r.plan ? ' <span class="pill plan-pill">Planung</span>' : ''}</td>` +
      `<td><span class="sw" style="background:${kreisColor(kreisOf(r))}"></span>${esc(kreisOf(r))}</td>${mitSp ? `<td>${esc(wert(r) || '')}</td>` : ''}${mitProf ? `<td>${esc(r.prof || '')}</td>` : ''}` +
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
export function closeOE() {
  $('#oeOverlay').classList.add('hidden'); document.body.style.overflow = ''; $('#oeBody').innerHTML = '';
}
