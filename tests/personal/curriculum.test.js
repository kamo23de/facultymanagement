// Bedarf aus dem Curriculum mit gemeinsamen Veranstaltungen (personal/curriculum.js)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const {loadApp, plain, root} = require('../load-app');

const datei = name => ({name, data: new Uint8Array(fs.readFileSync(path.join(root, 'testdaten', name)))});
const PERSONAL = datei('Testdaten_Personalliste.xlsx'), WS26 = 4053;
const BASIS = {
  'Studiengänge': [['Kürzel', 'Studiengang', 'Abschluss', 'Cluster'], ['A', 'Alpha', 'Bachelor', 'CLA'], ['B', 'Beta', 'Bachelor', 'CLB']],
  Studienordnungen: [['Studienordnung', 'Studiengang', 'Aufnahme ab', 'CNW'], ['A-20', 'A', 'WS 2020/21', 5], ['B-20', 'B', 'WS 2020/21', 4]],
  Aufnahme: [['Semester', 'Studiengang', 'Studienplätze', 'Anfänger'], ['WS 2025/26', 'A', 40, 50], ['WS 2026/27', 'A', 40, null], ['WS 2025/26', 'B', 20, 20], ['WS 2026/27', 'B', 25, null]],
  Module: [['Modulkennung', 'Modul', 'Cluster', 'Turnus'], ['M1', 'Mathe', 'CLA', 'WS'], ['M2', 'Technik', 'CLB', 'SS'], ['M3', 'Recht', 'EXT', 'beide']],
  Lehrformen: [['Modulkennung', 'Lehrform', 'SWS', 'Gruppengröße', 'Gruppen fest', 'Faktor'], ['M1', 'Vorlesung', 3], ['M1', 'Übung', 1, 20], ['M2', 'Praktikum', 2, 15], ['M3', 'Vorlesung', 2]],
  'Gruppengrößen': [['Lehrform', 'Gruppengröße'], ['Vorlesung', 60], ['Übung', 30]],
  Curriculum: [['Studienordnung', 'Modulkennung', 'Fachsemester', 'Art', 'Anteil', 'Zug'], ['A-20', 'M1', 1, 'Pflicht'], ['B-20', 'M1', 1, 'Pflicht'], ['A-20', 'M2', 3, 'Pflicht', 1], ['B-20', 'M3', 2, 'Wahlpflicht', '50 %']],
  Verbleib: [['Studiengang', 'FS 1', 'FS 2', 'FS 3'], ['A', 1, 0.9, 0.8]]
};
class Elemente extends Map { set(s, e) { e.options = []; return super.set(s, e); } }
function lade(o = {}) {
  const wb = XLSX.utils.book_new(), elemente = new Elemente(), get = loadApp({heute: [2027, 1, 1], elemente});
  for (const [n, rows] of Object.entries({...BASIS, ...o})) if (rows) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n);
  get('uebernehme')([PERSONAL, {name: 'Lehrbedarf.xlsx', data: new Uint8Array(XLSX.write(wb, {type: 'array', bookType: 'xlsx'}))}]);
  const B = get('PS').bedarf, R = B.cur && plain(get('curriculumImJahr')(B, WS26));
  return {get, B, R, html: id => elemente.get(id)?.innerHTML ?? '', modul: (kz, zug = '') => R.module.find(m => m.modul.kz === kz && m.zug === zug),
    befunde: () => plain(get('PS').issues).filter(i => i.check.startsWith('Curriculum')).map(i => `${i.sev} ${i.check.slice(12)} ${i.row ?? '-'}`)};
}

test('Gemeinsames Modul: Teilnehmende beider Studiengänge bilden gemeinsame Gruppen, verteilt nach Köpfen', () => {
  const x = lade(), m = x.modul('M1');
  // 40 + 25 = 65 Teilnehmende: Vorlesung 2 Gruppen × 3, Übung 4 × 1; allein: A 3 + 2, B 3 + 2
  assert.deepEqual(m.n, [65, 0]);
  assert.deepEqual(m.formen.map(f => f.gruppen[0]), [2, 4]);
  assert.deepEqual([m.lvs, m.allein], [[10, 0], 10]);
  assert.equal(Math.round(m.zeilen[0].req * 1e6), Math.round(10 * 40 / 65 * 1e6));
  const klein = lade({Aufnahme: [['Semester', 'Studiengang', 'Studienplätze'], ['WS 2026/27', 'A', 30], ['WS 2026/27', 'B', 25]]}).modul('M1');
  assert.deepEqual([klein.lvs[0], klein.allein], [6, 10], 'Ersparnis durch gemeinsame Gruppen');
});

