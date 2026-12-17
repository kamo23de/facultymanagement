// Einheiten der Räume (aus den Personen der Personalliste) und sortierbare Listen
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('xlsx');
const {loadApp, plain} = require('./load-app');

function lade(zeilen) {
  const get = loadApp(), wb = XLSX.utils.book_new(), S = get('S');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Raum-Nr.', 'Raumbez.', 'DIN 277-1', 'Anteilige Nutzungsfläche [m²]', 'Laborbereich', 'Labor'], ...zeilen]), 'Alle');
  S.raw = get('leseDateien')([{name: 'a.xlsx', data: new Uint8Array(XLSX.write(wb, {type: 'array', bookType: 'xlsx'}))}]);
  S.raeume = get('baueRaeume')(S.raw);
  return {get, S, issues: get('pruefe')(S.raw, S.raeume)};
}
const ZEILEN = [['SB 0002', 'Labor A', 'NUF 3', 20, 'Bereich 1', 'Physik'], ['AA 0010', 'Labor B', 'NUF 3', 100, 'Bereich 1', 'Optik'],
  ['AA -120', 'Labor C', 'NUF 3', 9, 'Bereich 2', 'Physik'], ['AA 0003', 'Labor D', 'NUF 3', 0, '', '']];

const PL = ['Personalnummer', 'Name', 'Vorname', 'Mitarbeiterkreis', 'VZÄ', 'Vertragsart', 'Beginn', 'Vertragsende', 'Cluster', 'Organisationseinheit', 'Laborbereich'];
/** Beide Tabellen. AA 0001: Ahorn und Buche aus zwei Bereichen; AA 0002: Zeder fehlt in der Personalliste; SB 0003: Labor ohne Person */
function ladeBeide({liste = true} = {}) {
  const elemente = new Map(), get = loadApp({heute: [2026, 12, 17], elemente});
  const datei = (name, blaetter) => { const wb = XLSX.utils.book_new(); for (const [n, rows] of Object.entries(blaetter)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n); return {name, data: new Uint8Array(XLSX.write(wb, {type: 'array', bookType: 'xlsx'}))}; };
  const sitzt = (raum, n) => ['AA', `${raum}, Büroraum`, 'Büroraum', n, 'Kim', 'Einheit laut Raumtabelle'], vertrag = (nr, n, oe, b) => [nr, n, 'Kim', 'WiMi', 1, 'unbefristet', '01.01.2020', '', 'C1', oe, b];
  get('uebernehme')([datei('r.xlsx', {P: [['Gebäude', 'Raum', 'Bezeichnung', 'Nachname', 'Vorname', 'Org-Einheit'], sitzt('AA 0001', 'Ahorn'), sitzt('AA 0001', 'Buche'), sitzt('AA 0002', 'Zeder')],
    F: [['Raum-Nr.', 'Raumbezeichnung', 'Soll Arbeitsplätze', 'Belegte', 'Freie'], ['AA 0001', 'Büroraum', 3, 2, 1], ['AA 0002', 'Büroraum', 1, 1, 0]],
    L: [['Raum-Nr.', 'Raumbez.', 'Anteilige Nutzungsfläche [m²]', 'Laborbereich', 'Labor'], ['AA 0001', 'Büroraum', 30, 'Bereich laut Flächenliste', 'Labor laut Flächenliste'], ['AA 0002', 'Büroraum', 10, '', ''], ['SB 0003', 'Labor', 50, 'Bereich laut Flächenliste', '']]}),
    ...(liste ? [datei('p.xlsx', {Personal: [PL, vertrag('1', 'Ahorn', 'OE 2', 'B2'), vertrag('2', 'Buche', 'OE 1', 'B1')]})] : [])]);
  const S = get('S'), html = tab => { S.tab = tab; get('renderAll')(); return [...elemente.values()].map(e => e.innerHTML || '').join('\n'); };
  return {get, S, html, raum: k => S.raeume.find(r => r.key === k)};
}

