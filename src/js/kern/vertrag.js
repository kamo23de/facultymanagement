// Verträge der Personalliste: Spaltenerkennung, Aufbereitung und Regeln je Vertrag.
// Die Regeln stammen aus der Personalplanung und gelten für beide Bereiche: Räume (personal.js) und Personal (personal/parse.js).
import {parseDate, parseNum, r2, text} from './util.js';

/** Spalten: [Feld, Überschrift, erkannte Schreibweisen]. Spalten mit gelesen: false wertet nur der Bereich Personal aus;
 *  in den Daten für die Raumauswertungen fehlen sie. genau: true erkennt nur die Schreibweise selbst, keine längere Überschrift.
 *  labor = Laborbereich, elab = Labor (siehe labor.js). */
export const VERTRAG_SPALTEN = [
  ['pnr', 'Personalnummer', ['personalnummer', 'persnr', 'personalnr', 'pnr']],
  ['vorname', 'Vorname', ['vorname']],
  ['name', 'Name', ['name', 'nachname', 'familienname']],
  ['kreis', 'Mitarbeiterkreis', ['mitarbeiterkreis', 'mitarbeitergruppe', 'personalkreis']],
  ['arb', 'ArbAnteil', ['arbanteil', 'arbeitsanteil', 'arbeitszeitanteil', 'beschäftigungsumfang']],
  ['vz', 'VZÄ', ['vzä', 'vzae', 'vza', 'vollzeitäquivalent']],
  ['tarif', 'TrfGr', ['trfgr', 'tarifgruppe', 'tarif', 'entgeltgruppe', 'besoldungsgruppe'], {gelesen: false}],
  ['vart', 'Vertragsart', ['vertragsart', 'befristung']],
  ['beginn', 'Beginn', ['beginn', 'vertragsbeginn', 'eintritt']],
  ['ende', 'Vertragsende', ['vertragsende', 'ende', 'befristungsende', 'befristetbis', 'austritt']],
  ['kw', 'kw', ['kw', 'kannwegfallen']],
  ['cluster', 'Cluster', ['cluster']],
  ['oe', 'SAP-OE', ['sapoe', 'organisationseinheit', 'orgeinheit', 'oe']],
  ['labor', 'Laborbereich', ['laborbereich', 'laborbereiche']],
  ['elab', 'Labor', ['labor', 'labore', 'laborkürzel', 'laborkuerzel', 'laborabkürzung'], {genau: true}],
  ['laborAlt', 'Laborbereich_alt', ['laborbereichalt', 'laborbereichealt'], {genau: true, gelesen: false}],
  ['prof', 'Professur', ['professur']],
  ['ruht', 'ruht bis', ['ruhtbis', 'ruhendbis', 'ruhenbis', 'ruht', 'ruhend']],
  ['ruhestand', 'Ruhestand', ['ruhestand', 'ruhestandsdatum', 'ruhestandsbeginn', 'renteneintritt', 'pensionierung']],
  ['ruheanteil', 'Ruheanteil', ['ruheanteil', 'ruhenderanteil', 'ruhendeanteil', 'ruhenderstellenanteil', 'ruhendesvzä']],
  ['vertretung', 'Vertretung für', ['vertretungfür', 'vertretungfuer', 'vertretung', 'vertrittpersonalnummer', 'vertritt']],
  ['deputat', 'Deputat', ['deputat', 'lehrdeputat', 'lehrverpflichtung', 'lvs', 'sws'], {gelesen: false}],
  ['lvvo', 'LVVO-Gruppe', ['lvvogruppe', 'lehrverpflichtungsgruppe', 'lvvo'], {gelesen: false}]
];
export const VERTRAGSANGABEN = ['vz', 'arb', 'beginn', 'ende', 'vart'];
export const vertragSpalte = feld => VERTRAG_SPALTEN.find(s => s[0] === feld)?.[1];

