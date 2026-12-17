// Hilfsfunktionen: DOM-Kurzformen, Zahlenformate, Textvergleich, CSV
export const $ = s => document.querySelector(s);
export const $$ = s => [...document.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export const nf0 = new Intl.NumberFormat('de-DE', {maximumFractionDigits: 0});
export const nf2 = new Intl.NumberFormat('de-DE', {minimumFractionDigits: 2, maximumFractionDigits: 2});
export const qm = x => x == null ? '–' : nf0.format(x) + ' m²';
export const sumBy = (list, f) => list.reduce((t, x) => t + (f(x) || 0), 0);
export const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
export const text = v => v == null ? '' : String(v).replace(/\s+/g, ' ').trim();
/** Überschriften vergleichbar machen: Kleinbuchstaben, Umlaute aufgelöst, nur Buchstaben und Ziffern. */
export const norm = v => text(v).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/²/g, '2').replace(/[^a-z0-9]/g, '');

/** Zahl lesen (auch „12,5“). Leer → null, nicht lesbar → NaN. */
export function zahl(v) {
  if (typeof v === 'number') return v;
  const s = text(v);
  if (!s) return null;
  return /^-?\d+([.,]\d+)?$/.test(s) ? parseFloat(s.replace(',', '.')) : NaN;
}

/** CSV mit Semikolon und BOM (öffnet in deutschem Excel direkt). Zellen, die als Formel gelesen würden, werden entschärft. */
export function toCsv(rows) {
  const cell = v => {
    if (typeof v === 'number') return String(v).replace('.', ',');
    let s = text(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return '﻿' + rows.map(r => r.map(cell).join(';')).join('\r\n');
}
export function download(name, content, type = 'text/csv;charset=utf-8') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], {type}));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// Datumswerte als Tage seit 1970 (ohne Uhrzeit und Zeitzone)
const TAG = 864e5;
export const tagNr = (j, m, t) => Math.round(Date.UTC(j, m - 1, t) / TAG);
export const ausTag = n => { const d = new Date(n * TAG); return {j: d.getUTCFullYear(), m: d.getUTCMonth() + 1, t: d.getUTCDate()}; };
const zwei = n => String(n).padStart(2, '0');
export const datumText = n => { if (n == null) return '–'; const d = ausTag(n); return `${zwei(d.t)}.${zwei(d.m)}.${d.j}`; };
export const isoText = n => { const d = ausTag(n); return `${d.j}-${zwei(d.m)}-${zwei(d.t)}`; };
export const heuteNr = () => { const d = new Date(); return tagNr(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
/** Datum lesen (Excel-Zahl, „28.02.2027“, „2027-02-28“). Leer, „unbefristet“ oder ab 2100 → null, nicht lesbar → NaN. */
export function datum(v) {
  if (typeof v === 'number') return v > 2 && v < 73051 ? Math.floor(v) - 25569 : v >= 73051 && v <= 2958465 ? null : NaN;
  const s = text(v);
  if (!s || /^(-|–|offen|unbefristet)$/i.test(s)) return null;
  const a = /^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})$/.exec(s), b = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (!a && !b) return NaN;
  const [j, m, t] = a ? [+a[3] < 100 ? 2000 + +a[3] : +a[3], +a[2], +a[1]] : [+b[1], +b[2], +b[3]];
  const n = tagNr(j, m, t), d = ausTag(n);
  return d.m !== m || d.t !== t ? NaN : j >= 2100 ? null : n;
}
// Semester wie in der Personalplanung: Sommer ab 1. März, Winter ab 1. September. Laufende Nummer: Jahr × 2, Winter + 1
export const semesterNr = n => { const {j, m} = ausTag(n); return m >= 9 ? j * 2 + 1 : m <= 2 ? (j - 1) * 2 + 1 : j * 2; };
export const semesterBeginn = i => tagNr(Math.floor(i / 2), i % 2 ? 9 : 3, 1);
export const semesterEnde = i => semesterBeginn(i + 1) - 1;
export const semesterName = i => { const j = Math.floor(i / 2); return i % 2 ? `WS ${j}/${zwei((j + 1) % 100)}` : `SS ${j}`; };
