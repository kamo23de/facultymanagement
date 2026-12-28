// Personalliste: Verträge je Person, Abgleich mit den Personen der Raumtabelle, daraus Nutzung der Räume durch Einheiten
import {esc, text} from './util.js';
import {inContract, isResting, nieAktiv, stelleEntfaellt, vereinheitliche, vertragAus} from './vertrag.js';
import {setzeEinheiten} from './labor.js';
import {zeigt} from './ebenen.js';
import {ebenenWort} from './typ.js';

/** Einheiten der Personalliste von oben nach unten (elab = Labor, siehe labor.js) */
export const PEBENEN = [{id: 'cluster', name: 'Cluster', mehrzahl: 'Cluster'}, {id: 'laborbereich', name: 'Laborbereich', mehrzahl: 'Laborbereiche'}, {id: 'elab', name: 'Labor', mehrzahl: 'Labore'},
  {id: 'oe', name: 'SAP-OE', mehrzahl: 'SAP-OE'}, {id: 'professur', name: 'Professur', mehrzahl: 'Professuren'}];
/** Ohne die auf der Startseite abgewählten Ebenen */
export const gezeigteEbenen = () => PEBENEN.filter(e => zeigt(e.id)).map(e => ['laborbereich', 'elab'].includes(e.id) ? {...e, ...ebenenWort(e.id)} : e);   // Bezeichnung nach dem Typ
/** Bezeichnung einer Ebene für bestimmte Einheiten, z. B. „Team“, wenn nur Teams darunter sind */
export const wortFuer = (e, namen) => ['laborbereich', 'elab'].includes(e.id) ? ebenenWort(e.id, namen).name : e.name;
/** Ebenen, zu denen die Personalliste Angaben hat: Labor und Professur sind optionale Spalten und entfallen ohne Einträge */
export const pebenen = personal => gezeigteEbenen().filter(e => !['elab', 'professur'].includes(e.id) || (personal || []).some(p => p[e.id]));

/** Übergeordnete Einheiten klein unter dem Namen einer Einheit: je Ebene eine Menge von Namen, von oben nach unten */
export const pfadNote = mengen => {
  const t = mengen.map(m => [...m].sort((a, b) => a.localeCompare(b, 'de'))).filter(l => l.length).map(l => l.slice(0, 3).join(', ') + (l.length > 3 ? ' …' : '')).join(' › ');
  return t ? `<br><span class="note">${esc(t)}</span>` : '';
};

const TITEL_WORT = new Set(['dr', 'prof', 'med', 'rer', 'nat', 'ing', 'dipl', 'phil', 'habil', 'pd', 'apl', 'hc', 'mult', 'jur', 'oec', 'pol']);
/** Namensteile ohne Titel; Schreibweisen von Umlauten („ü“, „ue“), Akzente, Groß- und Kleinschreibung zählen nicht */
export const namensTeile = v => text(v).toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/([aou])e/g, '$1').split(/[^a-z0-9]+/).filter(w => w && !TITEL_WORT.has(w));
const nameKey = p => namensTeile(p.nachname).join(' ') + '|' + namensTeile(p.vorname).join(' ');
export const vollName = p => [p.nachname, p.vorname].filter(Boolean).join(', ');

/** Alle Verträge der Liste, auch vollständig doppelte Zeilen (excluded: zählen nirgends mit); Laborbereich und Labor mit vollem Namen */
export const leseVertraege = blatt => blatt ? setzeEinheiten(vereinheitliche(blatt.zeilen.map(vertragAus)), blatt.einheiten) : [];

/** Personen der Personalliste aus den Verträgen (vertrag.js). Mehrere Verträge derselben Person (Nummer und Name gleich) werden zusammengefasst.
 *  bis, grund, entfaellt stammen aus dem Vertrag mit dem spätesten Ende, die Einheiten aus dem laufenden oder nächsten Vertrag.
 *  aktiv = beschäftigt, auch wenn der Vertrag ruht: Der Arbeitsplatz bleibt belegt. */
export function lesePersonal(raw, heute) {
  const m = new Map();
  for (const r of leseVertraege(raw.blaetter.pl)) {
    if (!r.name || r.excluded) continue;
    const p = {pnr: r.pnr, nachname: r.name, vorname: r.vorname}, k = r.pk + '|' + nameKey(p);
    if (!m.has(k)) m.set(k, {...p, id: 'p' + r.row, vertraege: [], raeume: []});
    m.get(k).vertraege.push(r);
  }
  for (const p of m.values()) Object.assign(p, vertragsStand(p.vertraege, heute));
  return [...m.values()];
}
/** Ende, Einheiten und Beschäftigung einer Person aus ihren Verträgen */
export function vertragsStand(vertraege, heute) {
  const gueltig = vertraege.filter(x => !nieAktiv(x)), v = gueltig.length ? gueltig : vertraege;   // Verträge mit Beginn nach dem Ende zählen nur, wenn es keinen anderen gibt
  const laufend = v.filter(x => inContract(x, heute)), letzter = v.find(x => x.ende == null) || v.reduce((a, b) => b.ende > a.ende ? b : a);
  const jetzt = laufend[0] || v.filter(x => x.beginn > heute).sort((a, b) => a.beginn - b.beginn)[0] || letzter;
  return {bis: letzter.ende, grund: letzter.endType || '', entfaellt: stelleEntfaellt(letzter), beginn: v.some(x => x.beginn == null) ? null : Math.min(...v.map(x => x.beginn)),
    aktiv: laufend.length > 0, kreis: jetzt.kreis, cluster: jetzt.cluster, laborbereich: jetzt.labor, elab: jetzt.elab, oe: jetzt.oe, professur: jetzt.prof,
    ruhtBis: laufend.length && laufend.every(x => isResting(x, heute)) ? Math.max(...laufend.map(x => x.ruht)) : null};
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

/** Einheiten eines Raums auf einer Ebene: Sie folgen allein aus den Personen, die dort laut Personalliste zugeordnet sind.
 *  Nutzen mehrere Einheiten den Raum, sind es mehrere. Ohne solche Person bleibt der Raum ohne Einheit. */
export const raumEinheiten = (r, ebene) => [...new Set(r.personen.map(p => p.pl?.[ebene]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de'));
export const einheitenText = r => gezeigteEbenen().flatMap(e => raumEinheiten(r, e.id)).join(' ');

/** Fläche je Arbeitsplatz aufteilen: Jede Person nutzt einen Platz, unbesetzte Plätze bleiben frei.
 *  Ergebnis je Platz: {r, p, pl, art: 'person' | 'ohneDaten' | 'ungenannt' | 'frei', flaeche, genutzt: genutzte Plätze des Raums}. Räume ohne Arbeitsplatz und ohne Person entfallen. */
export function platzNutzung(raeume) {
  return raeume.flatMap(r => {
    const n = r.personen.length, belegt = Math.max(n, r.belegt || 0), plaetze = Math.max(belegt, r.soll || 0), flaeche = r.flaeche == null ? 0 : r.flaeche / plaetze;
    return Array.from({length: plaetze}, (_, i) => {
      const p = r.personen[i] || null;
      return {r, p, pl: p?.pl || null, art: p ? p.pl ? 'person' : 'ohneDaten' : i < belegt ? 'ungenannt' : 'frei', flaeche, genutzt: belegt};
    });
  });
}
