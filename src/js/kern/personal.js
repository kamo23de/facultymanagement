// Personalliste: Verträge je Person, Abgleich mit den Personen der Raumtabelle, daraus Nutzung der Räume durch Einheiten
import {datum, norm, text, zahl} from './util.js';

/** Einheiten der Personalliste von oben nach unten */
export const PEBENEN = [{id: 'cluster', name: 'Cluster', mehrzahl: 'Cluster'}, {id: 'laborbereich', name: 'Laborbereich', mehrzahl: 'Laborbereiche'}, {id: 'oe', name: 'Organisationseinheit', mehrzahl: 'Organisationseinheiten'}];

const TITEL_WORT = new Set(['dr', 'prof', 'med', 'rer', 'nat', 'ing', 'dipl', 'phil', 'habil', 'pd', 'apl', 'hc']);
/** Namensteile ohne Titel; Schreibweisen von Umlauten („ü“, „ue“), Akzente, Groß- und Kleinschreibung zählen nicht */
export const namensTeile = v => text(v).toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/([aou])e/g, '$1').split(/[^a-z0-9]+/).filter(w => w && !TITEL_WORT.has(w));
const nameKey = p => namensTeile(p.nachname).join(' ') + '|' + namensTeile(p.vorname).join(' ');
export const pnrKey = v => text(v).replace(/\s|\.0+$/g, '').replace(/^0+(?=\d)/, '');
export const vollName = p => [p.nachname, p.vorname].filter(Boolean).join(', ');
/** Laborbereiche vergleichbar machen: „Messen/Prüfen“ = „Messen und Prüfen“ */
export const einheitKey = v => norm(text(v).replace(/[/&+]/g, ' und '));

/** Vertrag aus einer Zeile. bis = maßgebliches Ende: das frühere aus Vertragsende und Ruhestand (wie in der Personalplanung) */
function vertragAus(z) {
  const d = f => { const n = datum(z[f]); return Number.isNaN(n) ? null : n; };
  const ende = d('ende'), ruhestand = d('ruhestand'), unbefristet = /^unbefr/i.test(text(z.vertragsart));
  const bis = ende == null ? ruhestand : ruhestand == null ? ende : Math.min(ende, ruhestand);
  return {zeile: z.zeile, beginn: d('beginn'), bis, grund: bis == null ? '' : bis === ruhestand || unbefristet ? 'Ruhestand' : 'Vertragsende', vertragsart: text(z.vertragsart), kreis: text(z.kreis),
    // Stellen mit kw-Vermerk und Vertretungen werden nicht nachbesetzt
    entfaellt: !!text(z.kw) || !!text(z.vertretung), kw: !!text(z.kw), ruht: d('ruht'), ruhtGanz: zahl(z.ruheanteil) == null || zahl(z.ruheanteil) >= (zahl(z.vz) || 1),
    cluster: text(z.cluster), laborbereich: text(z.laborbereich), oe: text(z.oe)};
}
/** Personen der Personalliste. Mehrere Verträge derselben Person (Nummer und Name gleich) werden zusammengefasst. */
export function lesePersonal(raw, heute) {
  const m = new Map();
  for (const z of raw.blaetter.pl?.zeilen || []) {
    const p = {pnr: text(z.pnr), nachname: text(z.nachname), vorname: text(z.vorname)};
    if (!p.nachname) continue;
    const k = pnrKey(p.pnr) + '|' + nameKey(p);
    if (!m.has(k)) m.set(k, {...p, id: 'p' + z.zeile, vertraege: [], raeume: []});
    m.get(k).vertraege.push(vertragAus(z));
  }
  for (const p of m.values()) {
    const v = p.vertraege, offen = v.find(x => x.bis == null), letzter = offen || v.reduce((a, b) => b.bis > a.bis ? b : a);
    const laeuft = x => (x.beginn == null || x.beginn <= heute) && (x.bis == null || x.bis >= heute);
    const jetzt = v.find(laeuft) || [...v].filter(x => x.beginn > heute).sort((a, b) => a.beginn - b.beginn)[0] || letzter;
    Object.assign(p, {bis: letzter.bis, grund: letzter.grund, entfaellt: letzter.entfaellt, beginn: v.some(x => x.beginn == null) ? null : Math.min(...v.map(x => x.beginn)),
      aktiv: v.some(laeuft), kreis: jetzt.kreis, cluster: jetzt.cluster, laborbereich: jetzt.laborbereich, oe: jetzt.oe,
      ruhtBis: v.filter(laeuft).length && v.filter(laeuft).every(x => x.ruht >= heute && x.ruht != null && x.ruhtGanz) ? Math.max(...v.filter(laeuft).map(x => x.ruht)) : null});
  }
  return [...m.values()];
}

