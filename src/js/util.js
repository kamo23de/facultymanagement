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
