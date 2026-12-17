// Raummodell: führt alle Blätter über die Raumnummer zu einer Liste von Räumen zusammen
import {sumBy, text, zahl} from './util.js';
import {nutzungsart, parseRaum} from './raum.js';
import {ORG, orgAus} from './org.js';

const positiv = v => { const n = zahl(v); return n > 0 ? n : null; };
/** Personalblatt: „AA 0006, Büroraum“ → Bezeichnung hinter dem Komma */
export const bezAusRaum = v => { const s = text(v), i = s.indexOf(','); return i < 0 ? '' : s.slice(i + 1).trim(); };

export function baueRaeume(raw) {
  const raeume = new Map();
  const hole = v => {
    const p = parseRaum(v);
    if (!p) return null;
    if (!raeume.has(p.key)) raeume.set(p.key, {key: p.key, label: p.label, geb: p.geb, etage: p.etage, quellen: [], personen: [],
      bez: {}, din: '', flaecheFl: null, flaecheVl: null, plaetze: null, soll: null, belegt: null, org: orgAus(() => '')});
    return raeume.get(p.key);
  };
  const jede = (art, f) => {
    for (const z of raw.blaetter[art]?.zeilen || []) {
      const r = hole(z.raum);
      if (!r) continue;   // unlesbare Raumnummer: meldet die Datenprüfung
      const neu = !r.quellen.includes(art);
      if (neu) r.quellen.push(art);
      f(r, z, neu);
    }
  };
  // Bei doppelten Zeilen zählt die erste (die Datenprüfung meldet sie)
  jede('fl', (r, z, neu) => { if (neu) { r.bez.fl = text(z.bez); r.din = text(z.din); r.flaecheFl = positiv(z.flaeche); r.org = orgAus(e => text(z[e])); } });
  jede('vl', (r, z, neu) => { if (neu) { r.bez.vl = text(z.typ); r.flaecheVl = positiv(z.flaeche); r.plaetze = positiv(z.plaetze); } });
  jede('fp', (r, z, neu) => {
    if (!neu) return;
    r.bez.fp = text(z.bez); r.fpZeile = z.zeile; r.soll = zahl(z.soll) || 0;
    const b = zahl(z.belegt), f = zahl(z.frei);
    r.belegt = b != null && !isNaN(b) ? b : f != null && !isNaN(f) ? r.soll - f : 0;
  });
  jede('pe', (r, z) => {
    r.bez.pe = r.bez.pe || text(z.bez) || bezAusRaum(z.raum);
    const p = {nachname: text(z.nachname), vorname: text(z.vorname), oe: text(z.oe), id: 'z' + z.zeile, zeilen: [z.zeile]};
    if (!p.nachname) return;
    const alt = r.personen.find(x => x.nachname === p.nachname && x.vorname === p.vorname);
    if (alt) alt.zeilen.push(z.zeile); else r.personen.push(p);
  });
  for (const r of raeume.values()) {
    r.name = r.bez.fl || r.bez.vl || r.bez.fp || r.bez.pe || '';
    r.nutzung = nutzungsart(r.name, r.din);
    r.flaeche = r.flaecheFl ?? r.flaecheVl;   // die Flächenliste hat Vorrang vor dem Vorlesungsraumblatt
    const hat = r.soll != null;
    r.frei = hat ? Math.max(0, r.soll - r.belegt) : null;
    r.ueber = hat ? Math.max(0, r.belegt - r.soll) : null;
  }
  return [...raeume.values()].sort((a, b) => a.geb.localeCompare(b.geb) || a.etage - b.etage || a.key.localeCompare(b.key));
}

/** Sortierwert eines Raums: Gebäude, Etage, Nummer */
export const raumRang = r => r ? [r.geb, r.etage, r.key] : null;
/** Kennzahlen einer Raumliste (ganze Fakultät oder ein Gebäude). Freie und überzählige Plätze werden nicht verrechnet:
 *  Ein überbelegter Raum macht einen freien Platz in einem anderen Raum nicht ungeschehen. */
export function kennzahlen(liste) {
  const ap = liste.filter(r => r.soll != null);
  return {raeume: liste.length, flaeche: sumBy(liste, r => r.flaeche), ohneFlaeche: liste.filter(r => r.flaeche == null).length,
    apRaeume: ap.length, soll: sumBy(ap, r => r.soll), belegt: sumBy(ap, r => r.belegt), frei: sumBy(ap, r => r.frei), ueber: sumBy(ap, r => r.ueber)};
}
export function nachGebaeude(liste) {
  const m = new Map();
  for (const r of liste) { if (!m.has(r.geb)) m.set(r.geb, []); m.get(r.geb).push(r); }
  return [...m.entries()].map(([geb, l]) => ({geb, liste: l, ...kennzahlen(l)}));
}
/** Räume nach Organisationseinheit bis zur Ebene tiefe (Index in ORG). Gleichnamige Labore verschiedener Bereiche bleiben getrennt. */
export function nachOrg(liste, tiefe) {
  const m = new Map();
  for (const r of liste) {
    const pfad = ORG.slice(0, tiefe + 1).map(e => r.org[e.id]), k = JSON.stringify(pfad);
    if (!m.has(k)) m.set(k, {pfad, liste: []});
    m.get(k).liste.push(r);
  }
  const rang = (a, b) => { for (let i = 0; i <= tiefe; i++) { const d = !a.pfad[i] - !b.pfad[i] || a.pfad[i].localeCompare(b.pfad[i], 'de'); if (d) return d; } return 0; };
  return [...m.values()].map(g => ({...g, ...kennzahlen(g.liste)})).sort(rang);   // ohne Zuordnung am Ende
}