test('Einheiten eines Raums folgen allein aus seinen Personen, auch mehrere', () => {
  const {get, raum} = ladeBeide(), e = (k, ebene) => plain(get('raumEinheiten')(raum(k), ebene));
  assert.deepEqual([e('AA0001', 'cluster'), e('AA0001', 'laborbereich'), e('AA0001', 'oe')], [['C1'], ['B1', 'B2'], ['OE 1', 'OE 2']]);
  assert.deepEqual([e('AA0002', 'oe'), e('SB0003', 'laborbereich')], [[], []], 'ohne Person der Personalliste keine Einheit');
});

test('Angaben zur Einheit aus der Raumplanungstabelle erscheinen in keiner Ansicht, Ausgabe oder Prüfung', () => {
  for (const liste of [true, false]) {
    const {get, S, html} = ladeBeide({liste});
    for (const t of ['check', 'campus', 'geb', 'org', 'frei', 'fc', 'plan']) assert.doesNotMatch(html(t), /laut (Flächenliste|Raumtabelle)/, t);
    assert.doesNotMatch(get('freiCsv')() + JSON.stringify(S.issues) + JSON.stringify(get('zuordnungen')()), /laut (Flächenliste|Raumtabelle)/);
  }
});

test('Organisation: Liste einer Einheit zeigt Anteil, Gesamtfläche, vorhandene und genutzte Arbeitsplätze des Raums', () => {
  const {S, html} = ladeBeide(), zeile = (wahl, raum) => {
    S.nutz.wahl = wahl;
    const l = html('org').match(new RegExp(`<tr[^>]*data-raum="${raum}".*?</tr>`, 's'))[0];
    return [...l.matchAll(/<td[^>]*>(.*?)<\/td>/gs)].slice(-4).map(m => m[1].replace(/\u00a0/g, ' '));
  };
  assert.deepEqual(zeile('B1', 'AA0001'), ['10 m²', '30 m²', '3', '2']);
  assert.deepEqual(zeile('Räume ohne Personen und Arbeitsplätze', 'SB0003').slice(1), ['50 m²', '–', '–']);
});

test('Organisation: alle Räume kommen vor, die Summe ist die Gesamtfläche; Suche findet die Einheit', () => {
  const {get, S, html} = ladeBeide();
  const seite = html('org');
  for (const t of ['B1', 'B2', 'Person nicht in der Personalliste', 'freie Arbeitsplätze', 'Räume ohne Personen und Arbeitsplätze']) assert.ok(seite.includes(t), t);
  S.frei.suche = 'oe 2';
  assert.deepEqual(plain(get('freieRaeume')().map(r => r.key)), ['AA0001']);
  assert.match(get('freiCsv')(), /B1, B2/);
  assert.ok(S.issues.some(i => i.thema === 'Organisation' && /2 von 3 Räumen sind keiner Einheit zugeordnet/.test(i.msg)));
});

test('Sortieren: auf, ab, Ausgangsreihenfolge; Zahlen als Zahlen, leere Werte immer am Ende', () => {
  const {get, S} = lade(ZEILEN), f = () => plain(get('sortiereRaeume')('t', S.raeume).map(r => r.flaeche));
  const anfang = f();
  get('sortKlick')('t:flaeche'); assert.deepEqual(f(), [9, 20, 100, null]);
  get('sortKlick')('t:flaeche'); assert.deepEqual(f(), [100, 20, 9, null]);
  get('sortKlick')('t:flaeche'); assert.deepEqual(f(), anfang);
});

test('Sortieren nach Raum folgt Gebäude, Etage, Nummer; Überschriften sind als sortierbar ausgezeichnet', () => {
  const {get, S} = lade(ZEILEN);
  get('sortKlick')('t:raum');
  assert.deepEqual(plain(get('sortiereRaeume')('t', [...S.raeume].reverse()).map(r => r.key)), ['AA-120', 'AA0003', 'AA0010', 'SB0002']);
  const html = get('raumTabelle')('t', S.raeume);
  assert.match(html, /data-sort="t:raum"[^>]*aria-sort="ascending"/);
  assert.equal(html.match(/<th[ >]/g).length, html.match(/<th[^>]*data-sort/g).length);
});