const enthaelt = (a, b) => a.length > 0 && b.length > 0 && (a.every(w => b.includes(w)) || b.every(w => a.includes(w)));
/** Vornamen passen, wenn einer im anderen enthalten ist oder ein Teil mit dem anderen beginnt („Hans“ / „Hans-Peter“, „M.“ / „Maria“) */
const vornamePasst = (a, b) => enthaelt(a, b) || (a.length > 0 && b.length > 0 && (a[0].startsWith(b[0]) || b[0].startsWith(a[0])));

/** Personen der Raumtabelle mit der Personalliste verbinden (p.pl). Nur eindeutige Treffer zählen.
 *  Ergebnis: {genau, aehnlich, mehrdeutig, fehlt} mit je [{p, r, pl?, namen?}], eine Zeile je Person */
export function verknuepfe(raeume, personal) {
  const genauMap = new Map(), out = {genau: [], aehnlich: [], mehrdeutig: [], fehlt: []}, je = new Map();
  personal.forEach(x => { x.raeume = []; const k = nameKey(x); (genauMap.get(k) || genauMap.set(k, []).get(k)).push(x); });
  for (const r of raeume) for (const p of r.personen) { const k = nameKey(p); (je.get(k) || je.set(k, []).get(k)).push({p, r}); }
  const belegt = new Set();
  const setze = (l, art, pl) => { belegt.add(pl); l.forEach(({p, r}) => { p.pl = pl; pl.raeume.push(r.key); }); out[art].push({...l[0], pl}); };
  const rest = [];
  for (const [k, l] of je) {
    const t = genauMap.get(k);
    if (!t) rest.push(l); else if (t.length === 1) setze(l, 'genau', t[0]); else out.mehrdeutig.push({...l[0], namen: t});
  }
  const teile = new Map(personal.map(x => [x, [namensTeile(x.nachname), namensTeile(x.vorname)]]));
  for (const l of rest) {
    const n = namensTeile(l[0].p.nachname), v = namensTeile(l[0].p.vorname);
    const t = personal.filter(x => !belegt.has(x) && enthaelt(n, teile.get(x)[0]) && vornamePasst(v, teile.get(x)[1]));
    if (t.length === 1) setze(l, 'aehnlich', t[0]); else out[t.length ? 'mehrdeutig' : 'fehlt'].push({...l[0], namen: t});
  }
  return out;
}

/** Fläche je Arbeitsplatz aufteilen: Jede Person nutzt einen Platz, unbesetzte Plätze bleiben frei.
 *  Ergebnis je Platz: {r, p, pl, art: 'person' | 'ohneDaten' | 'ungenannt' | 'frei', flaeche}. Räume ohne Arbeitsplatz und ohne Person entfallen. */
export function platzNutzung(raeume) {
  return raeume.flatMap(r => {
    const n = r.personen.length, belegt = Math.max(n, r.belegt || 0), plaetze = Math.max(belegt, r.soll || 0), flaeche = r.flaeche == null ? 0 : r.flaeche / plaetze;
    return Array.from({length: plaetze}, (_, i) => {
      const p = r.personen[i] || null;
      return {r, p, pl: p?.pl || null, art: p ? p.pl ? 'person' : 'ohneDaten' : i < belegt ? 'ungenannt' : 'frei', flaeche};
    });
  });
}