test('Eigener Zug trennt die Gruppen, feste Gruppenzahl und Faktor gehen vor', () => {
  const x = lade({Curriculum: [BASIS.Curriculum[0], ['A-20', 'M1', 1, 'Pflicht'], ['B-20', 'M1', 1, 'Pflicht', 1, 'Beta']]});
  assert.deepEqual([x.modul('M1').lvs[0], x.modul('M1', 'Beta').lvs[0]], [5, 5]);
  const fest = lade({Lehrformen: [BASIS.Lehrformen[0], ['M1', 'Vorlesung', 3, null, 5, 0.5], ['M1', 'Exkursion', 2, 65]]});
  assert.deepEqual(fest.modul('M1').formen.map(f => f.lvs[0]), [7.5, 0.6]);
});

test('Verbleib, Anteil und Turnus: Ein Fachsemester in der Angebotslücke wird im nächsten Semester belegt', () => {
  const x = lade();
  // M2 nur im Sommer, FS 3 liegt im Winter: Jahrgang WS 2025/26 (50 Anfänger) × 0,8 im SS 2027
  assert.deepEqual(x.modul('M2').n, [0, 40]);
  assert.deepEqual(x.modul('M2').lvs, [0, 6]);
  assert.deepEqual(x.modul('M3').n, [0, 12.5]);   // 25 × 50 %
});

test('Ohne Gruppengröße oder Wahlpflichtanteil zählt nichts mit, und das wird gemeldet', () => {
  const x = lade({'Gruppengrößen': null, Module: [...BASIS.Module, ['M4', 'Wahlfach', '', 'irgendwann']], Curriculum: [...BASIS.Curriculum, ['B-20', 'M4', null, 'Wahlpflicht'], ['B-20', 'M9', 1, 'Pflicht'], ['A-20', 'M2', null, 'Pflicht']]});
  assert.equal(x.modul('M1').lvs[0], 4);
  assert.equal(x.R.ohneGroesse.length, 2);
  assert.equal(x.R.offen.length, 2);
  assert.deepEqual(x.befunde().sort(), ['E Fachsemester fehlt 8', 'E Modul unbekannt 7', 'I Wahlpflicht ohne Anteil -', 'W Eintrag doppelt 8', 'W Gruppengröße fehlt -', 'W Modul ohne Lehrform 6', 'W Module ohne Cluster -', 'W Turnus unklar 5']);
});

test('Fehlende ältere Jahrgänge und fehlende Blätter werden genannt, die Rechnung nach CNW bleibt', () => {
  const jung = lade({Aufnahme: [BASIS.Aufnahme[0], ['WS 2026/27', 'A', 40], ['WS 2026/27', 'B', 25]]});
  assert.deepEqual(jung.R.luecken, ['A']);
  assert.deepEqual(jung.befunde(), ['W Ältere Jahrgänge fehlen -']);
  const ohne = lade({Lehrformen: null});
  assert.equal(ohne.B.cur, null);
  assert.deepEqual(ohne.befunde(), ['W Blatt fehlt -']);
  assert.equal(ohne.get('bedarfImJahr')(ohne.B, WS26)[0].req, 200);
});

test('Curricularwert und Ansicht: Cluster, Import, Studiengang und gemeinsame Veranstaltungen', () => {
  const x = lade({'Lehraufträge & Export': [['Semester', 'Art', 'Cluster', 'LVS'], ['WS 2026/27', 'Export', 'CLA', 4], ['SS 2027', 'Lehrauftrag', 'CLB', 2]]});
  assert.equal(x.get('curricularwert')(x.B, x.B.so[0]), 0.23);   // 3/60 + 1/20 + 2/15
  x.get('S').tab = 'cap'; x.get('renderAll')();
  const text = x.html('#capCurCl').replace(/<[^>]+>/g, ' ');
  assert.match(text, /Cluster A\s+14,00\s+0,00\s+14,00/);
  assert.match(text, /Nicht enthalten: 2,00 LVS, die eine andere Fakultät lehrt/);
  assert.match(x.html('#capCurMod'), /Mathe.*Alpha, Beta.*65 \/ 0/);
  assert.match(x.html('#capCurSg'), /A-20: 0,23 \(CNW 5,00\)/);
});
