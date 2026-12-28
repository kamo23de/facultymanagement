// Cluster, Laborbereiche und Labore: Blätter „Cluster“, „Laborbereiche“ und „Labore“ der Personaldatei, Kürzel der Personalliste → voller Name.
//
// Namen im Code: „labor“ steht seit jeher für den Laborbereich, „elab“ (einzelnes Labor) für das Labor darunter.
import {norm, text} from './util.js';
import {angabe, istAlt, normH, pnrKey} from './vertrag.js';

/** Einheiten vergleichbar machen: „Messen/Prüfen“ = „Messen und Prüfen“ */
export const einheitKey = v => norm(text(v).replace(/[/&+]/g, ' und '));

const KUERZEL = /^(abkürzung|abkuerzung|kürzel|kuerzel|abk$|kurzname|kurzbezeichnung)/;
/** Spalten der Blätter („Typ“ ist optional, siehe typ.js): [Feld, Überschrift, Muster auf der vereinheitlichten Überschrift] */
export const EINHEITEN_SPALTEN = {
  bereiche: [['kz', 'Abkürzung', KUERZEL], ['name', 'Name', /^(name|bezeichnung|laborbereich(name)?$)/], ['leitung', 'Sprecher', /^(sprecher|leitung|laborbereichss?precher)/], ['stellv', 'Stellvertretung', /^(stellv|vertretung)/], ['typ', 'Typ', /^typ/]],
  labore: [['kz', 'Abkürzung', KUERZEL], ['name', 'Name', /^(name|bezeichnung|labor(name)?$)/], ['leitung', 'Leitung/Sprecher*In', /^(leitung|laborleit|sprecher)/], ['bereich', 'Laborbereich', /^laborbereich/], ['typ', 'Typ', /^typ/]],
  cluster: [['kz', 'Abkürzung', KUERZEL], ['name', 'Name', /^(name|bezeichnung|cluster(name)?$)/]]
};
export const EINHEITEN_BLATT = {bereiche: 'Laborbereiche', labore: 'Labore', cluster: 'Cluster'};

/** Art des Blatts nach seinem Namen, Einzahl oder Mehrzahl: 'bereiche', 'labore', 'cluster' oder null */
export const einheitenHinweis = blattname => /^laborbereiche?$/.test(normH(blattname)) ? 'bereiche' : /^labore?$/.test(normH(blattname)) ? 'labore' : /^clusters?$/.test(normH(blattname)) ? 'cluster' : null;

function spalten(row, art) {
  const map = {}, kopf = row.map(h => istAlt(h) ? '' : normH(h));
  for (const [feld, , re] of EINHEITEN_SPALTEN[art]) { const i = kopf.findIndex((h, j) => h && re.test(h) && !Object.values(map).includes(j)); if (i >= 0) map[feld] = i; }
  return map;
}
/** Blatt „Laborbereiche“, „Labore“ oder „Cluster“ an Namen und Überschriften erkennen. Heißt das Blatt so, genügen zwei bekannte Spalten;
 *  sonst müssen Abkürzung, Name, Leitung und Laborbereich bzw. Stellvertretung dastehen. Das Clusterblatt hat nur zwei Spalten,
 *  deshalb muss „Cluster“ im Blattnamen vorkommen, und eine Liste der Studiengänge darf es nicht sein. Zeilennummern wie in Excel (rows mit Leerzeilen).
 *  Einträge zählen auch dann, wenn einzelne Angaben fehlen; die Lücken meldet die Datenprüfung. */
export function leseEinheitenblatt(blattname, rows) {
  const hinweis = einheitenHinweis(blattname) || (/cluster/.test(normH(blattname)) ? 'cluster' : null);
  for (let z = 0; z < Math.min(rows.length, 10); z++) for (const art of hinweis ? [hinweis] : ['labore', 'bereiche']) {
    const map = spalten(rows[z] || [], art);
    if (hinweis ? !('kz' in map || 'name' in map) || Object.keys(map).length < 2 : Object.keys(map).filter(f => f !== 'typ').length < 4) continue;
    if (art === 'cluster' && rows[z].some(h => /studier|studieng/.test(normH(h)))) continue;
    const liste = [];
    for (let i = z + 1; i < rows.length; i++) {
      const e = {zeile: i + 1};
      for (const [feld] of EINHEITEN_SPALTEN[art]) e[feld] = feld in map ? angabe(rows[i]?.[map[feld]]).replace(feld === 'leitung' ? /\.0+$/ : /$^/, '') : '';
      if (EINHEITEN_SPALTEN[art].every(([f]) => !e[f])) continue;
      e.pk = pnrKey(e.leitung);
      e.label = e.name || e.kz || `Zeile ${e.zeile} ohne Namen`;   // Anzeige: voller Name
      liste.push(e);
    }
    return {art, blatt: blattname, kopfzeile: z, map, liste};
  }
  return null;
}

/** Eintrag zu einer Angabe der Personalliste: erst nach dem Kürzel, dann nach dem vollen Namen */
export function findeEinheit(blatt, wert) {
  if (!blatt || !text(wert)) return null;
  const k = einheitKey(wert);
  return blatt.liste.find(e => e.kz && einheitKey(e.kz) === k) || blatt.liste.find(e => e.name && einheitKey(e.name) === k) || null;
}
/** Voller Name zu einem Kürzel. Ohne das Blatt bleibt die Angabe, wie sie ist (ältere Dateien nennen den Namen selbst). */
const klarname = (blatt, wert) => !wert || !blatt ? wert : findeEinheit(blatt, wert)?.label ?? `${wert} (unbekannt)`;

/** Kürzel der Datensätze (Verträge, Studierende) durch die vollen Namen ersetzen; clusterKz, laborKz und elabKz behalten die Angabe der Tabelle.
 *  einheiten = {cluster, bereiche, labore} mit den gelesenen Blättern oder leer */
export function setzeEinheiten(vertraege, einheiten) {
  for (const r of vertraege) {
    r.clusterKz = r.cluster; r.laborKz = r.labor; r.elabKz = r.elab;
    r.cluster = klarname(einheiten?.cluster, r.cluster);
    r.labor = klarname(einheiten?.bereiche, r.labor);
    r.elab = klarname(einheiten?.labore, r.elab);
  }
  return vertraege;
}
/** Einträge der Blätter, in denen eine Person Sprecher*in oder Leitung ist: [{art, e}] */
export const funktionen = (einheiten, pk) => !pk ? [] : ['bereiche', 'labore'].flatMap(art => (einheiten?.[art]?.liste || []).filter(e => e.pk === pk).map(e => ({art, e})));
