// Bereiche je nach geladener Tabelle, gemeinsames Laden, Unabhängigkeit des Kerns
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {loadApp, plain, root} = require('./load-app');
const {analyze} = require('../scripts/modules');

const datei = (ordner, n) => ({name: n, data: new Uint8Array(fs.readFileSync(path.join(root, ordner, n)))});
const RAUM = datei('testdaten', 'Testdaten_Raumplanung.xlsx'), PERSONAL = datei('testdaten', 'Testdaten_Personalplanung.xlsx');
function lade(...dateien) {
  const elemente = new Map(), get = loadApp({heute: [2026, 12, 17], elemente});
  get('uebernehme')(dateien);
  return {get, S: get('S'), html: s => elemente.get(s)?.innerHTML || '', elemente, namen: plain(get('bereicheFuer')(get('S').raw).map(b => b.id))};
}

test('Bereiche erscheinen nur, wenn die passende Tabelle geladen ist', () => {
  assert.deepEqual(lade(RAUM, PERSONAL).namen, ['start', 'daten', 'raeume', 'personal', 'lehre', 'freistellung']);
  assert.deepEqual(lade(RAUM).namen, ['start', 'daten', 'raeume']);
  assert.deepEqual(lade(PERSONAL).namen, ['start', 'daten', 'personal', 'lehre', 'freistellung']);
});

test('Die Datei der Personalplanung wird erkannt, auch ohne Raumplanung', () => {
  const {get, S, html} = lade(PERSONAL);
  assert.ok(S.personal.length > 100);
  assert.deepEqual([S.raw.unbekannt.length, get('PS').students.length > 5, get('PS').teaching.length > 0], [0, true, true]);
  get('showTab')('overview');
  assert.match(html('#ovKpis'), /Aktive Verträge/);
  assert.deepEqual(plain(get('BEREICHE').map(b => get('reiterFuer')(b, S.raw))).flat(), ['home', 'pcheck', 'campus', 'geb', 'bil', 'org', 'frei', 'fc', 'plan', 'overview', 'semester', 'ratio', 'detail', 'forecast', 'cap', 'fs', 'lvvo', 'konto']);
});

test('Jeder Reiter gehört zu genau einem Bereich und hat Knopf und Abschnitt', () => {
  const html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8'), reiter = plain(loadApp()('BEREICHE').flatMap(b => b.reiter));
  assert.equal(new Set(reiter).size, reiter.length);
  assert.deepEqual([...html.matchAll(/<button data-t="(\w+)"/g)].map(m => m[1]).sort(), [...reiter].sort());
  assert.deepEqual([...html.matchAll(/<section class="view(?: pp)?" id="v-(\w+)"/g)].map(m => m[1]).sort(), [...reiter].sort());
});

test('Der Kern hängt von keinem Fachbereich ab', () => {
  const falsch = analyze().mods.filter(m => m.file.startsWith('kern/')).flatMap(m => m.imports.filter(i => i.from.startsWith('../')).map(i => `${m.file} → ${i.from}`));
  assert.deepEqual(falsch, []);
});

