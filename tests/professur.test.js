// Professur: Ebene aus der Personalliste, Abgleich mit der Spalte „Professur“ der Flächenliste
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('xlsx');
const {loadApp, plain} = require('./load-app');

const PL = ['Personalnummer', 'Name', 'Vorname', 'Mitarbeiterkreis', 'VZÄ', 'Vertragsart', 'Beginn', 'Vertragsende', 'Cluster', 'Organisationseinheit', 'Laborbereich', 'Professur'];
/** AA 0001: Ahorn (Professur Optik) und Buche (Professur Physik); AA 0002: Eibe ohne Professur; AA 0003: Zeder fehlt in der Personalliste */
function lade({profPl = true, leer = false, profFl = ['Professur Optik', 'Professur Akustik', 'Professur Gast']} = {}) {
  const elemente = new Map(), get = loadApp({heute: [2026, 12, 17], elemente});
  const datei = (name, blaetter) => { const wb = XLSX.utils.book_new(); for (const [n, rows] of Object.entries(blaetter)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n); return {name, data: new Uint8Array(XLSX.write(wb, {type: 'array', bookType: 'xlsx'}))}; };
  const sitzt = (raum, n) => ['AA', `${raum}, Büroraum`, 'Büroraum', n, 'Kim', 'OE'];
  const vertrag = (nr, n, prof) => [nr, n, 'Kim', 'WiMi', 1, 'unbefristet', '01.01.2020', '', 'C1', 'OE 1', 'B1', leer ? '' : prof].slice(0, profPl ? 12 : 11);
  get('uebernehme')([datei('r.xlsx', {
    P: [['Gebäude', 'Raum', 'Bezeichnung', 'Nachname', 'Vorname', 'Org-Einheit'], sitzt('AA 0001', 'Ahorn'), sitzt('AA 0001', 'Buche'), sitzt('AA 0002', 'Eibe'), sitzt('AA 0003', 'Zeder')],
    F: [['Raum-Nr.', 'Raumbezeichnung', 'Soll Arbeitsplätze', 'Belegte', 'Freie'], ['AA 0001', 'Büroraum', 3, 2, 1], ['AA 0002', 'Büroraum', 1, 1, 0], ['AA 0003', 'Büroraum', 1, 1, 0]],
    L: [['Raum-Nr.', 'Raumbez.', 'Anteilige Nutzungsfläche [m²]', 'Professur'], ['AA 0001', 'Büroraum', 30, profFl[0]], ['AA 0002', 'Büroraum', 10, profFl[1]], ['AA 0003', 'Büroraum', 10, profFl[2]],
      ['SB 0004', 'Labor', 50, 'Professur Optik']]}),
  datei('p.xlsx', {Personal: [PL.slice(0, profPl ? 12 : 11), vertrag('1', 'Ahorn', 'Professur Optik'), vertrag('2', 'Buche', 'Professur Physik'), vertrag('3', 'Eibe', '')]})]);
  const S = get('S'), html = tab => { S.tab = tab; get('renderAll')(); return [...elemente.values()].map(e => e.innerHTML || '').join('\n'); };
  return {get, S, html, elemente, raum: k => S.raeume.find(r => r.key === k)};
}

test('Professur aus der Personalliste ist eine Ebene der Raumnutzung: Organisation, Raumliste, Freie Plätze', () => {
  const {get, S, html, raum} = lade();
  assert.deepEqual(plain(get('raumEinheiten')(raum('AA0001'), 'professur')), ['Professur Optik', 'Professur Physik']);
  assert.deepEqual(plain(get('raumEinheiten')(raum('SB0004'), 'professur')), [], 'die Flächenliste ordnet keine Einheit zu');
  assert.match(html('org'), /data-nuebene="professur"[^>]*>Professuren</);
  S.nutz = {ebene: 'professur', wahl: ''};
  const seite = html('org');
  for (const t of ['Professur Optik', 'Professur Physik', 'ohne Angabe']) assert.ok(seite.includes(t), t);
  assert.match(html('geb'), /<th[^>]*>Professur/);
  assert.match(get('freiCsv')().split('\n')[0], /Organisationseinheit;Professur/);
});

