// Gemeinsame Planung: Maßnahmen der Stellenplanung wirken auf Forecast und Raumbelegung, eine Planungsdatei für beides
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('xlsx');
const {loadApp, plain} = require('./load-app');

const PL = ['Personalnummer', 'Name', 'Vorname', 'Mitarbeiterkreis', 'VZÄ', 'Vertragsart', 'Beginn', 'Vertragsende', 'Ruhestand', 'kw', 'Cluster', 'Organisationseinheit', 'Laborbereich'];
const datei = (name, blaetter) => {
  const wb = XLSX.utils.book_new();
  for (const [n, rows] of Object.entries(blaetter)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n);
  return {name, data: new Uint8Array(XLSX.write(wb, {type: 'array', bookType: 'xlsx'}))};
};
const vertrag = (nr, name, ende, kw = '') => [nr, name, 'Kim', 'WiMi', 1, ende ? 'Zeitvertrag' : 'unbefristet', '01.11.2020', ende, '', kw, 'C', 'Labor A', 'B1'];
/** AA 0001: Ahorn (bis 28.02.2027, kw) und Buche (bis 31.08.2027); AA 0002: ein freier Platz; AA 0003: Eiche unbefristet, zwei Plätze */
function start({personal = true, umgekehrt = false} = {}) {
  const elemente = new Map(), get = loadApp({heute: [2026, 12, 17], elemente});
  const personen = [['AA 0001', 'Ahorn'], ['AA 0001', 'Buche'], ['AA 0003', 'Eiche']].map(([r, n]) => ['AA', `${r}, Büroraum`, 'Büroraum', n, 'Kim', 'FAK']);
  const liste = [vertrag('1', 'Ahorn', '28.02.2027', 'x'), vertrag('2', 'Buche', '31.08.2027'), vertrag('3', 'Eiche', '')];
  if (umgekehrt) { personen.reverse(); liste.reverse(); }
  get('uebernehme')([datei('r.xlsx', {P: [['Gebäude', 'Raum', 'Bezeichnung', 'Nachname', 'Vorname', 'Org-Einheit'], ...personen],
    F: [['Raum-Nr.', 'Raumbezeichnung', 'Soll Arbeitsplätze', 'Belegte', 'Freie'], ['AA 0001', 'Büroraum', 2, 2, 0], ['AA 0002', 'Büroraum', 1, 0, 1], ['AA 0003', 'Büroraum', 2, 1, 1]]}),
    ...(personal ? [datei('p.xlsx', {Personal: [PL, ...liste]})] : [])]);
  const t = (j, m, d) => get('tagNr')(j, m, d), S = get('S'), P = get('SPLAN');
  const row = n => get('PS').recs.find(r => r.name === n).row;
  const plane = it => { const x = {id: P.seq++, vz: 1, ende: null, kw: false, ...it}; P.items.push(x); get('planTouch')(); return x; };
  const id = n => get('zuordnungen')().find(z => z.nachname.startsWith(n)).id;
  const fc = () => get('freiwerdend')(get('raeumeMitPlan')(), S.heute).map(e => [e.p.nachname, get('datumText')(e.ab), e.r.label, e.danach]);
  const bel = tag => Object.fromEntries([...get('planBelegung')(tag).values()].map(b => [b.raum.key, b.belegt]));
  const fcBel = tag => { const r = get('raeumeMitPlan')(); return Object.fromEntries(get('belegungAm')(r, get('freiwerdend')(r, S.heute), tag).map(b => [b.r.key, b.dann])); };
  const zeichne = tab => { S.tab = tab; get('renderAll')(); return s => elemente.get(s)?.innerHTML || ''; };
  return {get, t, S, P, row, plane, id, fc, bel, fcBel, zeichne, elemente};
}

