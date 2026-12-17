// Vertragskern: dieselben Ergebnisse wie die Personalplanung, dazu die Zusammenfassung zu Personen
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const {loadApp, plain, root} = require('./load-app');
const alt = require('../personalplanung/tests/load-app');

const HEUTE = [2026, 12, 17];
const FELDER = ['pnr', 'pk', 'name', 'vorname', 'kreis', 'cluster', 'oe', 'labor', 'vart', 'arb', 'vz', 'ruheVz', 'beginn', 'ende', 'endType', 'vertragsende', 'ruhestand', 'ruht', 'kw', 'kwRaw', 'kwUnclear', 'befr', 'fixedTerm',
  'vertretungFuer', 'vertretungPk', 'kreisCase', 'clusterCase', 'excluded', 'beginnErr', 'endeErr', 'ruhestandErr', 'ruhtErr', 'arbErr', 'vzErr', 'ruheErr', 'vzDerived', 'vzWasPct', 'endeOpenSentinel', 'ruhtOpen'];
const REGELN = ['inContract', 'inRestPeriod', 'isResting', 'isActive'];

/** Dieselbe Datei mit beiden Anwendungen lesen und je Vertrag Felder und Regeln an mehreren Tagen vergleichen */
function vergleiche(data) {
  const neu = loadApp(), pp = alt.loadApp(), S = pp('S');
  S.today = pp('toDay')(...HEUTE); pp('readWorkbook')(data, 'x'); pp('runChecks')();
  const l = neu('leseVertraege')(neu('leseDateien')([{name: 'x', data: new Uint8Array(data)}]).blaetter.pl);
  const tage = [-400, -1, 0, 1, 75, 258, 400, 1000, 3000, 8000].map(n => S.today + n);
  // Nicht gesetzte und falsche Merker sind gleichbedeutend
  const bild = (get, r) => plain([...FELDER.map(f => [f, r[f] === false ? null : r[f] ?? null]), ...REGELN.map(f => [f, tage.map(D => get(f)(r, D))]), ['restShare', get('restShare')(r)], ['vertretung', get('isVertretung')(r)]]);
  assert.equal(l.length, S.recs.length);
  l.forEach((r, i) => assert.deepEqual(bild(neu, r), bild(pp, S.recs[i]), `Vertrag ${i + 1}`));
  return l;
}

const lies = p => fs.readFileSync(path.join(root, p));
test('Testdatei der Personalplanung: alle Verträge wie dort', () => assert.equal(vergleiche(lies('personalplanung/testdaten/Testdaten_Personalplanung.xlsx')).length, 184));
test('Personalliste der Raumplanung: alle Verträge wie in der Personalplanung', () => assert.ok(vergleiche(lies('testdaten/Testdaten_Personalliste.xlsx')).length > 100));

const KOPF = ['Pers.-Nr.', 'Nachname', 'Vorname', 'Mitarbeitergruppe', 'ArbAnteil', 'VZAE', 'Vertragsart', 'Eintritt', 'Befristet bis', 'Ruhestandsdatum', 'ruht bis', 'Ruheanteil', 'Vertretung für', 'kw', 'Cluster', 'Orgeinheit', 'Labor'];
const FELD = ['pnr', 'name', 'vorname', 'kreis', 'arb', 'vz', 'vart', 'beginn', 'ende', 'ruhestand', 'ruht', 'ruheanteil', 'vertretung', 'kw', 'cluster', 'oe', 'labor'];
const mappe = personen => {
  const wb = XLSX.utils.book_new(), zeile = o => { const p = {name: 'Ahorn', vorname: 'Kim', kreis: 'WiMi', vz: 1, vart: 'Zeitvertrag', beginn: '01.01.2026', cluster: 'C', oe: 'OE1', labor: 'B1', ...o}; return FELD.map(f => p[f] ?? null); };
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([KOPF, ...personen.map(zeile)]), 'Personal');
  return XLSX.write(wb, {type: 'buffer', bookType: 'xlsx'});
};
test('Grenzfälle: andere Überschriften, Schreibweisen und Werte wie in der Personalplanung', () => {
  const werte = {kw: ['x', 'ja', 'nein', '0', 'k.w.', 'evtl.', '-'], vart: ['unbefristet', 'befristet', 'Beamtenverhältnis auf Lebenszeit', 'Dauerstelle', 'Probezeit', 'unklar', null], vz: [0.5, '0,5', 50, '50 %', 'halb', null], arb: [0.5, 50, '50 %'],
    ende: ['31.12.2027', '31.12.27', '31.12.75', '2027-12-31', 46387, '31.12.2199', 'n/a', 'bald', '31.02.2027', '01.01.2025'], ruheanteil: [0.5, '50 %', 25, 'x'], pnr: ['00123', '123.0', ' 12 3', 'A007', 'a007'], cluster: ['informatik', 'Informatik', 'Informatik']};
  let n = 0;
  const l = Object.entries(werte).flatMap(([f, w]) => w.map(v => ({pnr: String(5000 + n++), ende: '31.12.2028', ruhestand: '28.02.2045', ruht: f === 'ruheanteil' ? '31.08.2027' : null, ...(f === 'arb' ? {vz: null} : {}), [f]: v})));
  const v = vergleiche(mappe([...l, {pnr: '9', ende: '31.12.2027'}, {pnr: '9', ende: '31.12.2027'}, {pnr: '10', vart: 'unbefristet', ende: '31.08.2040', ruhestand: '31.08.2040'}]));
  assert.deepEqual([v.filter(r => r.excluded).length, v.filter(r => r.kwUnclear).length, v.filter(r => r.befr == null).length], [1, 1, 2]);
});

/** Personen aus Verträgen: [pnr, Angaben …] */
const personen = l => { const get = loadApp(), raw = get('leseDateien')([{name: 'x', data: new Uint8Array(mappe(l))}]); return plain(get('lesePersonal')(raw, get('tagNr')(...HEUTE))).map(p => ({...p, bisText: get('datumText')(p.bis)})); };
test('Person: doppelte Zeilen und Verträge mit Beginn nach dem Ende bestimmen das Ende nicht', () => {
  const [p] = personen([{pnr: '1', ende: '31.08.2027'}, {pnr: '1', ende: '31.08.2027'}, {pnr: '1', beginn: '01.01.2030', ende: '31.08.2029', kw: 'x'}]);
  assert.deepEqual([p.vertraege.length, p.bisText, p.entfaellt, p.aktiv], [2, '31.08.2027', false, true]);
});
test('Person: „nein“ in der Spalte kw lässt die Stelle bestehen, Ende unbefristeter Verträge ist der Ruhestand', () => {
  const [a, b] = personen([{pnr: '1', kw: 'nein', ende: '31.08.2027'}, {pnr: '2', name: 'Buche', vart: 'Beamter auf Lebenszeit', ende: '31.08.2040'}]);
  assert.deepEqual([a.entfaellt, a.grund, b.grund], [false, 'Vertragsende', 'Ruhestand']);
});
test('Person: nur vollständiges Ruhen zählt als ruhend, der Platz bleibt belegt', () => {
  const l = personen([{pnr: '1', ruht: '31.08.2027'}, {pnr: '2', name: 'Buche', ruht: '31.08.2027', ruheanteil: '50 %'}, {pnr: '3', name: 'Eiche', vz: 0.5, ruht: '31.08.2027', ruheanteil: '50 %'}]);
  assert.deepEqual(l.map(p => [p.aktiv, p.ruhtBis != null]), [[true, true], [true, false], [true, true]]);
});
