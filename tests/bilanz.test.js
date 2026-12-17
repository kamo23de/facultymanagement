// Blatt IuI_Flaechen: Flächenbilanz, Raummodell und Abgleich mit den übrigen Blättern
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('xlsx');
const {loadApp, plain} = require('./load-app');

const KOPF = ['Geb.', 'Raum', 'Raumbezeichnung', 'Nutzungsart', 'DIN 277-1 ID', 'DIN 277 - Flächengliederung', 'Rechtsverhältnis', 'Forschungsfläche drittmittelfinanziert', 'Raumnutzer-Bezeichnung', 'Org.-Zuordnung', 'Anteil Raumfläche [m²]', 'Summe Raumfläche [m²]', 'Laborbereich', 'Labor'];
const z = (raum, bez, din, id, org, qm, o = {}) => [o.geb || raum.slice(0, 2), raum, bez, o.nutz || 'Eigennutzung', id, din, o.recht || 'Eigentum', o.forschung || 'Nein', '', org, qm, o.ganz ?? qm, o.bereich || '', ''];
const I = 'FAK IuI', A = 'Allgemeine Hochschulfläche';
const ZEILEN = [z('AA 0001', 'Büroraum', 'NUF 2', 21111, I, 20), z('SO 0001', 'Labor', 'NUF 3', 33111, I, 100, {forschung: 'Ja', bereich: 'B1'}), z('SD 0001', 'Seminarraum', 'NUF 5', 52111, I, 50, {recht: 'Anmietung'}),
  z('SL 0001', 'Projektraum', 'NUF 2', 21111, I, 30, {ganz: 60}), z('SL 0001', 'Projektraum', 'NUF 2', 21111, 'FAK WiSo', 30, {ganz: 60}),
  z('AA 0002', 'Flur', 'VF', 91111, A, 70), z('H01 0001', 'Stall', 'NUF 4', 41111, 'FAK AuL', 500), z('AA 0003', 'Lager', 'NUF 4', 41111, I, 10, {nutz: 'Vermietung'})];
function lade(fb, mehr = {}) {
  const get = loadApp(), wb = XLSX.utils.book_new();
  for (const [n, rows] of Object.entries({IuI_Flaechen: [KOPF, ...fb], ...mehr})) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n);
  const raw = get('leseDateien')([{name: 'a.xlsx', data: new Uint8Array(XLSX.write(wb, {type: 'array', bookType: 'xlsx'}))}]), raeume = get('baueRaeume')(raw), issues = get('pruefe')(raw, raeume);
  return {get, raw, raeume, issues, bilanz: get('bilanzZeilen')(raw), raum: k => raeume.find(r => r.key === k), hat: (sev, re) => issues.some(i => i.sev === sev && re.test(i.msg))};
}

test('Bilanz der Fakultät: Rechtsverhältnis und Nutzung gehen jeweils in der Gesamtfläche auf', () => {
  const d = lade(ZEILEN), s = plain(d.get('bilanzSumme')(d.bilanz.filter(x => x.org === I)));
  assert.deepEqual([s.raeume, s.flaeche], [5, 210]);
  assert.deepEqual(s.recht, {Eigentum: 160, Anmietung: 50});
  assert.deepEqual(s.form, {Eigennutzung: 100, 'Forschung (drittmittelfinanziert)': 100, Vermietung: 10});
});

test('Ganze Hochschule: geteilter Raum zählt einmal als Raum, seine Anteile ergeben die Raumfläche', () => {
  const d = lade(ZEILEN), s = d.get('bilanzSumme')(d.bilanz);
  assert.deepEqual([s.raeume, s.flaeche], [7, 810]);
  assert.equal(d.get('bilanzSumme')(d.bilanz.filter(x => x.geb === 'SL')).flaeche, 60);
});