test('Verlängerung verschiebt den Auszug, Entfristung hebt ihn auf; PLAN aus zeigt die eingelesenen Daten', () => {
  const a = start();
  const vorher = [['Ahorn', '01.03.2027', 'AA 0001', 1], ['Buche', '01.09.2027', 'AA 0001', 2]];
  assert.deepEqual(plain(a.fc()), vorher);
  a.plane({type: 'ende', row: a.row('Ahorn'), ende: a.t(2028, 8, 31)});
  a.plane({type: 'ende', row: a.row('Buche'), ende: null});
  assert.deepEqual(plain(a.fc()), [['Ahorn', '01.09.2028', 'AA 0001', 1]]);
  a.get('PS').applyPlan = false;
  assert.deepEqual(plain(a.fc()), vorher);
});

test('Nachbesetzung übernimmt den Raum ab ihrem Beginn, auch nach einem geplanten Umzug', () => {
  const a = start();
  const it = a.plane({type: 'nach', row: a.row('Ahorn'), beginn: a.t(2027, 4, 1), ende: a.t(2029, 3, 31), label: 'Nachbesetzung'});
  for (const [tag, n] of [[a.t(2027, 2, 28), 2], [a.t(2027, 3, 1), 1], [a.t(2027, 4, 1), 2], [a.t(2029, 4, 1), 0]]) assert.deepEqual([a.bel(tag).AA0001, a.fcBel(tag).AA0001], [n, n], String(tag));
  assert.deepEqual(plain(a.fc()).map(x => x[0]), ['Ahorn', 'Buche', 'Nachbesetzung für Kim Ahorn']);
  const e = a.get('freiwerdend')(a.get('raeumeMitPlan')(), a.S.heute)[0];
  assert.deepEqual([e.pl.entfaellt, e.pl.nachAb], [false, a.t(2027, 4, 1)]);
  a.get('setzePerson')(a.id('Ahorn'), 'AA0002');
  assert.equal(a.get('raumDerStelle')(it), 'AA0002');
  assert.equal(a.bel(a.t(2027, 5, 1)).AA0002, 1);
});

test('Neue Stelle: zunächst ohne Raum, nach der Zuweisung belegt sie ihn; Zurücknehmen löst die Zuweisung', () => {
  const a = start();
  const it = a.plane({type: 'neu', kreis: 'WiMi', cluster: 'C', oe: 'Labor A', labor: 'B1', beginn: a.t(2027, 3, 1), label: 'Neue Stelle KI'});
  assert.match(a.zeichne('fc')('#fcBedarf'), /Neue Stelle KI/);
  assert.ok(a.get('setzePerson')('stelle' + it.id, 'AA0002'));
  assert.equal(a.get('setzePerson')('stelle' + it.id, 'XX9999'), false);
  const q = a.zeichne('fc');
  assert.doesNotMatch(q('#fcBedarf'), /Neue Stelle KI/); assert.match(q('#fcZugang'), /Neue Stelle KI/);
  assert.deepEqual([a.bel(a.S.heute).AA0002, a.bel(a.t(2027, 3, 1)).AA0002, a.fcBel(a.t(2027, 3, 1)).AA0002], [0, 1, 1]);
  assert.equal(a.get('aenderungen')().length, 0, 'Stellen sind keine Umzüge');
  a.get('zuruecknehmen')('stelle' + it.id);
  assert.equal(a.get('raumDerStelle')(it), null);
});

test('Forecast und Raumbelegung nennen an jedem Tag dieselbe Belegung', () => {
  const a = start();
  a.plane({type: 'nach', row: a.row('Buche'), beginn: a.t(2027, 8, 1)});
  a.plane({type: 'ende', row: a.row('Ahorn'), ende: a.t(2027, 1, 31)});
  a.get('setzePerson')(a.id('Eiche'), 'AA0001');
  a.get('setzePerson')(a.get('neuePerson')('Zeder', 'Kim', 'FAK'), 'AA0003');
  for (let d = a.S.heute + 1; d < a.S.heute + 400; d += 9) assert.deepEqual(plain(a.fcBel(d)), plain(a.bel(d)), String(d));
});

