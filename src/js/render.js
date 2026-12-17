// Neuzeichnen der aktiven Ansicht
import {S} from './kern/state.js';
import {renderBilanz} from './raeume/ansichten/bilanz.js';
import {renderCampus} from './raeume/ansichten/campus.js';
import {renderCheck} from './raeume/ansichten/check.js';
import {renderForecast} from './raeume/ansichten/forecast.js';
import {renderFrei} from './raeume/ansichten/frei.js';
import {renderGebaeude} from './raeume/ansichten/gebaeude.js';
import {renderOrg} from './raeume/ansichten/organisation.js';
import {renderPlan} from './raeume/ansichten/plan.js';
import {renderPersonal} from './personal/ansichten/uebersicht.js';

export function renderAll() {
  if (!S.raw) return;
  ({check: renderCheck, campus: renderCampus, geb: renderGebaeude, org: renderOrg, bil: renderBilanz, frei: renderFrei, fc: renderForecast, plan: renderPlan, pers: renderPersonal})[S.tab]?.();
}
