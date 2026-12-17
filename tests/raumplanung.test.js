// Raumnummern, Einlesen, Raummodell, Kennzahlen und Datenprüfung
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const {loadApp, plain, root} = require('./load-app');

const get = loadApp();
/** Excel-Datei im Speicher aus {Blattname: Zeilen} bauen, einlesen und prüfen */
function lade(...mappen) {
  const dateien = mappen.map((m, i) => {
    const wb = XLSX.utils.book_new();
    for (const [n, rows] of Object.entries(m)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n);
    return {name: `datei${i + 1}.xlsx`, data: new Uint8Array(XLSX.write(wb, {type: 'array', bookType: 'xlsx'}))};
  });
  const raw = get('leseDateien')(dateien), raeume = get('baueRaeume')(raw), issues = get('pruefe')(raw, raeume);
  return {raw, raeume, issues, raum: k => raeume.find(r => r.key === k), hat: (sev, re) => issues.some(i => i.sev === sev && re.test(i.msg))};
}
const VL = ['building_name', 'room_name', 'room_type_name', 'room_number_of_seats', 'room_base_area'];
const PE = ['Standort', 'Gebäude', 'Raum', 'Raum', 'Bezeichnung', 'Nachname', 'Vorname', 'Org-Einheit'];
const FP = ['Raum-Nr.', 'Raumbezeichnung', 'Aktuelle Org.-Zuordnung', 'Soll Arbeitsplätze Büro', 'Belegte Anzahl Arbeitsplätze', 'Freie Anzahl Arbeitsplätze'];
const FL = ['Raum-Nr.', 'Raumbez.', 'DIN 277-1 Nutzungsflächengliederung', 'Anteilige Nutzungsfläche [m²]'];
const modell = (o = {}) => ({V: [VL, ...(o.vl || [['SB', 'SB0312   ', 'Seminarraum   ', 44, 83.03]])],
  P: [PE, ...(o.pe || [['A', 'A_AA', 'AA 0006, Büroraum', null, null, 'Muster', 'Kim', 'FAK']])], F: [['Titelzeile'], FP, ...(o.fp || [['AA 0006', 'Büroraum', 'FAK', 3, 1, 2]])]});

test('Raumnummern: alle Schreibweisen der Blätter führen zum selben Schlüssel', () => {
  const f = v => { const p = get('parseRaum')(v); return p && [p.key, p.geb, p.etage]; };
  assert.deepEqual(plain(f('AA 0006, Büroraum')), ['AA0006', 'AA', 0]);
  assert.deepEqual(plain(f('SB0315      ')), ['SB0315', 'SB', 3]);
  assert.deepEqual(plain(f('AA -120')), ['AA-120', 'AA', -1]);
  assert.deepEqual(plain(f('AA-202')), ['AA-202', 'AA', -2]);
  assert.deepEqual(plain(f('AC-008A')), ['AC-008A', 'AC', -1]);
  assert.deepEqual(plain(f('SL0007b')), ['SL0007B', 'SL', 0]);
  assert.deepEqual(plain(f('SI0036 - nicht buchen')), ['SI0036', 'SI', 0]);
  assert.deepEqual(plain(f('X5 0001')), ['X50001', 'X5', 0]);
  for (const v of ['Anbau 3', '', null, 'AA']) assert.equal(f(v), null);
});

test('Nutzungsart: Bezeichnung vor DIN 277, sonst nicht zugeordnet', () => {
  const n = get('nutzungsart');
  assert.equal(n('Büroraum/ Vorbereitung', 'NUF 3'), 'buero');
  assert.equal(n('EDV-SZ-Pool', 'NUF 5'), 'pc');
  assert.equal(n('Werkstatt/Lager', 'NUF 3'), 'werk');
  assert.equal(n('stud. Arbeitsplatz', 'NUF 5'), 'lernen');
  assert.equal(n('Sensorik', 'NUF 3'), 'labor');
  assert.equal(n('Sensorik', ''), 'offen');
});

test('Modell mit drei Blättern: fehlerfrei, Büros ohne Fläche werden gemeldet', () => {
  const d = lade(modell());
  assert.equal(d.issues.filter(i => i.sev === 'E').length, 0);
  assert.deepEqual([d.raum('AA0006').soll, d.raum('AA0006').belegt, d.raum('AA0006').frei, d.raum('AA0006').personen.length], [3, 1, 2, 1]);
  assert.equal(d.raum('SB0312').flaeche, 83.03);
  assert.ok(d.hat('W', /keine Fläche hinterlegt/));
});