test('Planungsdatei: Stellen, Räume und Umzüge überstehen Speichern und Laden, auch mit neu geordneten Tabellen', () => {
  const a = start();
  a.plane({type: 'nach', row: a.row('Ahorn'), beginn: a.t(2027, 4, 1), raum: 'AA0003'});
  a.plane({type: 'ende', row: a.row('Buche'), ende: a.t(2030, 8, 31)});
  a.get('setzePerson')(a.id('Eiche'), 'AA0002');
  a.get('setzePerson')(a.get('neuePerson')('Zeder', 'Kim', 'FAK'), 'AA0003');
  assert.equal(a.get('planDirty')(), true);
  const json = JSON.stringify(a.get('planToJson')()), b = start({umgekehrt: true}), res = b.get('planFromJson')(JSON.parse(json));
  assert.deepEqual(plain(res.skipped), []);
  Object.assign(b.P, {items: res.items}); Object.assign(b.get('PLAN'), res.raeume); b.get('planTouch')();
  for (const d of [a.S.heute, a.t(2027, 5, 1), a.t(2031, 1, 1)]) assert.deepEqual(plain(b.bel(d)), plain(a.bel(d)));
  assert.deepEqual(plain(b.fc()), plain(a.fc()));
});

test('Laden: alte Datei der Personalplanung, unbekannte Räume und fehlende Tabellen werden gemeldet statt verfälscht', () => {
  const a = start(), alt = {format: 'Personalplanung IuI – Planung', version: 2, name: 'Alt', items: [{type: 'ende', ende: '2030-08-31', ref: {pnr: '2', name: 'Buche', vorname: 'Kim'}}]};
  const res = a.get('planFromJson')(alt);
  assert.deepEqual([res.items.length, res.skipped.length, res.raeume.ziele.size], [1, 0, 0]);
  const neu = {...alt, format: 'Fakultätsmanagement IuI – Planung', version: 3, items: [{...alt.items[0], type: 'nach', beginn: '2027-09-01', ende: null, raum: 'XX9999'}],
    raeume: {umzuege: [{nachname: 'Eiche', vorname: 'Kim', von: 'AA0003', nach: 'XX9999'}, {nachname: 'Fehlt', vorname: 'Kim', von: 'AA0003', nach: 'AA0002'}, {nachname: 'Buche', vorname: 'Kim', von: 'AA0002', nach: 'AA0001'}], neu: []}};
  const r2 = a.get('planFromJson')(neu);
  assert.deepEqual([r2.items.length, 'raum' in r2.items[0], r2.raeume.ziele.size, r2.skipped.length], [1, false, 0, 4]);
  const b = start({personal: false}), r3 = b.get('planFromJson')({...neu, raeume: {umzuege: [{nachname: 'Eiche', vorname: 'Kim', von: 'AA0003', nach: 'AA0002'}]}});
  assert.deepEqual([r3.items.length, r3.raeume.ziele.size, r3.skipped.length], [0, 1, 1]);
});

test('Nur Raumplanung geladen: Umzüge gelten als Planung und lassen sich speichern', () => {
  const a = start({personal: false});
  a.get('setzePerson')(a.id('Eiche'), 'AA0002');
  assert.ok(a.get('planDirty')() && a.get('planAktiv')());
  assert.deepEqual(plain(a.get('planToJson')().raeume.umzuege), [{nachname: 'Eiche', vorname: 'Kim', von: 'AA0003', nach: 'AA0002'}]);
  a.zeichne('plan');
  a.get('planLeeren')();
  assert.equal(a.get('planDirty')(), false);
});

test('Excel-Ausgabe: geplante Stellen stehen nur im eigenen Blatt, die Raumtabelle behält den heutigen Stand', () => {
  const a = start();
  a.plane({type: 'nach', row: a.row('Ahorn'), beginn: a.t(2027, 4, 1)});
  const wb = XLSX.read(a.get('planDatei')(), {type: 'array'}), zeilen = n => XLSX.utils.sheet_to_json(wb.Sheets[n], {header: 1});
  assert.equal(zeilen('IuI_Personal').length, 4);
  assert.deepEqual(zeilen('Geplante Stellen')[2], ['Nachbesetzung für Kim Ahorn', 'Labor A', '01.04.2027', 'unbefristet', 'AA 0001']);
  const roh = a.get('leseDateien')([{name: 'x.xlsx', data: a.get('planDatei')()}]);
  assert.deepEqual(plain(roh.unbekannt), []);
});
