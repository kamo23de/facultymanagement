// Personalliste: Einlesen, Zuordnung der Personen, Nutzung je Einheit, Prüfung und Forecast
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const {loadApp, plain, root} = require('./load-app');

const PE = ['Gebäude', 'Raum', 'Bezeichnung', 'Nachname', 'Vorname', 'Org-Einheit'], FP = ['Raum-Nr.', 'Raumbezeichnung', 'Soll Arbeitsplätze', 'Belegte', 'Freie'];
const PL = ['Personalnummer', 'Name', 'Vorname', 'Mitarbeiterkreis', 'VZÄ', 'TrfGr', 'Vertragsart', 'Beginn', 'Vertragsende', 'Ruhestand', 'ruht bis', 'Ruheanteil', 'Vertretung für', 'kw', 'Cluster', 'Organisationseinheit', 'Laborbereich'];
const person = (nr, name, vorname, o = {}) => PL.map(k => ({Personalnummer: nr, Name: name, Vorname: vorname, Mitarbeiterkreis: 'WiMi', 'VZÄ': 1, TrfGr: 'GEHEIM', Vertragsart: 'Zeitvertrag', Beginn: '01.11.2026', Cluster: 'C', Organisationseinheit: 'OE1', Laborbereich: 'B1', ...o})[k] ?? null);
const datei = (name, blaetter) => {
  const wb = XLSX.utils.book_new();
  for (const [n, rows] of Object.entries(blaetter)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n);
  return {name, data: new Uint8Array(XLSX.write(wb, {type: 'array', bookType: 'xlsx'}))};
};
/** raeume: [Raum, Soll, belegt], personen: [Raum, Nachname, Vorname], flaechen: [Raum, m², Laborbereich] */
function lade({raeume = [], personen = [], liste = [], flaechen = []}) {
  const get = loadApp(), heute = get('tagNr')(2026, 12, 17);
  const dateien = [datei('r.xlsx', {P: [PE, ...personen.map(([r, n, v]) => [r.slice(0, 2), `${r}, Büroraum`, 'Büroraum', n, v, 'FAK'])], F: [FP, ...raeume.map(([r, s, b]) => [r, 'Büroraum', s, b, s - b])],
    L: [['Raum-Nr.', 'Anteilige Nutzungsfläche [m²]', 'Laborbereich'], ...flaechen]}), datei('p.xlsx', {Personal: [PL, ...liste], Studierende: [['Studiengang', 'Anzahl'], ['X', 1]]})];
  const raw = get('leseDateien')(dateien), rs = get('baueRaeume')(raw), personal = get('lesePersonal')(raw, heute), abgl = get('verknuepfe')(rs, personal);
  const issues = plain(get('pruefe')(raw, rs, {personal, abgl, heute}));
  return {get, raw, rs, personal, abgl, heute, issues, hat: (sev, re) => issues.some(i => i.sev === sev && re.test(i.msg)), events: get('freiwerdend')(rs, heute), tag: get('tagNr')};
}

test('Datum: Excel-Zahl, deutsche und ISO-Schreibweise; offen = null, unlesbar = NaN', () => {
  const get = loadApp(), d = get('datum'), t = get('datumText');
  assert.equal(t(d(XLSX.SSF.parse_date_code(46437) && 46437)), '19.02.2027');
  assert.equal(t(d('28.2.2027')), '28.02.2027'); assert.equal(t(d('2027-02-28')), '28.02.2027');
  for (const v of [null, '', '-', 'unbefristet', '31.12.2999', 2958465]) assert.equal(d(v), null);
  for (const v of ['bald', '31.02.2027', 0]) assert.ok(Number.isNaN(d(v)), String(v));
  const s = get('semesterName'), n = get('semesterNr'), tag = get('tagNr');
  assert.deepEqual([tag(2027, 2, 28), tag(2027, 3, 1), tag(2027, 9, 1)].map(x => s(n(x))), ['WS 2026/27', 'SS 2027', 'WS 2027/28']);
  assert.equal(t(get('semesterEnde')(n(tag(2027, 9, 1)))), '29.02.2028');
});

test('Einlesen: nur benötigte Spalten bleiben im Speicher, weitere Blätter stören nicht', () => {
  const d = lade({liste: [person('1', 'Ahorn', 'Kim')]});
  assert.equal(d.raw.blaetter.pl.zeilen.length, 1);
  assert.ok(!JSON.stringify(d.raw).includes('GEHEIM'));
  assert.deepEqual(plain(d.raw.unbekannt), []);
});

