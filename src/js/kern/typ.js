// Bezeichnungen der Ebenen Laborbereich und Labor nach der Spalte „Typ“ der Blätter „Laborbereiche“ und „Labore“:
// Ein Eintrag heißt nach seinem Typ (z. B. Dekanat, Team). Die Ebene über den Laboren heißt immer „Bereich“,
// die Ebene der Labore nach ihrem einzigen Typ oder gemischt „Labor/Team“.
import {text} from './util.js';

/** Dativ der Mehrzahl: „aus mehreren Laborbereichen“, „aus mehreren Dekanaten“ */
const dativMehrzahl = m => /e$/.test(m) ? m + 'n' : m;
const maennlich = (name, mehrzahl) => ({name, mehrzahl, dativMehrzahl: dativMehrzahl(mehrzahl), genitiv: `des ${name}s`, keine: `Kein ${name}`, keinem: `keinem ${name}`});
const weiblich = (name, mehrzahl) => ({name, mehrzahl, dativMehrzahl: dativMehrzahl(mehrzahl), genitiv: `der ${name}`, keine: `Keine ${name}`, keinem: `keiner ${name}`});
/** Je Blatt die Typen, der erste gilt ohne Angabe; gemischt: Wort für Listen mit mehreren Typen; immer: das Wort gilt auch bei nur einem Typ */
const WORTE = {
  bereiche: {typen: [maennlich('Laborbereich', 'Laborbereiche'), weiblich('Werkstatt', 'Werkstätten'), maennlich('Dekanat', 'Dekanate')], gemischt: maennlich('Bereich', 'Bereiche'), immer: true},
  labore: {typen: [maennlich('Labor', 'Labore'), maennlich('Team', 'Teams')], gemischt: {...maennlich('Labor/Team', 'Labore/Teams'), genitiv: 'des Labors/Teams'}}
};
const BLATT = {labor: 'bereiche', laborbereich: 'bereiche', bereiche: 'bereiche', elab: 'labore', labore: 'labore'};

/** Wort zu einer Angabe der Spalte „Typ“, Einzahl oder Mehrzahl; null, wenn der Typ unbekannt oder leer ist */
export const typVon = (blatt, wert) => { const w = text(wert).toLowerCase(); return WORTE[blatt].typen.find(t => [t.name, t.mehrzahl].some(x => x.toLowerCase() === w)) || null; };
export const typNamen = blatt => WORTE[blatt].typen.map(t => t.name);

/** Typ je Eintrag der geladenen Personaldatei: Blatt → (Name → Wort) */
let EINHEIT_TYPEN = {};
export function setzeTypen(einheiten) {
  EINHEIT_TYPEN = Object.fromEntries(Object.keys(WORTE).map(b => {
    const m = new Map();
    for (const e of einheiten?.[b]?.liste || []) if (!m.has(e.label)) m.set(e.label, typVon(b, e.typ) || WORTE[b].typen[0]);
    return [b, m];
  }));
}
/** Vorkommende Typen, ohne namen für alle Einheiten der Datei */
function typenVon(ebene, namen = null) {
  const m = EINHEIT_TYPEN[BLATT[ebene]] || new Map();
  return [...new Set([...(namen || m.keys())].map(n => m.get(n)).filter(Boolean))];
}
/** Bezeichnung einer Ebene (labor/laborbereich, elab) für eine Liste von Einheiten, ohne namen für alle der Datei.
 *  Ergebnis: {name, mehrzahl, genitiv, keine, keinem, dativMehrzahl} */
export function ebenenWort(ebene, namen = null) {
  const {gemischt, immer, typen} = WORTE[BLATT[ebene]], da = (namen && typenVon(ebene, namen)) || [], t = da.length ? da : typenVon(ebene);
  return immer || t.length > 1 ? gemischt : t[0] || typen[0];
}
/** Bezeichnung einer einzelnen Einheit; unbekannte Einheiten heißen wie die Ebene ohne Typ */
export const typWort = (ebene, name) => EINHEIT_TYPEN[BLATT[ebene]]?.get(name) || WORTE[BLATT[ebene]].typen[0];
/** Nennt der Name seinen Typ schon selbst („Labor Optik“, „Dekanat“)? */
const nenntTyp = (wort, name) => name.toLowerCase().includes(wort.name.toLowerCase());
/** Einheit mit Typ für Überschriften und Summenzeilen: „Team Studienbüro“, aber nicht „Labor Labor Optik“ */
export const typTitel = (ebene, name) => { const w = typWort(ebene, name); return name.startsWith('(') || nenntTyp(w, name) ? name : `${w.name} ${name}`; };
/** Überschrift einer Gruppe: mit Typ nur, wenn die Datei auf dieser Ebene mehrere Typen kennt und die Einheit im Blatt steht */
export const gruppenName = (ebene, name) => typenVon(ebene).length > 1 && EINHEIT_TYPEN[BLATT[ebene]].has(name) ? typTitel(ebene, name) : name;
/** Funktion einer Person: „Leitung des Teams Studienbüro“, „Sprecher*in des Laborbereichs Nord“, „Leitung Labor Optik“ */
export const leitungsWort = (blatt, name) => blatt === 'bereiche' && typWort(blatt, name) === WORTE.bereiche.typen[0] ? 'Sprecher*in' : 'Leitung';
export const funktionText = (blatt, name) => { const w = typWort(blatt, name); return `${leitungsWort(blatt, name)} ${nenntTyp(w, name) ? name : `${w.genitiv} ${name}`}`; };
/** Name einer Organisationsebene (kern/ebenen.js), wie die Ansichten ihn zeigen */
export const ebenenName = e => BLATT[e.id] ? ebenenWort(e.id).name : e.name;