export const normH = h => String(h ?? '').toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z0-9äöü]/g, '');
/** Überschrift mit dem Zusatz „_alt“: frühere Fassung einer Spalte, dient nur der Prüfung */
export const istAlt = h => /[_\s.-]alt$/i.test(text(h));
/** Spalten einer Überschriftenzeile: erst genaue Treffer, dann Überschriften, die mit einer Schreibweise beginnen (nicht bei „_alt“) */
export function mapHeaders(row, spalten) {
  const hs = row.map(normH), alt = row.map(istAlt), map = {}, belegt = new Set();
  for (const genau of [true, false]) for (const [feld, , muster, o] of spalten) {
    if (feld in map || !genau && o?.genau) continue;
    for (const p of muster) {
      const i = hs.findIndex((h, j) => !belegt.has(j) && h && (genau ? h === p : !alt[j] && h.startsWith(p) && (p.length >= 3 || h.length <= 4)));
      if (i >= 0) { map[feld] = i; belegt.add(i); break; }
    }
  }
  return map;
}
/** Überschriftenzeile der Personalliste: mindestens sechs bekannte Spalten, darunter Name und eine Vertragsangabe. Sonst null. */
export function vertragsKopf(row) {
  const map = mapHeaders(row, VERTRAG_SPALTEN);
  if (Object.keys(map).length < 6 || !('name' in map) || !VERTRAGSANGABEN.some(f => f in map)) return null;
  for (const [feld, , , o] of VERTRAG_SPALTEN) if (o?.gelesen === false) delete map[feld];
  return map;
}

/** Vergleichsschlüssel einer Personalnummer: ohne Leerzeichen und „.0“, rein numerisch ohne führende Nullen („00123“ = 123) */
export const pnrKey = v => { const t = String(v ?? '').replace(/\s+/g, '').replace(/\.0+$/, ''); return /^\d+$/.test(t) ? t.replace(/^0+(?=\d)/, '') : t.toLowerCase(); };
const ohneKomma = v => text(v).replace(/\.0+$/, '');