test('Zuordnung: genau, Umlaut, zweiter Vorname, Doppelname; mehrdeutig und fehlend bleiben offen', () => {
  const d = lade({personen: [['AA 0001', 'Müller', 'Eva'], ['AA 0001', 'Buche', 'Toni'], ['AA 0002', 'Eiche', 'Kim'], ['AA 0002', 'Linde', 'Luca'], ['AA 0003', 'Zeder', 'Mika'], ['AA 0003', 'Ahorn', 'Kim']],
    liste: [person('1', 'Mueller', 'Eva'), person('2', 'Buche', 'Toni Maria'), person('3', 'Eiche-Tanne', 'Kim'), person('4', 'Linde', 'Luca'), person('5', 'Linde', 'Luca'), person('6', 'Ahorn', 'Kim')]});
  const n = k => plain(d.abgl[k]).map(x => x.p.nachname);
  assert.deepEqual([n('genau'), n('aehnlich'), n('mehrdeutig'), n('fehlt')], [['Müller', 'Ahorn'], ['Buche', 'Eiche'], ['Linde'], ['Zeder']]);
  assert.ok(d.hat('I', /Andere Schreibweise: „Müller/)); assert.ok(d.hat('W', /Name weicht ab: „Eiche/)); assert.ok(d.hat('W', /Zeder.*nicht in der Personalliste/)); assert.ok(d.hat('W', /Linde.*mehreren/));
});

test('Ende der Nutzung: früheres Datum gilt, Folgevertrag verlängert, kw und Vertretung entfallen', () => {
  const d = lade({raeume: [['AA 0001', 3, 3], ['AA 0002', 1, 1]], personen: [['AA 0001', 'Ahorn', 'Kim'], ['AA 0001', 'Buche', 'Kim'], ['AA 0001', 'Eiche', 'Kim'], ['AA 0002', 'Linde', 'Kim']],
    liste: [person('1', 'Ahorn', 'Kim', {Vertragsende: '28.02.2027', Ruhestand: '31.08.2050', kw: 'x'}), person('2', 'Buche', 'Kim', {Vertragsart: 'unbefristet', Ruhestand: '31.08.2028'}),
      person('3', 'Eiche', 'Kim', {Vertragsende: '31.08.2027'}), person('3', 'Eiche', 'Kim', {Beginn: '01.09.2027', Vertragsende: '31.08.2029', 'Vertretung für': '1'}), person('4', 'Linde', 'Kim', {Vertragsart: 'unbefristet'})]});
  const dt = d.get('datumText');
  assert.deepEqual(plain(d.events.map(e => [e.p.nachname, dt(e.ab), e.pl.grund, e.pl.entfaellt, e.danach, e.leer])), [
    ['Ahorn', '01.03.2027', 'Vertragsende', true, 1, false], ['Buche', '01.09.2028', 'Ruhestand', false, 2, false], ['Eiche', '01.09.2029', 'Vertragsende', true, 3, true]]);
  const am = (j, m, t) => plain(d.get('belegungAm')(d.rs, d.events, d.tag(j, m, t))).map(b => [b.freiDann, b.leerDann]);
  assert.deepEqual(am(2027, 2, 28), [[0, false], [0, false]], 'am letzten Vertragstag noch belegt');
  assert.deepEqual(am(2027, 3, 1), [[1, false], [0, false]]);
  assert.deepEqual(am(2030, 1, 1), [[3, true], [0, false]]);
});

test('Belegte, aber nicht benannte Plätze bleiben belegt; Personen ohne bekanntes Ende auch', () => {
  const d = lade({raeume: [['AA 0001', 3, 2]], personen: [['AA 0001', 'Ahorn', 'Kim']], liste: [person('1', 'Ahorn', 'Kim', {Vertragsende: '28.02.2027'})]});
  assert.deepEqual([d.events[0].danach, d.events[0].leer], [2, false]);
});

test('Nutzung je Einheit: Fläche anteilig je Arbeitsplatz, Summe bleibt die Raumfläche', () => {
  const d = lade({raeume: [['AA 0001', 4, 3]], flaechen: [['AA 0001', 40, 'B1']], personen: [['AA 0001', 'Ahorn', 'Kim'], ['AA 0001', 'Buche', 'Kim'], ['AA 0001', 'Zeder', 'Kim']], liste: [person('1', 'Ahorn', 'Kim'), person('2', 'Buche', 'Kim', {Laborbereich: 'B2'})]});
  const p = plain(d.get('platzNutzung')(d.rs));
  assert.deepEqual(p.map(x => [x.art, x.flaeche]), [['person', 10], ['person', 10], ['ohneDaten', 10], ['frei', 10]]);
  assert.ok(d.hat('I', /mehreren Laborbereichen.*B1, B2/));
});