test('Ohne Spalte „Professur“ in der Personalliste entfällt die Ebene, der Abgleich wird als Hinweis gemeldet', () => {
  const {get, S, html} = lade({profPl: false});
  S.nutz = {ebene: 'professur', wahl: ''};
  const seite = html('org');
  assert.doesNotMatch(seite, /Professuren/);
  assert.equal(S.nutz.ebene, 'laborbereich');
  assert.doesNotMatch(get('freiCsv')().split('\n')[0], /Professur/);
  const prof = S.issues.filter(i => i.thema === 'Abgleich Professur');
  assert.deepEqual(plain(prof.map(i => i.sev)), ['I']);
  assert.match(prof[0].msg, /für 4 Räume eine Professur, die Personalliste nennt keine/);
  assert.ok(!S.abgleich.some(p => p.id === 'professur'));
});

test('Spalte „Professur“ vorhanden, aber leer: keine Ebene, kein Abgleich, keine Spalte im Bereich Personal', () => {
  const {get, S, html, elemente} = lade({leer: true});
  assert.doesNotMatch(html('org'), /Professuren/);
  assert.doesNotMatch(get('freiCsv')().split('\n')[0], /Professur/);
  assert.deepEqual(plain(S.issues.filter(i => i.thema === 'Abgleich Professur').map(i => i.sev)), ['I'], 'nur der Hinweis, dass der Abgleich entfällt');
  get('DT').expanded = true; get('renderDetailList')();
  assert.doesNotMatch(elemente.get('#dtLists').innerHTML, /data-k="prof"/);
});

test('Abgleich: Professur der Flächenliste gegen die Personen im Raum, mit Übersichtszeile', () => {
  const {S} = lade({profFl: ['professur optik', 'Professur Akustik', 'Professur Gast']});
  const befunde = plain(S.issues.filter(i => i.thema === 'Abgleich Professur').map(i => [i.sev, i.raum, i.msg]).sort((a, b) => a[1].localeCompare(b[1])));
  assert.deepEqual(befunde, [
    ['I', 'AA 0001', 'Andere Schreibweise: Professur „professur optik“ in der Flächenliste, „Professur Optik“ in der Personalliste.'],
    ['W', 'AA 0002', 'Professur laut Flächenliste „Professur Akustik“; den Personen im Raum ist laut Personalliste keine Professur zugeordnet.']
  ], 'AA 0003 (Person fehlt in der Personalliste) und SB 0004 (ohne Personen) sind nicht vergleichbar');
  assert.deepEqual(plain(S.abgleich.find(p => p.id === 'professur')), {id: 'professur', a: 'L', b: 'Personal', verglichen: 2, gleich: 0, abweichend: 2, offen: 0});
});

test('Abweichende Professur; Räume ohne Eintrag in der Flächenliste werden nicht verglichen', () => {
  const {S, raum} = lade({profFl: ['Professur Akustik', '', '']});
  assert.ok(S.issues.some(i => i.sev === 'W' && i.raum === 'AA 0001' && i.msg === 'Professur laut Flächenliste „Professur Akustik“, laut Personalliste: Professur Optik, Professur Physik.'));
  assert.equal(raum('AA0002').professurFl, undefined);
});

test('Raumfenster nennt Professur der Personen und laut Flächenliste', () => {
  const {get, elemente} = lade();
  elemente.set('#raumDlg', {showModal() {}});
  get('zeigeRaum')('AA0001');
  const t = elemente.get('#rdBody').innerHTML;
  assert.match(t, /<dt>Professur<\/dt><dd>Professur Optik, Professur Physik<\/dd>/);
  assert.match(t, /<dt>Professur laut Flächenliste<\/dt><dd>Professur Optik<\/dd>/);
});

test('Bereich Personal: Spalte „Professur“ in der erweiterten Detailansicht und im CSV, Personenfenster', () => {
  const {get, elemente} = lade(), PS = get('PS'), DT = get('DT');
  const kopf = () => { get('renderDetailList')(); return elemente.get('#dtLists').innerHTML; };
  assert.doesNotMatch(kopf(), /data-k="prof"/);
  DT.expanded = true;
  assert.match(kopf(), /data-k="prof"/);
  const r = PS.recs.find(x => x.name === 'Ahorn');
  assert.equal(r.prof, 'Professur Optik');
  elemente.set('#pdClose', {focus() {}});
  get('showPerson')(r.row);
  assert.match(elemente.get('#pdBody').innerHTML, /<dt>Professur<\/dt><dd>Professur Optik<\/dd>/);
  get('showPerson')(PS.recs.find(x => x.name === 'Eibe').row);
  assert.doesNotMatch(elemente.get('#pdBody').innerHTML, /<dt>Professur<\/dt>/, 'ohne Eintrag keine Zeile');
});
