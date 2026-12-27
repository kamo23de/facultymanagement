// Planung: Personen und geplante Stellen Räumen zuordnen. Die eingelesenen Daten bleiben unverändert, gemerkt werden nur die Abweichungen.
// Die Maßnahmen der Stellenplanung (SPLAN) wirken hier mit: Ein geändertes Vertragsende verschiebt den Auszug, eine Nachbesetzung
// übernimmt den Raum der bisherigen Person, eine neue Stelle braucht einen Raum. Abweichende Räume stehen als raum an der Maßnahme.
import {datumText, norm, text} from '../kern/util.js';
import {S} from '../kern/state.js';
import {BLAETTER, PLAN_TITEL} from '../kern/parse.js';
import {vertragsStand} from '../kern/personal.js';
import {PS} from '../personal/state.js';
import {mitPlanEnde, planAktiv, planRecords, planTouch, SPLAN} from '../personal/plan/scenario.js';

export const PLAN = {
  ziele: new Map(),   // Personen-Id → geplanter Raum (Schlüssel) oder null = ohne Raum
  neu: [],            // geplante neue Personen {id, nachname, vorname, oe}
  nr: 0
};
export function planLeeren() { PLAN.ziele.clear(); PLAN.neu = []; PLAN.nr = 0; SPLAN.items.forEach(it => { delete it.raum; }); planTouch(); }

/** Angaben der Personalliste zu einer Person (p.pl) mit geplantem Vertragsende; nachAb = Beginn der geplanten Nachbesetzung */
export function planPerson(pl) {
  if (!pl || !PS.applyPlan || !SPLAN.items.length) return pl;
  const zeilen = new Set(pl.vertraege.map(v => v.row)), m = SPLAN.items.filter(i => zeilen.has(i.row));
  if (!m.length) return pl;
  const vertraege = pl.vertraege.map(v => { const e = m.find(i => i.type === 'ende' && i.row === v.row); return e ? mitPlanEnde(v, e) : v; });
  const nach = m.filter(i => i.type === 'nach').map(i => i.beginn), stand = vertragsStand(vertraege, S.heute);
  return {...pl, ...stand, vertraege, nachAb: nach.length ? Math.min(...nach) : null, entfaellt: stand.entfaellt && !nach.length};
}
const planbar = key => S.raeume.some(r => r.key === key && r.soll != null);
/** Raum einer geplanten Stelle: gewählter Raum, sonst bei Nachbesetzungen der erste Raum der bisherigen Person mit Arbeitsplätzen */
function standardRaum(it) {
  if (it.type !== 'nach') return null;
  const l = S.raeume.flatMap(r => r.personen.filter(p => p.pl?.vertraege.some(v => v.row === it.row)).map(p => PLAN.ziele.has(p.id) ? PLAN.ziele.get(p.id) : r.key));
  return l.find(planbar) ?? null;
}
export const raumDerStelle = it => it.raum !== undefined ? it.raum : standardRaum(it);
export const raumText = key => key == null ? 'ohne Raum' : 'Raum ' + (raumLabel(key) || key);
/** Geplante Stellen (Nachbesetzungen und neue Stellen) in der Form einer Zuordnung; ab = Beginn */
export function planStellen() {
  if (!PS.applyPlan || !SPLAN.items.length) return [];
  return planRecords().filter(r => r.plan).map(r => ({id: 'stelle' + r.plan.id, stelle: r.plan, nachname: r.planOf ? `${r.name} ${r.vorname}` : r.name, vorname: '', oe: r.oe, zeilen: [], von: null, nach: raumDerStelle(r.plan), ab: r.beginn,
    pl: {kreis: r.kreis, cluster: r.cluster, laborbereich: r.labor, elab: r.elab, oe: r.oe, professur: r.prof, beginn: r.beginn, bis: r.ende, grund: r.endType || '', entfaellt: r.kw, vertraege: [], raeume: []}}));
}

/** Alle Zuordnungen mit Ist- (von) und Planraum (nach), geplante Stellen zuerst. Wer zwei Räume hat, erscheint zweimal. */
export function zuordnungen() {
  const ist = S.raeume.flatMap(r => r.personen.map(p => ({...p, oe: p.pl?.oe || '', von: r.key, nach: PLAN.ziele.has(p.id) ? PLAN.ziele.get(p.id) : r.key})));
  return [...planStellen(), ...PLAN.neu.map(p => ({...p, von: null, neu: true, nach: PLAN.ziele.get(p.id) ?? null})), ...ist];
}
/** Umzüge, Auszüge und neue Personen, ohne geplante Stellen */
export const aenderungen = () => zuordnungen().filter(z => !z.stelle && (z.neu || z.nach !== z.von)).map(z => ({...z, art: z.neu ? 'Neu' : z.nach ? 'Umzug' : 'Auszug'}));

