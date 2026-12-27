// Organisationsebenen der Anwendung: Welche davon die Ansichten zeigen, wählt der Bereich „Organisationsebenen“ der Startseite.
// Die Wahl merkt sich der Browser. Gespeichert werden nur die abgewählten Ebenen, neue Ebenen sind also von selbst eingeschaltet.

/** Ebenen von oben nach unten mit den Feldnamen der Verträge. Der Cluster bleibt immer an: Studierende und Summen hängen an ihm. */
export const EBENEN = [{id: 'cluster', name: 'Cluster', fest: true}, {id: 'labor', name: 'Laborbereich'}, {id: 'elab', name: 'Labor'}, {id: 'oe', name: 'SAP-OE'}, {id: 'prof', name: 'Professur'}];
/** Feldnamen der Personen in den Raumauswertungen (kern/personal.js), soweit sie abweichen */
const ALIAS = {laborbereich: 'labor', professur: 'prof'};
const EBENEN_KEY = 'fakultaetsmanagement.ebenenAus';
let ebenenAus = new Set();

/** Ist die Ebene eingeschaltet? Andere Feldnamen gelten immer als eingeschaltet. */
export const zeigt = id => !ebenenAus.has(ALIAS[id] || id);
export const ausgeblendeteEbenen = () => EBENEN.filter(e => !zeigt(e.id));
const setzeAus = ids => { ebenenAus = new Set(EBENEN.filter(e => !e.fest && ids.includes(e.id)).map(e => e.id)); };
export function schalteEbene(id, an) {
  setzeAus(an ? [...ebenenAus].filter(x => x !== id) : [...ebenenAus, id]);
  try { localStorage.setItem(EBENEN_KEY, JSON.stringify([...ebenenAus])); } catch (e) { /* Speicher nicht verfügbar */ }
}
export function ladeEbenen() {
  try { const l = JSON.parse(localStorage.getItem(EBENEN_KEY)); setzeAus(Array.isArray(l) ? l : []); } catch (e) { setzeAus([]); }
}
