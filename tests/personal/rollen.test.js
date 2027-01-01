// Blatt „Rollen“ und die Spalten Rolle, Bezug, abweichende LVS und genehmigt am im Blatt „Ermäßigungen“
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const {loadApp, root} = require('../load-app');

const base = XLSX.read(fs.readFileSync(path.join(root, 'testdaten/Testdaten_Personalplanung.xlsx')));
const P1 = String(XLSX.utils.sheet_to_json(base.Sheets.Personal, {header: 1, raw: true})[5][0]);
const ROLLEN = [['Rollen der Fakultät'], [], ['Rolle', 'Bezeichnung', 'Grund', 'LVS', 'Rechtsgrundlage', 'zählt zur Quote § 9 (ja/nein)', 'gültig ab', 'gültig bis', 'Bemerkung'],
  ['DEK', 'Dekan/in', 'Dekanat', 13.5, '§ 43 Abs. 3 NHG', 'nein', '01.09.2020', null, null],
  ['STD', 'Studiendekan/in', 'Dekanat', 4, 'Beschluss A', 'nein', '01.09.2020', '28.02.2026', null],
  ['STD', 'Studiendekan/in', 'Dekanat', 4.5, 'Beschluss B', 'nein', '01.03.2026', null, null],
  ['LAB', 'Laborleitung', 'Funktion', 2, '§ 9 LVVO', 'ja', null, null, null],
  ['SBH', 'Schwerbehinderung', 'Schwerbehinderung', null, null, 'nein', null, null, null]];
const KOPF = ['Personalnummer', 'Name', 'Rolle', 'Bezug', 'Grund', 'Beschreibung', 'LVS', 'abweichende LVS', 'von', 'bis', 'genehmigt am'];
/** Zeile des Blatts „Ermäßigungen“ für P1 */
const z = o => [P1, null, o.rolle ?? null, o.bezug ?? null, o.grund ?? null, null, o.lvs ?? null, o.abw ?? null, 'von' in o ? o.von : '01.09.2026', o.bis ?? null, o.gen ?? null];

function lies(zeilen, {rollen = ROLLEN, kopf = KOPF, heute = [2026, 11, 26]} = {}) {
  const wb = XLSX.utils.book_new(), dazu = (n, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n);
  if (rollen) dazu('Rollen', rollen);
  dazu('Ermäßigungen', [kopf, ...zeilen]);
  XLSX.utils.book_append_sheet(wb, base.Sheets.Personal, 'Personal');
  const get = loadApp(), S = get('PS');
  S.today = get('toDay')(...heute);
  get('readWorkbook')(XLSX.write(wb, {type: 'array', bookType: 'xlsx'}), 'test.xlsx');
  get('runChecks')();
  const titel = Array.from(S.issues).filter(i => ['Rollen', 'Ermäßigungen'].includes(i.sheet)).map(i => i.check);
  return {get, S, e: S.reductions[0], titel, r: S.recs.find(x => x.pnr === P1)};
}

