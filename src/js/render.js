// Neuzeichnen der aktiven Ansicht
import {S} from './state.js';
import {renderBilanz} from './views/bilanz.js';
import {renderCampus} from './views/campus.js';
import {renderCheck} from './views/check.js';
import {renderForecast} from './views/forecast.js';
import {renderFrei} from './views/frei.js';
import {renderGebaeude} from './views/gebaeude.js';
import {renderOrg} from './views/organisation.js';
import {renderPlan} from './views/plan.js';

export function renderAll() {
  if (!S.raw) return;
  ({check: renderCheck, campus: renderCampus, geb: renderGebaeude, org: renderOrg, bil: renderBilanz, frei: renderFrei, fc: renderForecast, plan: renderPlan})[S.tab]?.();
}
