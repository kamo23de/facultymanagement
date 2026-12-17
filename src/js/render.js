// Neuzeichnen der aktiven Ansicht
import {S} from './state.js';
import {renderCampus} from './views/campus.js';
import {renderCheck} from './views/check.js';
import {renderFrei} from './views/frei.js';
import {renderGebaeude} from './views/gebaeude.js';
import {renderOrg} from './views/organisation.js';
import {renderPlan} from './views/plan.js';

export function renderAll() {
  if (!S.raw) return;
  ({check: renderCheck, campus: renderCampus, geb: renderGebaeude, org: renderOrg, frei: renderFrei, plan: renderPlan})[S.tab]?.();
}
