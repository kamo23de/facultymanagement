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
import {PS} from './personal/state.js';
import {renderCapacity} from './personal/ansichten/capacity.js';
import {renderPCheck} from './personal/ansichten/check.js';
import {renderDetail} from './personal/ansichten/detail.js';
import {renderFreistellungen} from './personal/ansichten/freistellungen.js';
import {renderLvvo} from './personal/ansichten/lvvo.js';
import {renderOverview} from './personal/ansichten/overview.js';
import {renderRatio} from './personal/ansichten/ratio.js';
import {renderSemester} from './personal/ansichten/semester.js';
import {renderKonto} from './personal/ansichten/zeitkonto.js';
import {runChecks} from './personal/checks.js';
import {renderStellen} from './personal/plan/view.js';
import {zeichneBereiche} from './main.js';
import {renderStart} from './startseite.js';

/** Reiter, die auf der Personaldatei beruhen (Personal, Lehrkapazität, Freistellung & LVVO, Datenprüfung): erst prüfen (verknüpft auch Vertretungen), dann zeichnen */
const PERSONAL = {pcheck: renderPCheck, overview: renderOverview, semester: renderSemester, forecast: renderStellen, ratio: renderRatio, detail: renderDetail, cap: renderCapacity, fs: renderFreistellungen, lvvo: renderLvvo, konto: renderKonto};

export function renderAll() {
  if (!S.raw) return;
  if (PERSONAL[S.tab]) {
    if (!PS.raw) return;
    runChecks(); zeichneBereiche();
    PERSONAL[S.tab]();
    return;
  }
  ({home: renderStart, check: renderCheck, campus: renderCampus, geb: renderGebaeude, org: renderOrg, bil: renderBilanz, frei: renderFrei, fc: renderForecast, plan: renderPlan})[S.tab]?.();
}
