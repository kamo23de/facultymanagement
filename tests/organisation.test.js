// Organisationsstruktur (Laborbereich, Labor) und sortierbare Listen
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

test('Gruppierung: gleichnamige Labore verschiedener Bereiche bleiben getrennt, ohne Zuordnung am Ende', () => {
  const {get, S, issues} = lade(ZEILEN);
  const g = t => plain(get('nachOrg')(S.raeume, t).map(x => [x.pfad.join('/'), x.raeume, x.flaeche]));
  assert.deepEqual(g(0), [['Bereich 1', 2, 120], ['Bereich 2', 1, 9], ['', 1, 0]]);
  assert.deepEqual(g(1), [['Bereich 1/Optik', 1, 100], ['Bereich 1/Physik', 1, 20], ['Bereich 2/Physik', 1, 9], ['/', 1, 0]]);
  assert.ok(issues.some(i => i.sev === 'I' && /„Physik“ kommt in mehreren/.test(i.msg)));
  assert.ok(issues.some(i => i.sev === 'I' && /1 Räume der Nutzungsart Labor sind keiner Einheit zugeordnet: AA 0003/.test(i.msg)));
});

test('Filter: Einheit wählen, auch „ohne Zuordnung“; höhere Ebene setzt die darunter zurück', () => {
  const {get, S} = lade(ZEILEN), wer = () => plain(S.raeume.filter(r => get('passtOrg')(r, S.org.wahl)).map(r => r.key));
  get('waehleOrg')(['Bereich 1']);
  assert.equal(S.org.ebene, 'labor');
  assert.deepEqual(wer(), ['AA0010', 'SB0002']);
  get('waehleOrgEbene')('labor', 'Physik');
  assert.deepEqual(wer(), ['SB0002']);
  get('waehleOrgEbene')('laborbereich', get('OHNE'));
  assert.deepEqual(wer(), ['AA0003']);
});

test('Datenprüfung: Labor ohne Laborbereich und abweichende Schreibweise', () => {
  const {issues} = lade([['AA 0001', 'x', 'NUF 3', 9, '', 'Physik'], ['AA 0002', 'x', 'NUF 3', 9, 'Bereich 1', 'Optik'], ['AA 0003', 'x', 'NUF 3', 9, 'Bereich-1', 'Optik']]);
  assert.ok(issues.some(i => i.sev === 'W' && /Labor „Physik“ ohne Angabe zu Laborbereich/.test(i.msg)));
  assert.ok(issues.some(i => i.sev === 'W' && /„Bereich-1“ ist anderswo „Bereich 1“/.test(i.msg)));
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