test('Startseite: aktive Verträge je Mitarbeiterkreis, genutzte Fläche und Gebäude', () => {
  const demo = lade(RAUM, datei('testdaten', 'Testdaten_Personalliste.xlsx')), {get, S, html} = demo;
  assert.equal(S.tab, 'home');
  const v = plain(get('vertraegeJeKreis')()), aktiv = get('PS').recs.filter(r => !r.excluded && get('isActive')(r, get('PS').today));
  assert.ok(aktiv.length > 100, 'Stichtag ist gesetzt');
  assert.deepEqual([v.gesamt, v.kreise.reduce((t, k) => t + k.n, 0)], [aktiv.length, aktiv.length]);
  assert.deepEqual(v.kreise.map(k => k.kreis).sort(), ['LfbA', 'MTV', 'Professur', 'WiMi']);
  // Vermietete und fremde Flächen zählen nicht als genutzt
  const eigen = S.bilanz.filter(z => z.org === 'FAK IuI' && z.form !== 'Vermietung'), f = plain(get('genutzteFlaeche')());
  assert.ok(Math.abs(f.flaeche - eigen.reduce((t, z) => t + z.flaeche, 0)) < 1e-6);
  assert.equal(f.gebaeude, new Set(eigen.map(z => z.geb)).size);
  assert.ok(f.flaeche < S.bilanz.filter(z => z.org === 'FAK IuI').reduce((t, z) => t + z.flaeche, 0));
  assert.match(html('#stKacheln'), /data-bereich="personal"[\s\S]*data-bereich="raeume"[\s\S]*data-bereich="lehre"[\s\S]*data-bereich="freistellung"/);
  // Lehrangebot: Summe der Personalgruppen
  const l = plain(get('lehrangebot')());
  assert.ok(l.sws > 0 && l.teach > 0);
  assert.ok(Math.abs(l.sws - (l.P + l.L + l.W + l.O)) < 0.01);
});
test('Startseite: Ohne die zweite Tabelle nennt die Kachel, was fehlt', () => {
  assert.match(lade(RAUM).html('#stKacheln'), /<h2>Personal<\/h2><p class="note">Die Personalliste ist noch nicht geladen[\s\S]*<h2>Lehrkapazität<\/h2><p class="note">Die Personalliste ist noch nicht geladen/);
  assert.match(lade(PERSONAL).html('#stKacheln'), /Die Raumplanungstabelle ist noch nicht geladen/);
});
test('Startseite: Kachel „Freistellung & LVVO“ mit und ohne die Blätter „Ermäßigungen“ und „Lehre“', () => {
  const mit = lade(PERSONAL), k = plain(mit.get('freistellungUndKonten')());
  assert.ok(k.frei.lvs > 0 && k.frei.personen > 0 && k.konten.n > k.konten.minus);
  assert.ok(Math.abs(k.frei.gruende.reduce((t, g) => t + g[1], 0) - k.frei.lvs) < 0.01);
  const ohne = lade(datei('testdaten', 'Testdaten_Personalliste.xlsx'));
  assert.deepEqual(plain(ohne.get('freistellungUndKonten')()), {frei: null, konten: null});
  assert.match(ohne.html('#stKacheln'), /kein Blatt „Ermäßigungen“ geladen[\s\S]*kein Blatt „Lehre“ geladen/);
});
test('Lehrkapazität und Freistellung & LVVO sind ohne den Schalter „WIP-Bereiche“ sichtbar, das Personenfenster nennt dort die Lehrverpflichtung', () => {
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'src/index.html'), 'utf8'), /data-t="(cap|fs|lvvo|konto)"[^>]*data-wip/);
  const {get, S, html, elemente} = lade(PERSONAL), zeile = get('PS').recs[0].row;
  elemente.set('#pdBody', {innerHTML: ''});
  elemente.set('#pdClose', {focus() {}});
  get('PS').showWip = false;
  for (const t of ['cap', 'fs', 'lvvo', 'konto']) {
    elemente.get('#pdBody').innerHTML = '';
    S.tab = t; get('showPerson')(zeile);
    assert.match(html('#pdBody'), /Lehrverpflichtung \(LVVO\)/, t);
  }
  S.tab = 'detail'; get('showPerson')(zeile);
  assert.doesNotMatch(html('#pdBody'), /Lehrverpflichtung \(LVVO\)/);
});
test('Entladen und erneutes Laden lassen keine Personendaten im Bereich Personal zurück', () => {
  const {get} = lade(RAUM, PERSONAL);
  get('uebernehme')([RAUM]);
  assert.deepEqual(plain(['raw', 'recs', 'students', 'reductions', 'teaching', 'issues'].map(k => get('PS')[k])), [null, [], [], [], [], []]);
});