/** Angabe zu einer Einheit. Eine Formel, die auf eine leere Zelle zeigt, ergibt in Excel die Zahl 0: Das gilt als leer */
export const angabe = v => v === 0 ? '' : text(v);
/** Vertrag aus einer Zeile. Maßgebliches Ende (ende, endType): das frühere Datum aus Vertragsende und Ruhestand. */
export function vertragAus(z) {
  const r = {row: z.zeile, dupOf: z.dupOf ?? null, excluded: z.dupOf != null, pnr: ohneKomma(z.pnr), vertretungFuer: ohneKomma(z.vertretung), name: text(z.name), vorname: text(z.vorname),
    kreis: text(z.kreis), cluster: angabe(z.cluster), oe: angabe(z.oe), labor: angabe(z.labor), elab: angabe(z.elab), prof: angabe(z.prof), vart: text(z.vart)};
  r.pk = pnrKey(r.pnr); r.vertretungPk = pnrKey(r.vertretungFuer);
  // Stellenumfang: ArbAnteil als Anteil oder Prozent, VZÄ auch in Prozent; ohne VZÄ aus dem ArbAnteil
  const a = parseNum(z.arb), v = parseNum(z.vz), ra = parseNum(z.ruheanteil);
  r.arbErr = a.err; r.vzErr = v.err; r.ruheErr = ra.err;
  r.arb = a.v; if (r.arb != null && !a.pct && r.arb <= 1.0001 && r.arb > 0) r.arb *= 100;
  r.vz = v.v; if (r.vz != null && r.vz > 1.5 && r.vz <= 100) { r.vzWasPct = true; r.vz /= 100; }
  if (r.vz == null && r.arb != null) { r.vz = r.arb / 100; r.vzDerived = true; }
  r.ruheVz = ra.v == null ? null : r2(ra.pct || ra.v > 1.5 ? ra.v / 100 : ra.v);   // in VZÄ; Prozent beziehen sich auf eine Vollzeitstelle
  r.arb = r2(r.arb); r.vz = r2(r.vz);
  const b = parseDate(z.beginn), e = parseDate(z.ende), rst = parseDate(z.ruhestand), ru = parseDate(z.ruht);
  r.beginn = b.v; r.beginnErr = b.err; r.vertragsende = e.v; r.endeErr = e.err; r.endeOpenSentinel = e.open;
  r.ruhestand = rst.v; r.ruhestandErr = rst.err; r.ruht = ru.open ? null : ru.v; r.ruhtErr = ru.err; r.ruhtOpen = ru.open;
  r.kwRaw = text(z.kw).toLowerCase();
  r.kw = /^(x|ja|j|1|true|wahr|yes|kw|k\.?w\.?)$/.test(r.kwRaw);
  r.kwUnclear = r.kwRaw !== '' && !r.kw && !/^(nein|n|0|false|falsch|no|-)$/.test(r.kwRaw);
  const va = r.vart.toLowerCase();
  r.befr = /unbefr|lebenszeit|dauer|planm/.test(va) ? false : /befr|zeit|probe/.test(va) ? true : null;   // null = nicht erkennbar
  r.fixedTerm = r.befr === true || (r.befr === null && r.vertragsende != null);
  // Ein Datum im Vertragsende eines unbefristeten Vertrags gilt als Ruhestand; bei gleichem Datum zählt das Vertragsende
  const enden = [];
  if (r.vertragsende != null) enden.push([r.vertragsende, r.befr === false ? 'Ruhestand' : 'Vertragsende']);
  if (r.ruhestand != null) enden.push([r.ruhestand, 'Ruhestand']);
  enden.sort((x, y) => x[0] - y[0]);
  [r.ende, r.endType] = enden[0] || [null, null];
  return r;
}
/** Schreibvarianten von Cluster und Mitarbeiterkreis (Groß-/Kleinschreibung) auf die häufigste Form vereinheitlichen */
export function vereinheitliche(l) {
  for (const feld of ['cluster', 'kreis']) {
    const anzahl = new Map(), form = new Map();
    for (const r of l) if (r[feld]) anzahl.set(r[feld], (anzahl.get(r[feld]) || 0) + 1);
    for (const [w, n] of anzahl) { const k = w.toLowerCase(); if (!form.has(k) || n > anzahl.get(form.get(k))) form.set(k, w); }
    for (const r of l) { const w = r[feld] && form.get(r[feld].toLowerCase()); if (w && w !== r[feld]) { r[feld + 'Case'] = r[feld]; r[feld] = w; } }
  }
  return l;
}

/* Regeln am Tag D. Beginn und Ende zählen jeweils mit. */
export const inContract = (r, D) => (r.beginn == null || r.beginn <= D) && (r.ende == null || r.ende >= D);
/** Ruhezeit bis einschließlich „ruht bis“, ganz oder teilweise */
export const inRestPeriod = (r, D) => r.ruht != null && D <= r.ruht && inContract(r, D);
/** Anteil der Stelle, der während der Ruhe ruht (Ruheanteil leer = ganze Stelle) */
export const restShare = r => (r.ruheVz == null || !(r.vz > 0)) ? 1 : Math.max(0, Math.min(1, r.ruheVz / r.vz));
export const isResting = (r, D) => inRestPeriod(r, D) && restShare(r) >= 0.9999;
export const isActive = (r, D) => inContract(r, D) && !isResting(r, D);
/** Stelle wird nach dem Ende nicht nachbesetzt: kw-Vermerk oder Vertretung */
export const isVertretung = r => !!r.vertretungFuer;
export const stelleEntfaellt = r => r.kw || isVertretung(r);
/** Beginn nach dem Ende: Der Vertrag ist an keinem Tag aktiv */
export const nieAktiv = r => r.beginn != null && r.ende != null && r.beginn > r.ende;
