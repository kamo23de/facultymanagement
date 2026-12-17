// Planung: Personen Räumen zuordnen. Die eingelesenen Daten bleiben unverändert, gemerkt werden nur die Abweichungen.
import {norm, text} from '../kern/util.js';
import {S} from '../kern/state.js';
import {BLAETTER, PLAN_TITEL} from '../kern/parse.js';

export const PLAN = {
  ziele: new Map(),   // Personen-Id → geplanter Raum (Schlüssel) oder null = ohne Raum
  neu: [],            // geplante neue Personen {id, nachname, vorname, oe}
  nr: 0
};
export function planLeeren() { PLAN.ziele.clear(); PLAN.neu = []; PLAN.nr = 0; }

/** Alle Zuordnungen mit Ist- (von) und Planraum (nach). Wer zwei Räume hat, erscheint zweimal. */
export function zuordnungen() {
  const ist = S.raeume.flatMap(r => r.personen.map(p => ({...p, von: r.key, nach: PLAN.ziele.has(p.id) ? PLAN.ziele.get(p.id) : r.key})));
  return [...PLAN.neu.map(p => ({...p, von: null, neu: true, nach: PLAN.ziele.get(p.id) ?? null})), ...ist];
}
export const aenderungen = () => zuordnungen().filter(z => z.neu || z.nach !== z.von).map(z => ({...z, art: z.neu ? 'Neu' : z.nach ? 'Umzug' : 'Auszug'}));

/** Person in einen Raum (Schlüssel) setzen oder mit null aus dem Raum nehmen. Nur Räume mit Arbeitsplatzangabe sind Ziele. */
export function setzePerson(id, key) {
  const z = zuordnungen().find(x => x.id === id);
  if (!z || (key != null && S.raeume.find(r => r.key === key)?.soll == null && key !== z.von)) return false;
  if (key === z.von) PLAN.ziele.delete(id); else PLAN.ziele.set(id, key);
  return true;
}
export function neuePerson(nachname, vorname, oe) {
  const n = text(nachname);
  if (!n) return null;
  const p = {id: 'neu' + (++PLAN.nr), nachname: n, vorname: text(vorname), oe: text(oe), zeilen: []};
  PLAN.neu.push(p);
  return p.id;
}
export function zuruecknehmen(id) { PLAN.ziele.delete(id); PLAN.neu = PLAN.neu.filter(p => p.id !== id); }

/** Geplante Belegung je Raum mit Arbeitsplätzen: Belegung laut Tabelle plus Zugänge minus Abgänge. */
export function planBelegung() {
  const m = new Map(S.raeume.filter(r => r.soll != null).map(r => [r.key, {raum: r, belegt: r.belegt, personen: [], zu: 0, ab: 0}]));
  for (const z of zuordnungen()) {
    m.get(z.nach)?.personen.push(z);
    if (z.nach === z.von) continue;
    if (m.has(z.von)) m.get(z.von).ab++;
    if (m.has(z.nach)) m.get(z.nach).zu++;
  }
  for (const b of m.values()) {
    b.belegt = Math.max(0, b.raum.belegt + b.zu - b.ab);
    b.frei = Math.max(0, b.raum.soll - b.belegt);
    b.ueber = Math.max(0, b.belegt - b.raum.soll);
  }
  return m;
}

const raumLabel = key => S.raeume.find(r => r.key === key)?.label || '';
/** Blätter der Ausgabedatei: die eingelesenen Tabellen mit geplanter Belegung, dazu Änderungen und betroffene Räume */
export function planBlaetter() {
  const B = S.raw.blaetter, out = [], ch = aenderungen(), bel = planBelegung();
  const kopie = art => B[art].rows.map(r => [...r]);
  if (B.vl) out.push([BLAETTER.vl.name, kopie('vl')]);
  if (B.pe) {
    const {map, kopfzeile} = B.pe, rows = kopie('pe'), kopf = rows[kopfzeile].map(norm), weg = new Set();
    const raumSpalten = kopf.flatMap((k, i) => k === 'raum' && i !== map.raum ? [i] : []), standort = kopf.indexOf('standort');
    const fuelle = (row, z) => {
      const r = S.raeume.find(x => x.key === z.nach);
      row[map.raum] = [r.label, r.name].filter(Boolean).join(', ');
      raumSpalten.forEach(i => { row[i] = r.label; });
      if ('bez' in map) row[map.bez] = r.name;
      if ('geb' in map) row[map.geb] = `${r.geb[0]}_${r.geb}`;
      if (standort >= 0) row[standort] = r.geb[0];
    };
    for (const z of ch) {
      if (z.neu) {
        if (!z.nach) continue;   // neue Person ohne Raum: steht nur in der Änderungsliste
        const row = rows[kopfzeile].map(() => null);
        fuelle(row, z);
        row[map.nachname] = z.nachname;
        if ('vorname' in map) row[map.vorname] = z.vorname;
        if ('oe' in map) row[map.oe] = z.oe;
        rows.push(row);
      } else if (z.nach) { fuelle(rows[z.zeilen[0] - 1], z); z.zeilen.slice(1).forEach(n => weg.add(n - 1)); }
      else z.zeilen.forEach(n => weg.add(n - 1));
    }
    out.push([BLAETTER.pe.name, rows.filter((_, i) => !weg.has(i))]);
  }
  if (B.fp) {
    const {map} = B.fp, rows = kopie('fp');
    for (const b of bel.values()) {
      if (!b.zu && !b.ab) continue;
      const row = rows[b.raum.fpZeile - 1];
      if ('belegt' in map) row[map.belegt] = b.belegt;
      if ('frei' in map) row[map.frei] = b.raum.soll - b.belegt;
    }
    out.push([BLAETTER.fp.name, rows]);
  }
  for (const art of ['fb', 'fl']) if (B[art]) out.push([BLAETTER[art].name, kopie(art)]);
  out.push(['Planung', [[PLAN_TITEL + ' Änderungen'], ['Art', 'Nachname', 'Vorname', 'Org-Einheit', 'Von Raum', 'Nach Raum'],
    ...ch.map(z => [z.art, z.nachname, z.vorname, z.oe, raumLabel(z.von), raumLabel(z.nach)])]]);
  out.push(['Betroffene Räume', [[PLAN_TITEL + ' Betroffene Räume'], ['Raum', 'Bezeichnung', 'Soll', 'Belegt bisher', 'Belegt geplant', 'Frei geplant', 'Überbelegt geplant'],
    ...betroffen().map(b => [b.raum.label, b.raum.name, b.raum.soll, b.raum.belegt, b.belegt, b.frei, b.ueber])]]);
  return out;
}
export const betroffen = () => [...planBelegung().values()].filter(b => b.zu || b.ab);

export function planDatei() {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of planBlaetter()) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  return new Uint8Array(XLSX.write(wb, {type: 'array', bookType: 'xlsx', compression: true}));
}
