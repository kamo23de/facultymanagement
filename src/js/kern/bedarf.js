// Tabelle „Lehrbedarf“: Blätter Studiengänge, Studienordnungen und Aufnahme an den Überschriften erkennen.
// Sie stehen in einer eigenen Datei ohne Personendaten, dürfen aber auch in der Personaldatei liegen.
// Die Werte deutet personal/bedarf.js.
import {norm, text} from './util.js';
import {istAlt} from './vertrag.js';

/** Spalten: [Feld, Überschrift, Muster auf der vereinheitlichten Überschrift (norm)]. eins: mindestens eines dieser Felder ist nötig;
 *  nicht: Überschriften, die das Blatt ausschließen (das Blatt „Studierende“ nennt ebenfalls Studiengang, Cluster und Studienplätze) */
export const BEDARF_BLAETTER = {
  au: {name: 'Aufnahme', pflicht: ['sem', 'sg'], eins: ['pl', 'anf'], felder: [['sem', 'Semester', /^(aufnahme)?semester$/], ['sg', 'Studiengang', /^studiengang(kuerzel)?$/], ['so', 'Studienordnung', /^(studien|pruefungs)?ordnung$/],
    ['pl', 'Studienplätze', /^(studienplaetze|zulassungszahl|aufnahmezahl)$/], ['anf', 'Anfänger', /^(studien)?anfaenger/], ['n', 'Eingeschriebene', /^(eingeschriebene?|studierende)$/], ['bem', 'Bemerkung', /^bemerkung/]]},
  so: {name: 'Studienordnungen', pflicht: ['kz', 'sg'], eins: ['cnw', 'ab'], felder: [['kz', 'Studienordnung', /^(studien|pruefungs)?ordnung$/], ['sg', 'Studiengang', /^studiengang(kuerzel)?$/], ['name', 'Bezeichnung', /^bezeichnung$/],
    ['ab', 'Aufnahme ab', /^(aufnahme|gueltig)ab$/], ['bis', 'Aufnahme bis', /^(aufnahme|gueltig)bis$/], ['rsz', 'Regelstudienzeit', /^regelstudienzeit/], ['cnw', 'CNW', /^(cnw|curriculare?r?normwert)$/]]},
  sg: {name: 'Studiengänge', pflicht: ['kz', 'name'], eins: ['cluster', 'art'], nicht: /^(studierende|studienplaetze|cnw|semester|personalnummer)$/, felder: [['kz', 'Kürzel', /^(kuerzel|abkuerzung)$/], ['name', 'Studiengang', /^(studiengang|name|bezeichnung)$/],
    ['art', 'Abschluss', /^(abschluss(art)?|art)$/], ['cluster', 'Cluster', /^cluster$/]]}
};

/** Kopfzeile eines der Blätter in den ersten zehn Zeilen suchen: {art, kopfzeile, map} oder null */
export function erkenneBedarf(rows) {
  for (let z = 0; z < Math.min(rows.length, 10); z++) {
    const kopf = (rows[z] || []).map(h => istAlt(h) ? '' : norm(h));
    for (const [art, def] of Object.entries(BEDARF_BLAETTER)) {
      if (def.nicht && kopf.some(k => def.nicht.test(k))) continue;
      const map = {};
      for (const [feld, , re] of def.felder) { const i = kopf.findIndex(k => k && re.test(k)); if (i >= 0) map[feld] = i; }
      // „Name“ allein macht noch keine Liste der Studiengänge (so heißen auch Spalten der Blätter Cluster, Labore und Laborbereiche)
      if (def.pflicht.every(f => f in map) && def.eins.some(f => f in map) && (art !== 'sg' || kopf.includes('studiengang'))) return {art, kopfzeile: z, map};
    }
  }
  return null;
}
/** Datenzeilen mit Excel-Zeilennummer; leere Zeilen entfallen */
export function bedarfZeilen(rows, {kopfzeile, map}) {
  const out = [];
  for (let i = kopfzeile + 1; i < rows.length; i++) {
    const o = {};
    for (const [feld, sp] of Object.entries(map)) o[feld] = rows[i]?.[sp] ?? null;
    if (Object.values(o).some(v => text(v))) out.push({row: i + 1, ...o});
  }
  return out;
}