test('Person, Rolle und Zeitraum genügen: Grund, LVS, Rechtsgrundlage und Quote kommen aus der Rolle', () => {
  const {get, S, e, titel, r} = lies([z({rolle: 'dek', bezug: 'Fakultät', gen: '01.06.2026'})]);
  assert.equal(S.raw.rollen.sn, 'Rollen'); assert.equal(S.raw.erm.sn, 'Ermäßigungen'); assert.equal(S.rollen.length, 5);
  assert.deepEqual([e.lvs, e.grund, e.p9, e.ref, e.rolleName, e.bezug], [13.5, 'dekanat', false, '§ 43 Abs. 3 NHG', 'Dekan/in', 'Fakultät']);
  assert.equal(e.genehmigt, get('parseDate')('01.06.2026').v);
  assert.equal(get('ermaessigungenAm')(r, S.today).length, 1);
  assert.deepEqual(titel, []);
});
test('Ohne das Blatt „Rollen“ bleibt alles wie bisher, auch 0 LVS', () => {
  const {S, e, titel} = lies([z({grund: 'Funktion', lvs: 2}), z({grund: 'Funktion', lvs: 0})], {rollen: null});
  assert.equal(S.raw.rollen, null); assert.deepEqual(Array.from(S.rollen), []);
  assert.equal(e.lvs, 2); assert.equal(S.reductions[1].lvs, 0); assert.equal(e.p9, undefined);
  assert.ok(!titel.some(t => /Rolle/.test(t)));
});
test('Es gilt die Rolle am Tag „von“; ohne „von“ die erste Zeile', () => {
  const lvs = o => lies([z({rolle: 'STD', ...o})]);
  assert.equal(lvs({von: '28.02.2026'}).e.lvs, 4);
  assert.equal(lvs({von: '01.03.2026'}).e.lvs, 4.5);
  const ohne = lvs({von: null}); assert.equal(ohne.e.lvs, 4); assert.deepEqual(ohne.titel, ['Ermäßigung: Beginn fehlt']);
  assert.ok(lvs({von: '01.09.2025'}).titel.includes('Ermäßigung: Umfang der Rolle ändert sich'));
  assert.ok(!lvs({von: '01.09.2025', bis: '28.02.2026'}).titel.includes('Ermäßigung: Umfang der Rolle ändert sich'));
  const frueh = lvs({von: '01.09.2019'}); assert.equal(frueh.e.lvs, null); assert.ok(frueh.titel.includes('Ermäßigung: Rolle gilt nicht am Beginn'));
});
test('Vorrang: abweichende LVS, dann LVS der Zeile, dann Rolle; 0 aus einer Formel zählt als leer', () => {
  const a = lies([z({rolle: 'DEK', lvs: 13.5, abw: 9})]); assert.equal(a.e.lvs, 9); assert.deepEqual(a.titel, []);
  const b = lies([z({rolle: 'DEK', lvs: 10})]); assert.equal(b.e.lvs, 10); assert.deepEqual(b.titel, ['Ermäßigung: LVS weicht von der Rolle ab']);
  assert.equal(lies([z({rolle: 'DEK', lvs: 0})]).e.lvs, 13.5);
  assert.equal(lies([z({grund: 'Funktion', abw: 3})]).e.lvs, 3);
  const c = lies([z({rolle: 'DEK', abw: 'viel'})]); assert.equal(c.e.lvs, null); assert.ok(c.titel.includes('Ermäßigung: Wert nicht lesbar'));
  assert.ok(lies([z({rolle: 'SBH'})]).e.lvs == null); assert.equal(lies([z({rolle: 'SBH', abw: 2})]).e.lvs, 2);
});
test('Rolle nach Bezeichnung, unbekannte Rolle und anderer Grund', () => {
  assert.equal(lies([z({rolle: 'Laborleitung'})]).e.lvs, 2);
  const u = lies([z({rolle: 'XYZ', grund: 'Funktion', lvs: 3})]);
  assert.equal(u.e.lvs, 3); assert.deepEqual(u.titel, ['Ermäßigung: Rolle nicht gefunden']);
  const g = lies([z({rolle: 'DEK', grund: 'Forschung'})]);
  assert.notEqual(g.e.grund, 'dekanat'); assert.equal(g.e.p9, undefined); assert.ok(g.titel.includes('Ermäßigung: Grund passt nicht zur Rolle'));
});
test('Die Angabe zur Quote § 9 geht dem Regelwerk vor', () => {
  const rollen = ROLLEN.map(r => r[0] === 'LAB' ? r.map((c, i) => i === 5 ? 'nein' : c) : r);
  const q = opt => { const {get, S, r, titel} = lies([z({rolle: 'LAB'})], opt); return [get('zaehltP9')(r.erm?.[0] || S.reductions[0], get('lvvoFassung')(S.today)), titel]; };
  assert.deepEqual(q({}), [true, []]);
  assert.deepEqual(q({rollen}), [false, ['Rolle: Quote § 9 abweichend']]);
});
test('Spalten „Grund“ und „LVS“ dürfen fehlen, vorbereitete Formelzeilen zählen nicht', () => {
  const {S, e} = lies([[P1, 'DEK', '01.09.2026', null]], {kopf: ['Personalnummer', 'Rolle', 'von', 'bis']});
  assert.equal(e.lvs, 13.5); assert.ok(!S.issues.some(i => /Spalte/.test(i.check) && /Grund|LVS/.test(i.msg)));
  const leer = [null, null, null, null, '', null, 0, null, null, null, null];
  assert.equal(lies([z({rolle: 'DEK'}), leer, leer]).S.reductions.length, 1);
});
test('Datenprüfung des Blatts „Rollen“', () => {
  const k = ROLLEN.slice(0, 3), {titel} = lies([z({rolle: 'A'})], {rollen: [...k,
    ['A', 'A', 'Dekanat', 2, null, 'nein', '01.01.2020', null, null], ['A', 'A', 'Dekanat', 3, null, 'vielleicht', '01.01.2026', null, null],
    [null, 'ohne Kürzel', 'Dekanat', 2], ['B', 'B', 'Dekanat', 'zwei'], ['C', 'C', 'Quatsch', 2, null, null, '01.01.2026', '01.01.2025']]});
  for (const t of ['Rolle: Zeiträume überschneiden sich', 'Rolle: Wert nicht lesbar', 'Rolle: Pflichtfeld leer', 'Rolle: Grund nicht erkannt', 'Rolle: gültig ab nach gültig bis']) assert.ok(titel.includes(t), t);
});