test('Raummodell: nur Räume der Fakultät, geteilte mit ihrem Anteil; Laborbereich wird übernommen', () => {
  const d = lade(ZEILEN);
  assert.deepEqual(plain(d.raeume.map(r => r.key)), ['AA0001', 'AA0003', 'SD0001', 'SL0001', 'SO0001']);
  assert.deepEqual([d.raum('SL0001').flaeche, d.raum('SL0001').flaecheGanz], [30, 60]);
  assert.equal(d.raum('SO0001').org.laborbereich, 'B1');
});

test('Stimmige Daten ergeben keine Warnung zum Flächenbestand, fremde Raumnummern nur einen Hinweis', () => {
  const d = lade(ZEILEN);
  assert.deepEqual(plain(d.issues.filter(i => i.sev !== 'I' && i.thema !== 'Aufbau')), []);
  assert.ok(d.hat('I', /1 Zeilen anderer Einheiten haben eine abweichend/));
});

test('Prüfung im Blatt: Anteile, DIN-ID, Gebäude, Forschung mit Vermietung, fehlende Fläche', () => {
  const d = lade([z('AA 0001', 'Büroraum', 'NUF 2', 21111, I, 20, {ganz: 25}), z('AA 0002', 'Labor', 'NUF 3', 52111, I, 9), z('AA 0003', 'Labor', 'NUF 3', 33111, I, 9, {geb: 'SB'}),
    z('AA 0004', 'Labor', 'NUF 3', 33111, I, 9, {forschung: 'Ja', nutz: 'Vermietung'}), z('AA 0005', 'Labor', 'NUF 9', 33111, I, 0), z('Anbau', 'Labor', 'NUF 3', 33111, I, 9)]);
  for (const re of [/Anteile ergeben 20,00 m².*25,00/, /ID 52111 gehört nicht zur Gruppe NUF 3/, /„SB“ passt nicht/, /zugleich als „Vermietung“/, /Unbekannte DIN-277-Gruppe „NUF 9“/, /Fläche fehlt, ist 0/]) assert.ok(d.hat('W', re), String(re));
  assert.ok(d.hat('E', /Raumnummer fehlt oder ist nicht lesbar/));
});

test('Abgleich: fehlende und fremde Räume, Lehrraum als Verkehrsfläche, Büro ohne Arbeitsplatzangabe', () => {
  const d = lade(ZEILEN, {V: [['building_name', 'room_name', 'room_type_name', 'room_number_of_seats', 'room_base_area'], ['AA', 'AA0002', 'Hörsaal', 50, 70], ['SL', 'SL0001', 'Seminarraum', 9, 60]],
    F: [['Raum-Nr.', 'Raumbezeichnung', 'Soll Arbeitsplätze Büro', 'Belegte', 'Freie'], ['AA 0099', 'Büroraum', 1, 0, 1]]});
  assert.ok(d.hat('W', /1 Räume fehlen im Blatt „IuI_Flaechen“: AA 0099/));
  assert.ok(d.hat('I', /nicht der Fakultät zugeordnet: AA 0002 \(Allgemeine Hochschulfläche\)/));
  assert.ok(d.hat('W', /Raumtyp „Hörsaal“ passt nicht zu „Flur“ \(VF\).*Raumnummer/));
  assert.ok(d.hat('W', /1 Büros der Fakultät fehlen im Blatt „F“: AA 0001/));
  assert.ok(!d.hat('W', /Fläche weicht ab/), 'Vergleich mit der ganzen Raumfläche, nicht mit dem Anteil');
});

test('Ältere Flächenliste neben IuI_Flaechen: ergänzt den Laborbereich, Flächen kommen aus IuI_Flaechen', () => {
  const d = lade(ZEILEN, {Alt: [['Raum-Nr.', 'Raumbez.', 'Anteilige Nutzungsfläche [m²]', 'Laborbereich', 'Labor'], ['AA 0001', 'Büroraum', 99, 'B2', 'L2']]});
  assert.deepEqual([d.raum('AA0001').flaeche, d.raum('AA0001').org.labor], [20, 'L2']);
});
