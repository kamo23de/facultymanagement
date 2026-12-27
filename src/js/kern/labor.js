// Laborbereiche und Labore: Blätter „Laborbereiche“ und „Labore“ der Personaldatei, Kürzel der Personalliste → voller Name.
//
// Namen im Code: „labor“ steht seit jeher für den Laborbereich, „elab“ (einzelnes Labor) für das Labor darunter.
import {norm, text} from './util.js';
import {angabe, istAlt, normH, pnrKey} from './vertrag.js';

/** Einheiten vergleichbar machen: „Messen/Prüfen“ = „Messen und Prüfen“ */
export const einheitKey = v => norm(text(v).replace(/[/&+]/g, ' und '));

const KUERZEL = /^(abkürzung|abkuerzung|kürzel|kuerzel|abk$|kurzname|kurzbezeichnung)/;
/** Spalten der beiden Blätter: [Feld, Überschrift, Muster auf der vereinheitlichten Überschrift] */
export const EINHEITEN_SPALTEN = {
  bereiche: [['kz', 'Abkürzung', KUERZEL], ['name', 'Name', /^(name|bezeichnung|laborbereich(name)?$)/], ['leitung', 'Sprecher', /^(sprecher|leitung|laborbereichss?precher)/], ['stellv', 'Stellvertretung', /^(stellv|vertretung)/]],
  labore: [['kz', 'Abkürzung', KUERZEL], ['name', 'Name', /^(name|bezeichnung|labor(name)?$)/], ['leitung', 'Leitung/Sprecher*In', /^(leitung|laborleit|sprecher)/], ['bereich', 'Laborbereich', /^laborbereich/]]
};
export const EINHEITEN_BLATT = {bereiche: 'Laborbereiche', labore: 'Labore'};

/** Art des Blatts nach seinem Namen, Einzahl oder Mehrzahl: 'bereiche', 'labore' oder null */
export const einheitenHinweis = blattname => /^laborbereiche?$/.test(normH(blattname)) ? 'bereiche' : /^labore?$/.test(normH(blattname)) ? 'labore' : null;

function spalten(row, art) {
  const map = {}, kopf = row.map(h => istAlt(h) ? '' : normH(h));
  for (const [feld, , re] of EINHEITEN_SPALTEN[art]) { const i = kopf.findIndex((h, j) => h && re.test(h) && !Object.values(map).includes(j)); if (i >= 0) map[feld] = i; }
  return map;
}
/** Blatt „Laborbereiche“ oder „Labore“ an Namen und Überschriften erkennen. Heißt das Blatt so, genügen zwei bekannte Spalten;
 *  sonst müssen Abkürzung, Name, Leitung und Laborbereich bzw. Stellvertretung dastehen. Zeilennummern wie in Excel (rows mit Leerzeilen).
 *  Einträge zählen auch dann, wenn einzelne Angaben fehlen; die Lücken meldet die Datenprüfung. */
export function leseEinheitenblatt(blattname, rows) {
  const hinweis = einheitenHinweis(blattname);
  for (let z = 0; z < Math.min(rows.length, 10); z++) for (const art of hinweis ? [hinweis] : ['labore', 'bereiche']) {
    const map = spalten(rows[z] || [], art);
    if (hinweis ? !('kz' in map || 'name' in map) || Object.keys(map).length < 2 : Object.keys(map).length < 4) continue;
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

/** Kürzel der Verträge durch die vollen Namen ersetzen; laborKz und elabKz behalten die Angabe der Tabelle.
 *  einheiten = {bereiche, labore} mit den gelesenen Blättern oder leer */
export function setzeEinheiten(vertraege, einheiten) {
  for (const r of vertraege) {
    r.laborKz = r.labor; r.elabKz = r.elab;
    r.labor = klarname(einheiten?.bereiche, r.labor);
    r.elab = klarname(einheiten?.labore, r.elab);
  }
  return vertraege;
}
/** Einträge der Blätter, in denen eine Person Sprecher*in oder Leitung ist: [{art, e}] */
export const funktionen = (einheiten, pk) => !pk ? [] : ['bereiche', 'labore'].flatMap(art => (einheiten?.[art]?.liste || []).filter(e => e.pk === pk).map(e => ({art, e})));
