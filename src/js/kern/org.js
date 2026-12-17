// Organisationsstruktur: Ebenen von oben nach unten.
// Eine weitere Ebene (z. B. Professur) braucht nur einen Eintrag hier: Die Spalte der Flächenliste wird dann
// eingelesen, und Auswertung, Filter, Raumlisten, Raumfenster und Datenprüfung berücksichtigen sie.
export const ORG = [
  {id: 'laborbereich', name: 'Laborbereich', mehrzahl: 'Laborbereiche', spalte: /^laborbereich$/},
  {id: 'labor', name: 'Labor', mehrzahl: 'Labore', spalte: /^labor$/}
];
/** Auswahlwert für „ohne Zuordnung“ (leer bedeutet: alle) */
export const OHNE = '-ohne-';
/** Zuordnung eines Raums aus einer Quelle mit einem Feld je Ebene; nicht belegte Ebenen sind leer. */
export const orgAus = f => Object.fromEntries(ORG.map(e => [e.id, f(e.id) || '']));
export const passtOrg = (r, wahl) => ORG.every(e => !wahl[e.id] || r.org[e.id] === (wahl[e.id] === OHNE ? '' : wahl[e.id]));
/** Ebenen, die in den Räumen vorkommen – nur diese werden als Spalten gezeigt */
export const orgEbenen = raeume => ORG.filter(e => raeume.some(r => r.org[e.id]));
export const orgText = r => ORG.map(e => r.org[e.id]).join(' ');
