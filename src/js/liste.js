// Tabellen mit sortierbaren Spalten. Klick auf die Überschrift: aufsteigend, absteigend, ursprüngliche Reihenfolge.
import {esc} from './util.js';
import {S} from './state.js';

const kollator = new Intl.Collator('de', {numeric: true});
const leer = v => v == null || v === '' || Number.isNaN(v);
/** Werte vergleichen: Zahlen als Zahlen, sonst als Text; Listen (z. B. Gebäude, Etage, Raum) Stelle für Stelle */
function vergleiche(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = vergleiche(a[i] ?? '', b[i] ?? ''); if (d) return d; }
    return 0;
  }
  return typeof a === 'number' && typeof b === 'number' ? a - b : kollator.compare(String(a), String(b));
}
/** Zeilen nach der gewählten Spalte ordnen. Leere Werte stehen immer am Ende, bei Gleichstand bleibt die Ausgangsreihenfolge. */
export function sortiere(id, spalten, zeilenListe) {
  const s = S.sort[id], sp = s && spalten.find(x => x.id === s.sp);
  if (!sp) return zeilenListe;
  return zeilenListe.map(z => [sp.w(z), z]).sort(([a], [b]) => leer(a) - leer(b) || (leer(a) ? 0 : s.ab ? vergleiche(b, a) : vergleiche(a, b))).map(x => x[1]);
}
export function sortKlick(ziel) {
  const [id, sp] = ziel.split(':'), s = S.sort[id];
  if (s?.sp !== sp) S.sort[id] = {sp, ab: false};
  else if (!s.ab) s.ab = true;
  else delete S.sort[id];
}
/** Attribute einer anklickbaren Überschrift */
export function sortAttr(id, sp) {
  const s = S.sort[id], r = s?.sp === sp ? (s.ab ? 'ab' : 'auf') : '';
  return `data-sort="${id}:${sp}" data-richtung="${r}" tabindex="0"`;
}
const ARIA = {auf: 'ascending', ab: 'descending'};

/** Tabelle als HTML. Spalte: {id, t: Überschrift, w: Sortierwert, z: Zellinhalt als HTML (sonst w), n: Zahl, nw: ohne Umbruch}; ohne w nicht sortierbar.
 *  opt: zeile = Attribute je Zeile, fuss = Fußzeile */
export function tabelleHtml(id, spalten, zeilenListe, {zeile = () => '', fuss = ''} = {}) {
  const kl = c => c.n ? ' class="n"' : c.nw ? ' class="nw"' : '';
  const kopf = c => {
    if (!c.w) return `<th${kl(c)}>${c.t}</th>`;
    const s = S.sort[id], aria = s?.sp === c.id ? ` aria-sort="${ARIA[s.ab ? 'ab' : 'auf']}"` : '';
    return `<th${kl(c)} ${sortAttr(id, c.id)}${aria} title="Nach ${esc(c.t)} sortieren">${c.t}</th>`;
  };
  return `<table><thead><tr>${spalten.map(kopf).join('')}</tr></thead><tbody>` +
    sortiere(id, spalten, zeilenListe).map(r => `<tr ${zeile(r)}>${spalten.map(c => `<td${kl(c)}>${c.z ? c.z(r) : esc(c.w(r))}</td>`).join('')}</tr>`).join('') +
    `</tbody>${fuss ? `<tfoot>${fuss}</tfoot>` : ''}</table>`;
}
