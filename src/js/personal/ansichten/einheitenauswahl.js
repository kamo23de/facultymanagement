// Auswahl nach Cluster, Bereich, Labor, SAP-OE und Professur für die Ansichten des Bereichs „Freistellung & LVVO“
import {$} from '../../kern/util.js';
import {typTitel} from '../../kern/typ.js';
import {clusterOf} from '../parse.js';
import {clusterTitel} from '../model.js';
import {elabOf, fillElabAuswahl, fillLabAuswahl, fillOEAuswahl, fillProfAuswahl, labKey, labTitel, oeOf, profOf} from './detail.js';
import {fillClusterSelect} from './semester.js';

/** Auswahlfelder füllen und lesen; p: Präfix der Felder (z. B. 'lv' für #lvCluster, #lvLab, #lvElab, #lvOE, #lvProf).
 *  Jede Auswahl richtet sich nach den davor und bietet nur Einheiten an, zu denen eine Person mit dabei(r) gehört.
 *  Rückgabe: gewählte Werte (oder null), inAuswahl(r) und titel als Zusatz zur Beschreibung (' · …'). */
export function einheitenAuswahl(p, dabei) {
  fillClusterSelect($(`#${p}Cluster`));
  const cf = $(`#${p}Cluster`).value || null, lf = fillLabAuswahl(p + 'Lab', cf, r => (!cf || clusterOf(r) === cf) && dabei(r));
  const ef = fillElabAuswahl(p + 'Elab', p + 'ElabCtl', r => (!cf || clusterOf(r) === cf) && (!lf || labKey(r) === lf) && dabei(r));
  const oef = fillOEAuswahl(p + 'OE', r => (!cf || clusterOf(r) === cf) && (!lf || labKey(r) === lf) && (!ef || elabOf(r) === ef) && dabei(r));
  const ohneProf = r => (!cf || clusterOf(r) === cf) && (!lf || labKey(r) === lf) && (!ef || elabOf(r) === ef) && (!oef || oeOf(r) === oef);
  const pf = fillProfAuswahl(p + 'Prof', p + 'ProfCtl', ohneProf);
  const titel = `${cf ? ' · ' + clusterTitel(cf) : pf || lf || ef || oef ? '' : ' · ganze Fakultät'}${lf ? ' · ' + labTitel(lf, !cf) : ''}${ef ? ' · ' + typTitel('elab', ef) : ''}${oef ? ' · ' + oef : ''}${pf ? ' · Professur ' + pf : ''}`;
  return {cf, lf, ef, oef, pf, titel, inAuswahl: r => ohneProf(r) && (!pf || profOf(r) === pf)};
}
