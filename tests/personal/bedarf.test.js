// Lehrbedarf nach CNW: Blätter Studiengänge, Studienordnungen und Aufnahme (kern/bedarf.js, personal/bedarf.js)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const {loadApp, plain, root} = require('../load-app');

const datei = name => ({name, data: new Uint8Array(fs.readFileSync(path.join(root, 'testdaten', name)))});
const PERSONAL = datei('Testdaten_Personalliste.xlsx'), DEMO = datei('Testdaten_Lehrbedarf.xlsx');
const SG = [['Kürzel', 'Studiengang', 'Abschluss', 'Cluster'], ['A', 'Alpha', 'Bachelor', 'CLA'], ['B', 'Beta', 'M.Sc.', 'Cluster B']];
const SO = [['Studienordnung', 'Studiengang', 'Aufnahme ab', 'Aufnahme bis', 'CNW'], ['A-18', 'A', 'WS 2018/19', 'SS 2026', 5], ['A-26', 'A', 'WS 2026/27', null, 4], ['B-21', 'B', 'WS 2021/22', 'SS 2027', '2,5']];
const AU = [['Semester', 'Studiengang', 'Studienordnung', 'Studienplätze', 'Anfänger', 'Eingeschriebene'],
  ['WS 2025/26', 'A', null, 40, 50, 120], ['WS 2026/27', 'A', null, 40, null, null], ['WS 2026/27', 'B', null, 10, 12, 30], ['SS 2027', 'B', null, 6, null, null]];
/** Arbeitsmappe aus {Blattname: Zeilen} als Datei */
function mappe(blaetter, name = 'Lehrbedarf.xlsx', wb = XLSX.utils.book_new()) {
  for (const [n, rows] of Object.entries(blaetter)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n);
  return {name, data: new Uint8Array(XLSX.write(wb, {type: 'array', bookType: 'xlsx'}))};
}
const bedarf = (o = {}) => mappe({'Studiengänge': SG, Studienordnungen: SO, Aufnahme: AU, ...o});
class Elemente extends Map { set(s, e) { e.options = []; return super.set(s, e); } }   // Auswahlfelder der Ansicht fragen nach options
function lade(...dateien) {
  const elemente = new Elemente(), get = loadApp({heute: [2027, 1, 1], elemente});
  get('uebernehme')(dateien);
  const PS = get('PS');
  return {get, PS, S: get('S'), elemente, html: id => elemente.get(id)?.innerHTML ?? '', jahr: ws => plain(get('bedarfImJahr')(PS.bedarf, ws)), befunde: sev => plain(PS.issues).filter(i => i.check.startsWith('Lehrbedarf') && (!sev || i.sev === sev)).map(i => i.check.slice(12) + ' ' + (i.row ?? '-'))};
}
const WS26 = 4053;

test('Bedarf = Aufnahme × CNW der Ordnung des Jahrgangs; Anfänger vor Studienplätzen; Winter und Sommer eines Studienjahrs', () => {
  const {jahr, befunde} = lade(PERSONAL, bedarf());
  const kurz = ws => jahr(ws).map(z => [z.sg.kz, z.aufnahme, z.req, z.posten.map(p => p.so.kz).join()]);
  assert.deepEqual(kurz(WS26 - 2), [['A', 50, 250, 'A-18'], ['B', null, null, '']]);
  assert.deepEqual(kurz(WS26), [['A', 40, 160, 'A-26'], ['B', 18, 45, 'B-21,B-21']]);
  assert.deepEqual(befunde(), []);
});

test('Ohne Eintrag gelten die Studienplätze des letzten Jahres weiter, aber nur solange eine Ordnung aufnimmt', () => {
  const [a, b] = lade(PERSONAL, bedarf()).jahr(WS26 + 4);
  assert.deepEqual([a.fort, a.aufnahme, a.req], [WS26, 40, 160]);
  assert.deepEqual([b.fort, b.posten.length, b.req], [null, 0, null], 'B-21 nimmt seit SS 2027 nicht mehr auf');
});

test('Eingetragene Studienordnung geht vor; bei zwei gültigen zählt die jüngste, mit Warnung', () => {
  const so = [...SO, ['A-dual', 'A', 'WS 2024/25', null, 8]];
  const zwei = lade(PERSONAL, bedarf({Studienordnungen: so, Aufnahme: [AU[0], ['WS 2026/27', 'A', 'A-dual', 10], ['WS 2026/27', 'A', null, 40]]}));
  assert.deepEqual(zwei.jahr(WS26)[0].posten.map(p => [p.so.kz, p.req]), [['A-dual', 80], ['A-26', 160]]);
  assert.deepEqual(zwei.befunde(), ['Mehrere Studienordnungen 3']);
});