/** Person in einen Raum (Schlüssel) setzen oder mit null aus dem Raum nehmen. Nur Räume mit Arbeitsplatzangabe sind Ziele. */
export function setzePerson(id, key) {
  const z = zuordnungen().find(x => x.id === id);
  if (!z || (key != null && !planbar(key) && key !== z.von)) return false;
  if (z.stelle) { delete z.stelle.raum; if (standardRaum(z.stelle) !== key) z.stelle.raum = key; }
  else if (key === z.von) PLAN.ziele.delete(id); else PLAN.ziele.set(id, key);
  planTouch();
  return true;
}
export function neuePerson(nachname, vorname, oe) {
  const n = text(nachname);
  if (!n) return null;
  const p = {id: 'neu' + (++PLAN.nr), nachname: n, vorname: text(vorname), oe: text(oe), zeilen: []};
  PLAN.neu.push(p);
  planTouch();
  return p.id;
}
export function zuruecknehmen(id) {
  PLAN.ziele.delete(id); PLAN.neu = PLAN.neu.filter(p => p.id !== id);
  const it = SPLAN.items.find(i => 'stelle' + i.id === id);
  if (it) delete it.raum;
  planTouch();
}

/** Ist die Beschäftigung am Tag schon beendet? Am heutigen Tag gilt die Raumtabelle, auch wenn ein Vertrag schon abgelaufen ist. */
export const istWeg = (z, tag) => { const bis = z.stelle ? z.pl.bis : planPerson(z.pl)?.bis; return (z.stelle || tag > S.heute) && bis != null && bis < tag; };
/** Geplante Belegung je Raum mit Arbeitsplätzen: Belegung laut Tabelle plus Zugänge minus Abgänge.
 *  Ohne tag zählen nur Umzüge und neue Personen. Mit tag kommen geplante Stellen und beendete Verträge bis zu diesem Tag dazu. */
export function planBelegung(tag = null) {
  const m = new Map(S.raeume.filter(r => r.soll != null).map(r => [r.key, {raum: r, belegt: r.belegt, personen: [], zu: 0, ab: 0}])), spaeter = tag != null && tag > S.heute;
  for (const z of zuordnungen()) {
    const nach = z.stelle && (tag == null || z.ab > tag) || tag != null && istWeg(z, tag) ? null : z.nach;
    m.get(nach)?.personen.push(z);
    if (nach === z.von) continue;
    if (m.has(z.von)) m.get(z.von).ab++;
    if (m.has(nach)) m.get(nach).zu++;
  }
  for (const b of m.values()) {
    b.belegt = Math.max(0, (spaeter ? Math.max(b.raum.belegt, b.raum.personen.length) : b.raum.belegt) + b.zu - b.ab);
    b.frei = Math.max(0, b.raum.soll - b.belegt);
    b.ueber = Math.max(0, b.belegt - b.raum.soll);
  }
  return m;
}

/** Räume für den Forecast mit eingerechneter Planung: personen nach Umzügen und mit geplantem Vertragsende, zugang = geplante Stellen,
 *  ist = Raum laut Tabelle. Ohne Planung die eingelesenen Räume selbst. */
export function raeumeMitPlan() {
  if (!planAktiv()) return S.raeume;
  const m = new Map(S.raeume.map(r => [r.key, {...r, ist: r, belegt: Math.max(0, (r.belegt || 0) - r.personen.length), personen: [], zugang: []}]));
  for (const z of zuordnungen()) if (m.has(z.nach)) { const r = m.get(z.nach); if (z.stelle) r.zugang.push(z); else { r.personen.push({...z, pl: planPerson(z.pl)}); r.belegt++; } }
  return [...m.values()];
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
  const st = planStellen();
  if (st.length) out.push(['Geplante Stellen', [[PLAN_TITEL + ' Geplante Stellen'], ['Stelle', 'Org-Einheit', 'Beginn', 'Ende', 'Raum'],
    ...st.map(z => [z.nachname, z.oe, datumText(z.ab), z.pl.bis == null ? 'unbefristet' : datumText(z.pl.bis), raumLabel(z.nach)])]]);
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
