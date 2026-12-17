// Planung: Zuordnen, Zurücknehmen, Belegung und Excel-Ausgabe mit erneutem Einlesen
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('xlsx');
const {loadApp} = require('./load-app');

function start() {
  const get = loadApp(), wb = XLSX.utils.book_new();
  const blatt = (n, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n);
  blatt('P', [['Standort', 'Gebäude', 'Raum', 'Raum', 'Bezeichnung', 'Nachname', 'Vorname', 'Org-Einheit', 'Extra'],
    ['A', 'A_AA', 'AA 0001, Büroraum', 'AA 0001', 'Büroraum', 'Ahorn', 'Kim', 'FAK', 'x1'],
    ['A', 'A_AA', 'AA 0001, Büroraum', 'AA 0001', 'Büroraum', 'Birke', 'Alex', 'FAK', 'x2'],
    ['A', 'A_AA', 'AA 0001, Büroraum', 'AA 0001', 'Büroraum', 'Ahorn', 'Kim', 'FAK', 'doppelt']]);
  blatt('F', [['Titel'], ['Raum-Nr.', 'Raumbezeichnung', 'Org', 'Soll Arbeitsplätze Büro', 'Belegte Anzahl Arbeitsplätze', 'Freie Anzahl Arbeitsplätze'],
    ['AA 0001', 'Büroraum', 'FAK', 2, 2, 0], ['SB -102', 'Projektraum', 'FAK', 1, 0, 1]]);
  const S = get('S');
  const lies = data => { S.raw = get('leseDateien')([{name: 'a.xlsx', data}]); S.raeume = get('baueRaeume')(S.raw); return get('pruefe')(S.raw, S.raeume); };
  lies(new Uint8Array(XLSX.write(wb, {type: 'array', bookType: 'xlsx'})));
  const id = n => get('zuordnungen')().find(z => z.nachname === n).id;
  return {get, S, lies, id, bel: k => { const b = get('planBelegung')().get(k); return [b.belegt, b.frei, b.ueber]; }};
}

test('Umzug ändert beide Räume; Zurücksetzen auf den alten Raum ist keine Änderung', () => {
  const a = start();
  assert.ok(a.get('setzePerson')(a.id('Ahorn'), 'SB-102'));
  assert.deepEqual([a.bel('AA0001'), a.bel('SB-102')], [[1, 1, 0], [1, 0, 0]]);
  a.get('setzePerson')(a.id('Ahorn'), 'AA0001');
  assert.equal(a.get('aenderungen')().length, 0);
});

test('Überbelegung wird ausgewiesen, unbekannte Ziele werden abgelehnt', () => {
  const a = start();
  a.get('setzePerson')(a.id('Ahorn'), 'SB-102'); a.get('setzePerson')(a.id('Birke'), 'SB-102');
  assert.deepEqual(a.bel('SB-102'), [2, 0, 1]);
  assert.equal(a.get('setzePerson')(a.id('Birke'), 'XX9999'), false);
});

test('Neue Person: ohne Nachname nicht möglich, Zurücknehmen entfernt sie', () => {
  const a = start();
  assert.equal(a.get('neuePerson')('  ', 'Kim', ''), null);
  const id = a.get('neuePerson')('Zeder', 'Kim', 'FAK');
  assert.equal(a.get('aenderungen')()[0].art, 'Neu');
  a.get('zuruecknehmen')(id);
  assert.equal(a.get('aenderungen')().length, 0);
});

test('Excel-Ausgabe: erneut eingelesen ergibt sie genau den Planstand, übrige Spalten bleiben erhalten', () => {
  const a = start();
  a.get('setzePerson')(a.id('Ahorn'), 'SB-102');
  a.get('setzePerson')(a.id('Birke'), null);
  a.get('setzePerson')(a.get('neuePerson')('Zeder', 'Kim', 'FAK'), 'AA0001');
  const data = a.get('planDatei')();
  const rows = XLSX.utils.sheet_to_json(XLSX.read(data, {type: 'array'}).Sheets.IuI_Personal, {header: 1});
  assert.deepEqual(rows[1], ['S', 'S_SB', 'SB -102, Projektraum', 'SB -102', 'Projektraum', 'Ahorn', 'Kim', 'FAK', 'x1']);
  a.get('planLeeren')();
  const issues = a.lies(data);
  const wer = k => a.S.raeume.find(r => r.key === k).personen.map(p => p.nachname).join();
  assert.deepEqual([wer('AA0001'), wer('SB-102')], ['Zeder', 'Ahorn']);
  assert.deepEqual([a.bel('AA0001'), a.bel('SB-102')], [[1, 1, 0], [1, 0, 0]]);
  assert.equal(issues.filter(i => i.sev === 'E' && i.thema !== 'Aufbau').length, 0);
  assert.ok(!issues.some(i => /nicht zugeordnet|Abgleich/.test(i.msg + i.thema)));
});
