// Reiter „Stellenplanung“: Prognose, Stellenplan (Zeitstrahl) und Zielwerte über einer gemeinsamen Planung
import {$, $$} from '../../kern/util.js';
import {PS} from '../state.js';
import {renderPrognose} from '../ansichten/forecast.js';
import {renderGoals} from './goals.js';
import {renderPlanBadge, SPLAN} from './scenario.js';
import {renderTimeline} from './timeline.js';

export let PL_SUB = 'fc';   // Unteransicht: fc = Prognose, tl = Stellenplan (Zeitstrahl), goal = Zielwerte (in Arbeit)
export function setPlSub(v) {
  PL_SUB = v;
  $$('#plSub button').forEach(x => x.classList.toggle('on', x.dataset.v === v));
}
export function renderStellen() {
  if (PL_SUB === 'goal' && !PS.showWip) setPlSub('fc');   // Zielwerte sind noch in Arbeit
  const n = SPLAN.items.length;
  $('#plName').value = SPLAN.name;
  $('#plCount').textContent = n ? `${n} Planmaßnahme${n === 1 ? '' : 'n'}` : 'noch keine Planmaßnahmen';
  $('#plInfo').innerHTML = !n
    ? 'Planmaßnahmen entstehen im <b>Stellenplan</b>: Klick auf einen Balken (Nachbesetzen, Vertragsende ändern) oder „+ Neue Stelle“. Sie gelten danach in allen Ansichten.'
    : PS.applyPlan
      ? 'Die Planung ist in <b>allen Ansichten</b> eingerechnet (Mitarbeiterkreise, Semesterverlauf, Prognose, Betreuung, Detailansicht, Kapazität, Lehrverpflichtung, Raum-Forecast und Raumbelegung). Der Schalter <b>PLAN</b> in der Kopfzeile zeigt wieder nur die Ist-Daten.'
      : 'Die Planung ist derzeit <b>nicht eingerechnet</b>: alle Ansichten zeigen nur die Ist-Daten. Einschalten mit dem Schalter <b>PLAN</b>.';
  renderPlanBadge();
  $('#plFc').classList.toggle('hidden', PL_SUB !== 'fc');
  $('#plTl').classList.toggle('hidden', PL_SUB !== 'tl');
  $('#plGoal').classList.toggle('hidden', PL_SUB !== 'goal');
  if (PL_SUB === 'fc') renderPrognose(); else if (PL_SUB === 'tl') renderTimeline(); else renderGoals();
}