test('Datenprüfung nennt Lücken, unbekannte Kürzel, unlesbare Werte und fehlende Blätter mit Zeile', () => {
  const x = lade(PERSONAL, bedarf({'Studiengänge': [...SG, ['C', 'Gamma', 'Bachelor', 'CLX']], Studienordnungen: [...SO, ['C-20', 'C', 'Herbst', null, 0]],
    Aufnahme: [...AU, ['WS 2026', 'X', null, 5], ['2026', 'A', null, 5], ['WS 2017/18', 'A', null, 5], ['SS 2027', 'B', 'B-99', 5], ['WS 2026/27', 'A', null, 'viele'], ['WS 2025/26', 'B']]}));
  assert.deepEqual(x.befunde('E').sort(), ['CNW fehlt/unlesbar 5', 'Eintrag doppelt 10', 'Keine gültige Studienordnung 8', 'Semester nicht lesbar 5', 'Semester nicht lesbar 7', 'Studienordnung unbekannt 9', 'Studiengang unbekannt 6', 'Zahl unlesbar 10'].sort());
  assert.deepEqual(x.befunde('W').sort(), ['Aufnahme ohne Zahl 11', 'Cluster ohne Personal 4']);
  const ohne = lade(PERSONAL, mappe({Aufnahme: AU}));
  assert.deepEqual(ohne.befunde('E'), ['Blatt fehlt -', 'Blatt fehlt -']);
});

test('Blätter werden nicht mit denen der Personaldatei verwechselt, auch wenn sie in derselben Datei stehen', () => {
  const allein = lade(PERSONAL), eine = lade(mappe({'Studiengänge': SG, Studienordnungen: SO, Aufnahme: AU}, 'alles.xlsx', XLSX.read(PERSONAL.data)));
  assert.equal(allein.PS.bedarf, null);
  assert.deepEqual(plain(eine.PS.students), plain(allein.PS.students));
  assert.deepEqual(Object.keys(plain(eine.PS.raw.einheiten)), Object.keys(plain(allein.PS.raw.einheiten)));
  assert.equal(eine.jahr(WS26)[0].req, 160);
  // übrige Blätter der eigenen Datei: ein Hinweis, kein Befund der Raumdaten
  const mehr = lade(PERSONAL, bedarf({Module: [['Modulkennung', 'Modul', 'Cluster', 'Turnus'], ['M1', 'Mathe', 'CLA', 'WS']]}));
  assert.deepEqual(mehr.befunde(), ['Blätter noch nicht ausgewertet -']);
  assert.equal(plain(mehr.S.issues).filter(i => i.blatt === 'Module').length, 0);
});

test('Datei ergänzen: Ein neuer Lehrbedarf ersetzt den alten, die Personalliste bleibt; ohne sie gibt es eine klare Meldung', () => {
  const {get} = lade(PERSONAL, bedarf()), namen = l => plain(l).map(d => d.name);
  const neu = {...bedarf(), name: 'neu.xlsx'}, beides = mappe({'Studiengänge': SG, Studienordnungen: SO, Aufnahme: AU}, 'alles.xlsx', XLSX.read(PERSONAL.data));
  assert.deepEqual(namen(get('ergaenze')([PERSONAL, bedarf()], [neu])), ['neu.xlsx', PERSONAL.name]);
  assert.deepEqual(namen(get('ergaenze')([beides], [neu])), ['neu.xlsx', 'alles.xlsx']);
  assert.deepEqual(namen(get('ergaenze')([PERSONAL, neu], [PERSONAL])), [PERSONAL.name, 'neu.xlsx']);
  assert.throws(() => loadApp()('uebernehme')([bedarf()]), /zusammen mit der Personalliste/);
});

test('Ansicht Kapazität: Bedarf aus dem Lehrbedarf statt aus dem Blatt Studierende, Verlauf mit Auslastung', () => {
  const x = lade(PERSONAL, DEMO);
  x.S.tab = 'cap'; x.get('renderAll')();
  // 41 × 5,5 + 55 × 5,2 + (10 + 8) × 2,8 = 561,9
  assert.match(x.html('#capKpis'), /561,90/);
  assert.match(x.html('#capSgTable'), /MSN-BA-2025/);
  assert.match(x.html('#capVerlauf'), /2024\/25.*2025\/26.*2026\/27.*2027\/28/);
  assert.match(x.html('#capVerlauf'), /<b>20<\/b>\*\*/, 'Master 2027/28 noch nicht eingetragen');
  const ohne = lade(PERSONAL); ohne.S.tab = 'cap'; ohne.get('$')('#capIntakes').value = '1'; ohne.get('renderAll')();
  assert.match(ohne.html('#capKpis'), /588,00/);   // 40 × 5,5 + 60 × 5,2 + 20 × 2,8
});
