// Tabellenblatt als Zeilen lesen. Ausgeblendete Spalten zählen nicht.
import {text} from './util.js';
import {istAlt} from './vertrag.js';

/** Einstellungen für XLSX.read: nur mit cellStyles liefert SheetJS, welche Spalten ausgeblendet sind */
export const LESEN = {type: 'array', cellStyles: true};

/** Zeilen eines Blatts; ausgeblendete Spalten bleiben als leere Spalten stehen, damit die Spaltennummern stimmen.
 *  Ausnahme: Spalten mit dem Zusatz „_alt“ dienen nur der Prüfung und werden auch ausgeblendet gelesen.
 *  ausgeblendet = Überschriften der übergangenen Spalten. */
export function blattZeilen(ws, optionen) {
  // Mit cellStyles tragen Zahlen ihr Zahlenformat, und SheetJS gäbe Datumszahlen als Date aus. Ohne Format bleiben es Excel-Tageszahlen
  for (const k in ws) if (ws[k]?.t === 'n') delete ws[k].z;
  const rows = XLSX.utils.sheet_to_json(ws, {header: 1, defval: null, ...optionen}), ausgeblendet = [];
  if (!ws['!ref']) return {rows, ausgeblendet};
  const erste = XLSX.utils.decode_range(ws['!ref']).s.c;
  (ws['!cols'] || []).forEach((sp, nr) => {
    const i = nr - erste;
    if (!sp?.hidden || i < 0) return;
    const kopf = rows.slice(0, 15).map(r => r?.[i]).filter(v => text(v));
    if (kopf.some(istAlt)) return;
    if (kopf.length) ausgeblendet.push(text(kopf[0]));
    for (const r of rows) if (r && i < r.length) r[i] = null;
  });
  return {rows, ausgeblendet};
}
