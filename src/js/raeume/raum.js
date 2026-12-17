// Raumnummern und Nutzungsarten: einheitliche Schreibweise über alle Blätter
import {text} from '../kern/util.js';

/** Raumnummer zerlegen. Die Blätter schreiben sie unterschiedlich: „AA 0006“, „SB0315“, „AA-105“, „AA -120“, „SL0007b“,
 *  auch mit Zusatz („SI0036 - nicht buchen“). Ergebnis: einheitlicher Schlüssel, Gebäude, Etage – oder null. */
export function parseRaum(v) {
  const m = /^([A-Z][A-Z0-9])\s*(-?)\s*(\d{3,4})\s*([A-Z]?)(?![A-Z0-9])(.*)$/i.exec(text(v));
  if (!m) return null;
  const geb = m[1].toUpperCase(), zusatz = m[4].toUpperCase();
  // 4-stellig: die ersten beiden Ziffern sind die Etage. Mit Minus (3-stellig): Untergeschoss; „-008“ zählt als 1. UG.
  const etage = m[2] ? -(+m[3].slice(0, -2) || 1) : m[3].length === 4 ? +m[3].slice(0, 2) : +m[3][0];
  return {key: geb + m[2] + m[3] + zusatz, label: `${geb} ${m[2]}${m[3]}${zusatz}`, geb, etage, rest: m[5].replace(/^[\s,\-–]+/, '').trim()};
}
export const etageName = e => e < 0 ? `${-e}. UG` : e === 0 ? 'EG' : `${e}. OG`;

/** Nutzungsarten in fester Reihenfolge – die Farbe gehört zur Nutzungsart, nicht zum Rang. */
export const NUTZUNG = [
  {id: 'buero', name: 'Büro', color: '--s1'},
  {id: 'lehre', name: 'Hörsaal, Seminar- und Übungsraum', color: '--s2'},
  {id: 'labor', name: 'Labor', color: '--s3'},
  {id: 'pc', name: 'PC-Pool', color: '--s4'},
  {id: 'treff', name: 'Besprechung und Projekt', color: '--s5'},
  {id: 'werk', name: 'Werkstatt', color: '--s6'},
  {id: 'lernen', name: 'Studentischer Arbeitsplatz', color: '--s7'},
  {id: 'neben', name: 'Lager und Nebenräume', color: '--s0'},
  {id: 'offen', name: 'Nicht zugeordnet', color: '--s9'}
];
export const nutzungById = id => NUTZUNG.find(n => n.id === id);

// Reihenfolge zählt: Die erste passende Regel gewinnt.
const REGELN = [
  [/teeküche|küche|kopier|archiv|abstell|garderobe|postverteil|netzwerk|\bserver|kellerraum|wickel|sanit|\bwc\b|umkleide/i, 'neben'],
  [/pc-?\s?pool|(edv|sz|cae|ti)-?pool|it-labor|medienlabor pc/i, 'pc'],
  [/büro/i, 'buero'],
  [/werkstatt|tischlerei/i, 'werk'],
  [/labor|vorbereitung|prüfstand|versuch|experimental|geräteraum|steuerraum/i, 'labor'],
  [/stud\. arbeitsplatz|selbstlern|lernlandschaft|lernraum/i, 'lernen'],
  [/hörsaal|seminar|übungsr/i, 'lehre'],
  [/besprech|projektraum|shared space/i, 'treff'],
  [/lager/i, 'neben']
];
// Rückfall auf die Nutzungsfläche nach DIN 277-1, wenn die Bezeichnung nichts hergibt
const DIN = {'NUF 1': 'neben', 'NUF 2': 'buero', 'NUF 3': 'labor', 'NUF 4': 'neben', 'NUF 5': 'lehre', 'NUF 7': 'neben', SF: 'neben', TF: 'neben', VF: 'neben'};
export function nutzungsart(bezeichnung, din) {
  const r = REGELN.find(([re]) => re.test(bezeichnung || ''));
  return r ? r[1] : DIN[text(din).toUpperCase()] || 'offen';
}
