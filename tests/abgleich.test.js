// Blattabgleich: Angaben, die auf mehreren Blättern stehen
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('xlsx');
const {loadApp, plain} = require('./load-app');

const I = 'FAK IuI', FAK = 'Fakultät Ingenieurwissenschaften und Informatik';
/** Vier Blätter mit je einem Büro (AA 0001) und einem Labor (SB 0002); alle Angaben stimmen überein, wenn nichts geändert wird */
function lade(o = {}) {
  const buero = {pe: 'Büroraum', fp: 'Büroraum', fl: 'Büroraum', fb: 'Büroraum', ...o.bez}, get = loadApp(), wb = XLSX.utils.book_new();
  const blaetter = {
    V: [['building_name', 'room_name', 'room_type_name', 'room_number_of_seats', 'room_base_area'], [o.vlGeb || 'SB', 'SB0002', o.typ || 'Labor', 10, o.vlFl ?? 50]],
    P: [['Standort', 'Gebäude', 'Raum', 'Raum', 'Bezeichnung', 'Nachname', 'Vorname', 'Org-Einheit'], ['A', 'A_AA', `AA 0001, ${buero.pe}`, o.raum2 || 'AA 0001', buero.pe, 'Ahorn', 'Kim', FAK]],
    F: [['Raum-Nr.', 'Raumbezeichnung', 'Aktuelle Org.-Zuordnung', 'Soll Arbeitsplätze', 'Belegte', 'Freie'], ['AA 0001', buero.fp, I, 2, 1, 1]],
    L: [['Raum-Nr.', 'Raumbez.', 'Raumnutzung durch', 'DIN 277-1', 'Anteilige Nutzungsfläche [m²]', 'Laborbereich', 'Labor'], ['AA 0001', buero.fl, I, 'NUF 2', 20, '', ''], ['SB 0002', 'Labor', I, 'NUF 3', o.flFl ?? 50, o.bereich || 'B1', 'L1']],
    B: [['Geb.', 'Raum', 'Raumbezeichnung', 'Nutzungsart', 'DIN 277 - Flächengliederung', 'Rechtsverhältnis', 'Forschungsfläche drittmittelfinanziert', 'Org.-Zuordnung', 'Anteil Raumfläche [m²]', 'Summe Raumfläche [m²]', 'Laborbereich', 'Labor'],
      ['AA', 'AA 0001', buero.fb, 'Eigennutzung', 'NUF 2', 'Eigentum', 'Nein', I, 20, 20, '', ''], ['SB', 'SB 0002', 'Labor', 'Eigennutzung', o.din || 'NUF 3', 'Eigentum', 'Nein', I, 50, 50, 'B1', 'L1']]
  };
  for (const [n, rows] of Object.entries(blaetter)) if (!(o.ohne || []).includes(n)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n);
  const raw = get('leseDateien')([{name: 'a.xlsx', data: new Uint8Array(XLSX.write(wb, {type: 'array', bookType: 'xlsx'}))}]), raeume = get('baueRaeume')(raw);
  const befunde = plain(get('pruefe')(raw, raeume)).filter(i => i.thema === 'Blattabgleich'), {paare} = get('gleicheAb')(raw, raeume);
  return {befunde, paare: plain(paare), paar: (id, a, b) => plain(paare.find(p => p.id === id && p.a === a && p.b === b))};
}

test('Übereinstimmende Blätter: keine Abweichung, jede mehrfach vorhandene Angabe wird verglichen', () => {
  const d = lade();
  assert.deepEqual(d.befunde, []);
  assert.ok(d.paare.every(p => p.abweichend === 0));
  assert.deepEqual([...new Set(d.paare.map(p => p.id))], ['raum', 'org', 'bez', 'typ', 'flaeche', 'din', 'laborbereich', 'labor', 'belegt']);
  assert.equal(d.paare.filter(p => p.id === 'bez').length, 6, 'vier Blätter ergeben sechs Paare');
});

test('Bezeichnung: ein Befund je Raum mit allen Werten und Zeilen, gezählt je Blattpaar', () => {
  const d = lade({bez: {fb: 'Physiklabor'}});
  assert.equal(d.befunde.length, 1);
  assert.match(d.befunde[0].msg, /„Büroraum“ \(P, Zeile 2\) – „Büroraum“ \(F, Zeile 2\).*„Physiklabor“ \(B, Zeile 2\)/);
  assert.equal(d.befunde[0].abgl, 'bez');
  assert.deepEqual([d.paar('bez', 'P', 'F').abweichend, d.paar('bez', 'F', 'B').abweichend], [0, 1]);
});

test('Fläche: über 1 m² Warnung, kleine Abweichung Hinweis, Rundung und fehlender Wert kein Befund', () => {
  const sev = o => lade(o).befunde.map(b => b.sev).join('');
  assert.equal(sev({vlFl: 55}), 'W');
  assert.equal(sev({vlFl: 50.05}), 'I');
  assert.equal(sev({vlFl: 50.004}), '');
  const d = lade({vlFl: 0});
  assert.deepEqual(d.befunde, []);
  assert.equal(d.paar('flaeche', 'V', 'B').offen, 1);
  assert.match(lade({flFl: 45}).befunde[0].msg, /45,00 m² hier, 50,00 m² \(Anteil der Fakultät\).*\(verwendet\).*Unterschied 5,00/);
});

test('Nur Vorlesungsräume und ältere Flächenliste: Fläche und Raumtyp werden dagegen verglichen', () => {
  const d = lade({ohne: ['B'], vlFl: 60, typ: 'Hörsaal'});
  assert.deepEqual(d.befunde.map(b => b.abgl).sort(), ['flaeche', 'typ']);
});

test('Raumtyp, DIN-Gruppe und Laborbereich; Sonderräume sind nicht vergleichbar', () => {
  assert.deepEqual(lade({din: 'VF'}).befunde.map(b => b.abgl).sort(), ['din', 'typ']);
  assert.deepEqual(lade({bereich: 'B2'}).befunde.map(b => b.abgl), ['laborbereich']);
  assert.equal(lade({typ: 'Sonderräume'}).paar('typ', 'V', 'B').offen, 1);
});

test('Widersprüche innerhalb einer Zeile: zweite Raumspalte und Gebäude', () => {
  assert.match(lade({raum2: 'AA 0009'}).befunde[0].msg, /Raumspalten widersprechen sich/);
  assert.match(lade({vlGeb: 'AA'}).befunde[0].msg, /Gebäude „AA“ passt nicht/);
});
