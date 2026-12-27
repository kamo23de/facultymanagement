// Hilfsfunktionen des Bereichs Personal: Datum, Semester, gerundete Summen. Was beide Bereiche gleich rechnen, steht in kern/util.js.
import {nf2, r2} from '../kern/util.js';

export const DAY = 864e5;
export const pad = n => String(n).padStart(2, '0');
export const toDay = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / DAY);
export const fromDay = n => { const d = new Date(n * DAY); return {y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate()}; };
export const fmtD = n => { if (n == null) return '–'; const o = fromDay(n); return `${pad(o.d)}.${pad(o.m)}.${o.y}`; };
export const isoD = n => { const o = fromDay(n); return `${o.y}-${pad(o.m)}-${pad(o.d)}`; };
export const parseIso = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? toDay(+m[1], +m[2], +m[3]) : null; };
/* Alle Berechnungen werden auf zwei Nachkommastellen gerundet (r2) und mit zwei Nachkommastellen angezeigt */
export const nf1 = nf2;
export const sumR = (list, f) => r2(list.reduce((t, x) => t + (f(x) || 0), 0));
export const pctR = (a, b) => b ? r2(a / b * 100) : 0;
export const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

/* Semester: WS = 01.09.–28./29.02., SS = 01.03.–31.08.  Index: SS j → 2j, WS j/j+1 → 2j+1 */
export const semIdx = n => { const {y, m} = fromDay(n); return m >= 9 ? y * 2 + 1 : (m <= 2 ? (y - 1) * 2 + 1 : y * 2); };
export const semStart = i => { const y = Math.floor(i / 2); return i % 2 ? toDay(y, 9, 1) : toDay(y, 3, 1); };
export const semEnd = i => semStart(i + 1) - 1;
export const semLabel = i => { const y = Math.floor(i / 2); return i % 2 ? `WS ${y}/${pad((y + 1) % 100)}` : `SS ${y}`; };
/** Semesterangabe lesen: „WS 2026/27“, „Wintersemester 2026/2027“, „WiSe 26/27“, „SS 2027“, „SoSe 27“, „Sommersemester 2027“.
 *  Rückgabe: Semesterindex wie semIdx, oder null. */
export function parseSemester(v) {
  if (typeof v === 'number' && isFinite(v)) return null;
  const s = String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const year = t => { const y = +t; return t.length <= 2 ? 2000 + y : y; };
  let m = /^(ws|wise|wintersemester|w)\.? ?(\d{2}|\d{4})(?: ?[/-] ?(\d{2}|\d{4}))?$/.exec(s);
  if (m) {
    const y = year(m[2]);
    if (m[3] != null && (year(m[3]) % 100) !== ((y + 1) % 100)) return null;   // z. B. „WS 2026/28“
    return y * 2 + 1;
  }
  m = /^(ss|sose|sommersemester|s)\.? ?(\d{2}|\d{4})$/.exec(s);
  return m ? year(m[2]) * 2 : null;
}
/** Änderungsabstand zweier Wörter (Levenshtein), ohne Groß-/Kleinschreibung */
export function lev(a, b) {
  a = a.toLowerCase(); b = b.toLowerCase();
  const d = Array.from({length: a.length + 1}, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
