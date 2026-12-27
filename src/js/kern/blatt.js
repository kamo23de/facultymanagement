// Tabellenblatt als Zeilen lesen. Ausgeblendete Spalten zählen nicht.
import {text} from './util.js';
import {istAlt} from './vertrag.js';

/** Einstellungen für XLSX.read: nur mit cellStyles liefert SheetJS, welche Spalten ausgeblendet sind */
export const LESEN = {type: 'array', cellStyles: true};

/** Fehlerwerte in der Schreibweise des deutschen Excel */
const FEHLER = {'#N/A': '#NV', '#REF!': '#BEZUG!', '#VALUE!': '#WERT!', '#NUM!': '#ZAHL!'};

/** Zeilen eines Blatts; ausgeblendete Spalten bleiben als leere Spalten stehen, damit die Spaltennummern stimmen.
 *  Ausnahme: Spalten mit dem Zusatz „_alt“ dienen nur der Prüfung und werden auch ausgeblendet gelesen.
 *  ausgeblendet = Überschriften der übergangenen Spalten.
 *  fehlerwerte = Formeln ohne brauchbares Ergebnis: [{zelle: 'M7', wert: '#NV'}]; die Zellen zählen als leer. */
export function blattZeilen(ws, optionen) {
  // Mit cellStyles tragen die Zellen ihr Zahlenformat. SheetJS gäbe dann bei einem Datumsformat Zahlen als Date aus und machte auch aus Texten
  // („Cluster A“ in einer als Datum formatierten Zelle) ein ungültiges Datum. Ohne Format bleiben Excel-Tageszahlen und Texte, wie sie sind
  for (const k in ws) if (['n', 's', 'b'].includes(ws[k]?.t)) delete ws[k].z;
  const rows = XLSX.utils.sheet_to_json(ws, {header: 1, defval: null, ...optionen}), ausgeblendet = [], weg = new Set();
  if (!ws['!ref']) return {rows, ausgeblendet, fehlerwerte: []};
  const erste = XLSX.utils.decode_range(ws['!ref']).s.c;
  (ws['!cols'] || []).forEach((sp, nr) => {
    const i = nr - erste;
    if (!sp?.hidden || i < 0) return;
    const kopf = rows.slice(0, 15).map(r => r?.[i]).filter(v => text(v));
    if (kopf.some(istAlt)) return;
    weg.add(nr);
    if (kopf.length) ausgeblendet.push(text(kopf[0]));
    for (const r of rows) if (r && i < r.length) r[i] = null;
  });
  const fehlerwerte = Object.keys(ws).filter(k => ws[k]?.t === 'e' && !weg.has(XLSX.utils.decode_cell(k).c)).map(k => ({zelle: k, wert: FEHLER[ws[k].w] || ws[k].w || 'kein Ergebnis'}));
  return {rows, ausgeblendet, fehlerwerte};
}