test('Flächenliste aus einer zweiten Datei ergänzt die Büroflächen und hat Vorrang', () => {
  const d = lade(modell(), {Alle: [['Titel'], FL, ['AA 0006', 'Büroraum', 'NUF 2', 23.35], ['SB 0312', 'Seminarraum', 'NUF 5', 90]]});
  assert.equal(d.raum('AA0006').flaeche, 23.35);
  assert.equal(d.raum('SB0312').flaeche, 90);
  assert.ok(d.hat('W', /Fläche weicht ab/));
  assert.ok(!d.hat('W', /keine Fläche/));
});

test('Fehlendes Blatt, unbekanntes Blatt und doppeltes Blatt werden gemeldet', () => {
  const m = modell(); delete m.P; m.Notiz = [['irgendwas']];
  const d = lade(m, {Nochmal: [FP, ['AA 0007', 'Büroraum', 'FAK', 1, 0, 1]]});
  assert.ok(d.hat('E', /IuI_Personal.*nicht gefunden/));
  assert.ok(d.hat('I', /nicht zugeordnet/));
  assert.ok(d.hat('W', /Zweites Blatt/));
  assert.equal(d.raum('AA0007'), undefined);
});

test('Arbeitsplätze: Rechenfehler, Überbelegung, Textwert und Abgleich mit den Personen', () => {
  const d = lade(modell({fp: [['AA 0006', 'Büroraum', 'FAK', 3, 1, 1], ['AA 0007', 'Büroraum', 'FAK', 1, 2, -1], ['AA 0008', 'Büroraum', 'FAK', 'zwei', 0, 0], ['AA 0009', 'Büroraum', 'FAK', 2, 0, 2]]}));
  assert.ok(d.hat('E', /Rechnung geht nicht auf/));
  assert.ok(d.hat('W', /Überbelegt: 2 belegt bei 1/));
  assert.ok(d.hat('E', /Keine ganze Zahl in: Soll/));
  assert.ok(d.hat('W', /Belegt laut Tabelle: 2, Personen im Personalblatt: 0/));
  const k = get('kennzahlen')(d.raeume);
  assert.equal(k.frei, 4, 'freie Plätze (2 + 2) werden nicht mit der Überbelegung verrechnet');
  assert.equal(k.ueber, 1);
});

test('Zeilennummern im Bericht entsprechen Excel, auch mit Titel- und Leerzeile', () => {
  const d = lade(modell({fp: [['AA 0006', 'Büroraum', 'FAK', 3, 1, 2], [], ['Anbau', 'Büroraum', 'FAK', 1, 0, 1]]}));
  assert.equal(d.issues.find(i => i.thema === 'Raumnummer').zeile, 5);
});

test('Wiederholte Zeilen: gleiche zählen einmal, abweichende werden gemeldet', () => {
  const a = ['SB', 'SB0312', 'Seminarraum', 44, 80];
  const d = lade(modell({vl: [a, a, a, ['SB', 'SB0312', 'Seminarraum', 44, 99]]}));
  assert.equal(d.raeume.filter(r => r.geb === 'SB').length, 1);
  assert.ok(d.hat('I', /2 Zeilen wiederholen 1 Räume/));
  assert.ok(d.hat('W', /mit anderen Angaben/));
});

test('CSV: Formeln aus Zellen werden entschärft', () => {
  assert.match(get('toCsv')([['=1+1', 'a;b', 1.5]]), /'=1\+1;"a;b";1,5/);
});

test('Testdaten: alle vier Blätter erkannt, eingebaute Fehler gefunden', () => {
  const raw = get('leseDateien')([{name: 't', data: new Uint8Array(fs.readFileSync(path.join(root, 'testdaten/Testdaten_Raumplanung.xlsx')))}]);
  assert.deepEqual(Object.keys(raw.blaetter).sort(), ['fl', 'fp', 'pe', 'vl']);
  const i = get('pruefe')(raw, get('baueRaeume')(raw));
  assert.equal(i.filter(x => x.sev === 'E').length, 3);
});