test('Prüfung der Personendaten', () => {
  const d = lade({raeume: [['AA 0001', 4, 4]], flaechen: [['AA 0001', 40, 'B9']], personen: ['Ahorn', 'Buche', 'Eiche', 'Linde'].map(n => ['AA 0001', n, 'Kim']), liste: [
    person('01', 'Ahorn', 'Kim', {Vertragsende: '30.11.2026'}), person('2', 'Buche', 'Kim', {Beginn: '01.03.2027', Vertragsende: '28.02.2029'}), person('3', 'Eiche', 'Kim', {Vertragsende: 'bald', Laborbereich: 'b1'}),
    person('1', 'Fichte', 'Kim', {Vertragsende: '01.01.2026', 'Vertretung für': '99', Organisationseinheit: ''}), person(null, 'Ulme', 'Kim', {Vertragsende: '28.02.2029'}), person('5', 'Linde', 'Kim', {Vertragsende: '28.02.2029', 'ruht bis': '31.08.2027'})]});
  for (const [s, re] of [['W', /Ahorn, Kim belegt den Raum, die Beschäftigung endete am 30\.11\.2026/], ['I', /Buche.*beginnt erst am 01\.03\.2027/], ['W', /Fichte.*Organisationseinheit/], ['W', /Ulme, Kim \(WiMi\) hat keinen Raum/],
    ['W', /„b1“ ist anderswo „B1“/], ['I', /Linde.*ruht bis 31\.08\.2027/]]) assert.ok(d.hat(s, re), String(re));
  assert.ok(!d.issues.some(i => i.msg.includes('B9')), 'der Laborbereich der Flächenliste zählt nicht');
  assert.ok(!d.issues.some(i => i.sev === 'E' && i.thema === 'Personalliste'), 'Fehler der Liste selbst meldet nur die Prüfung im Bereich Personal');
  assert.ok(!d.hat('W', /Fichte, Kim.*hat keinen Raum/), 'ausgeschiedene Personen brauchen keinen Raum');
});

test('Dateien nacheinander laden: ergänzt andere Blätter, ersetzt gleiche', () => {
  const get = loadApp(), r = datei('r.xlsx', {F: [FP, ['AA 0001', 'Büroraum', 1, 0, 1]]}), p1 = datei('p1.xlsx', {Personal: [PL, person('1', 'Ahorn', 'Kim')]}), p2 = datei('p2.xlsx', {Personal: [PL, person('2', 'Buche', 'Kim')]});
  const namen = (a, n) => { const l = get('ergaenze')(a, n); return l && plain(l.map(d => d.name)); };
  assert.deepEqual(namen([r], [p1]), ['p1.xlsx', 'r.xlsx']);
  assert.deepEqual(namen([r, p1], [p2]), ['p2.xlsx', 'r.xlsx']);
  assert.equal(namen([r], [datei('x.xlsx', {X: [['a'], [1]]})]), null);
});

test('Demodaten: jede Personalprüfung hat ein Beispiel, der Forecast ist gefüllt', () => {
  const get = loadApp(), heute = get('tagNr')(2026, 12, 17), lies = n => ({name: n, data: new Uint8Array(fs.readFileSync(path.join(root, 'testdaten', n)))});
  const raw = get('leseDateien')(['Testdaten_Raumplanung.xlsx', 'Testdaten_Personalliste.xlsx'].map(lies)), rs = get('baueRaeume')(raw), personal = get('lesePersonal')(raw, heute), abgl = get('verknuepfe')(rs, personal);
  const i = plain(get('pruefe')(raw, rs, {personal, abgl, heute}));
  assert.deepEqual([...new Set(i.filter(x => x.thema === 'Personalliste').map(x => x.sev))], ['W']);
  assert.ok(abgl.fehlt.length && abgl.aehnlich.length && get('freiwerdend')(rs, heute).length > 20);
  assert.deepEqual(plain(get('personalPaare')(raw, rs, personal, abgl, heute).map(x => x.id)), ['person', 'person', 'professur']);
  assert.deepEqual([...new Set(i.filter(x => x.thema === 'Abgleich Professur').map(x => x.sev))].sort(), ['I', 'W']);
});

test('Detailkarte einer Person: Raum laut Raumtabelle, geplanter Umzug, ohne Raum ein Hinweis', () => {
  const elemente = new Map(), get = loadApp({heute: [2026, 12, 17], elemente}), lies = n => ({name: n, data: new Uint8Array(fs.readFileSync(path.join(root, 'testdaten', n)))});
  get('uebernehme')(['Testdaten_Raumplanung.xlsx', 'Testdaten_Personalliste.xlsx'].map(lies));
  elemente.set('#pdClose', {focus() {}});   // die Testumgebung kennt kein focus()
  const S = get('S'), PS = get('PS'), karte = row => { get('showPerson')(row); return elemente.get('#pdBody').innerHTML; };
  const pl = S.personal.find(p => p.raeume.length === 1), r = S.raeume.find(x => x.key === pl.raeume[0]), row = pl.vertraege[0].row;
  assert.match(karte(row), new RegExp(`<dt>Raum</dt><dd><a href="#" data-raum="${r.key}">${r.label}</a>`));
  const ziel = S.raeume.find(x => x.soll != null && x !== r), p = r.personen.find(x => x.pl === pl);
  assert.ok(get('setzePerson')(p.id, ziel.key));
  assert.match(karte(row), new RegExp(`Umzug nach <a href="#" data-raum="${ziel.key}">`));
  const ohne = PS.recs.find(x => !S.personal.some(p => p.raeume.length && p.vertraege.some(v => v.row === x.row)));
  assert.match(karte(ohne.row), /<dt>Raum<\/dt><dd>(<span class="note">kein Raum|<span class="note">nicht eindeutig)/);
});
