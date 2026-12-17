// Bereiche je nach geladener Tabelle, gemeinsames Laden, Unabhängigkeit des Kerns
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {loadApp, plain, root} = require('./load-app');
const {analyze} = require('../scripts/modules');

const datei = (ordner, n) => ({name: n, data: new Uint8Array(fs.readFileSync(path.join(root, ordner, n)))});
const RAUM = datei('testdaten', 'Testdaten_Raumplanung.xlsx'), PERSONAL = datei('personalplanung/testdaten', 'Testdaten_Personalplanung.xlsx');
function lade(...dateien) {
  const elemente = new Map(), get = loadApp({heute: [2026, 12, 17], elemente});
  get('uebernehme')(dateien);
  return {get, S: get('S'), html: s => elemente.get(s)?.innerHTML || '', namen: plain(get('bereicheFuer')(get('S').raw).map(b => b.id))};
}

test('Bereiche erscheinen nur, wenn die passende Tabelle geladen ist', () => {
  assert.deepEqual(lade(RAUM, PERSONAL).namen, ['daten', 'raeume', 'personal', 'planung']);
  assert.deepEqual(lade(RAUM).namen, ['daten', 'raeume', 'planung']);
  assert.deepEqual(lade(PERSONAL).namen, ['daten', 'personal']);
});

test('Die Datei der Personalplanung wird erkannt, auch ohne Raumplanung', () => {
  const {get, S, html} = lade(PERSONAL);
  assert.ok(S.personal.length > 100);
  assert.deepEqual(plain(S.raw.uebergangen).includes('Studierende'), true);
  get('showTab')('pers');
  assert.match(html('#psBlaetter'), /Noch nicht ausgewertet: .*Studierende/);
  assert.doesNotMatch(html('#psKpis'), /ohne Raum/);
});

test('Jeder Reiter gehört zu genau einem Bereich und hat Knopf und Abschnitt', () => {
  const html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8'), reiter = plain(loadApp()('BEREICHE').flatMap(b => b.reiter));
  assert.equal(new Set(reiter).size, reiter.length);
  assert.deepEqual([...html.matchAll(/<button data-t="(\w+)"/g)].map(m => m[1]).sort(), [...reiter].sort());
  assert.deepEqual([...html.matchAll(/<section class="view" id="v-(\w+)"/g)].map(m => m[1]).sort(), [...reiter].sort());
});

test('Der Kern hängt von keinem Fachbereich ab', () => {
  const falsch = analyze().mods.filter(m => m.file.startsWith('kern/')).flatMap(m => m.imports.filter(i => i.from.startsWith('../')).map(i => `${m.file} → ${i.from}`));
  assert.deepEqual(falsch, []);
});
