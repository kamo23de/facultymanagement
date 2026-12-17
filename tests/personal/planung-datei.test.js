// Planung: Speichern und Laden (planToJson/planFromJson), Wirkung in anderen Ansichten, „nicht gespeichert“
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {setup} = require('./helpers');

const PROF = {kreis: 'Professor/in', tarif: 'W2', vart: 'unbefristet', ende: null};
const plain = o => JSON.parse(JSON.stringify(o));

function planned(people, items, opts) {
  const t = setup(people, opts);
  const PLAN = t.get('SPLAN');
  for (const it of items(t)) PLAN.items.push(Object.assign({id: PLAN.seq++}, it));
  t.get('planTouch')();
  return t;
}

test('Speichern und Laden ergibt dieselbe Planung (Datumsangaben, Bezug über Personalnummer)', () => {
  const t = planned([{pnr: 11, ende: '31.12.2026', name: 'Alt'}, {pnr: 12, ende: '30.09.2027'}], t => {
    const p = s => t.get('parseDate')(s).v;
    return [
      {type: 'nach', row: t.rec(11).row, vz: 0.5, beginn: p('01.01.2027'), ende: null, kw: false, label: 'Nachfolge'},
      {type: 'ende', row: t.rec(12).row, ende: p('30.09.2029')},
      {type: 'neu', kreis: 'Professor/in', cluster: 'Informatik', oe: 'OE A', labor: '', vz: 1, beginn: p('01.03.2027'), ende: null, kw: false, deputat: null, label: 'Neue Professur'},
    ];
  });
  const json = plain(t.get('planToJson')());
  assert.equal(json.format, 'Fakultätsmanagement IuI – Planung');
  assert.equal(json.version, 3);
  assert.equal(json.items[0].beginn, '2027-01-01');
  assert.equal(json.items[0].ref.pnr, '11');
  assert.equal(json.items[1].ref.ende, '2027-09-30');
  assert.equal(json.items[2].ref, null);
  const res = t.get('planFromJson')(json);
  assert.deepEqual(res.skipped.length, 0);
  const strip = l => plain(l).map(({id, ...x}) => x);
  assert.deepEqual(strip(res.items), strip(t.get('SPLAN').items));
});

test('Laden mit neuer Fassung der Excel-Datei: Bezug folgt der Personalnummer, nicht der Zeile', () => {
  const a = planned([{pnr: 21, ende: '31.12.2026'}, {pnr: 22, ende: '31.12.2026'}], t => [
    {type: 'nach', row: t.rec(22).row, vz: 1, beginn: t.get('parseDate')('01.01.2027').v, ende: null, kw: false},
  ]);
  const json = plain(a.get('planToJson')());
  // neue Fassung: Reihenfolge vertauscht, führende Null in der Personalnummer, eine Person fehlt
  const b = setup([{pnr: '0022', ende: '31.12.2026'}, {pnr: 23}]);
  const res = b.get('planFromJson')(json);
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].row, b.rec('0022').row);
  json.items[0].ref.pnr = '99';
  json.items[0].ref.name = 'Unbekannt';
  const res2 = b.get('planFromJson')(json);
  assert.equal(res2.items.length, 0);
  assert.match(res2.skipped[0], /nicht in der geladenen Tabelle/);
});

test('Laden prüft die Datei: Format, Datumsangaben, Ende vor Beginn, alte Fassung 1', () => {
  const {get} = setup([{pnr: 31}]);
  assert.throws(() => get('planFromJson')({foo: 1}), /keine Planmaßnahmen/);
  assert.throws(() => get('planFromJson')({format: 'etwas anderes', items: []}), /Unbekanntes Dateiformat/);
  const neu = x => Object.assign({type: 'neu', kreis: 'Professor/in', cluster: 'Informatik', vz: 1, beginn: '2027-03-01', ende: null}, x);
  const res = get('planFromJson')({format: 'Personalplanung IuI – Szenario', version: 1, name: 'Alt', goals: {stud: 35, boese: 1},
    items: [neu({}), neu({beginn: 'kein Datum'}), neu({ende: '2026-01-01'}), neu({cluster: ''}), {type: 'xyz'}]});
  assert.equal(res.items.length, 1);
  assert.equal(res.skipped.length, 4);
  assert.equal(res.name, 'Alt');
  assert.deepEqual(plain(res.goals), {stud: 35});
});

test('„nicht gespeichert“: nach Änderungen gesetzt, nach dem Speichern zurückgesetzt', () => {
  const t = planned([{pnr: 41}], () => [{type: 'neu', kreis: 'Professor/in', cluster: 'Informatik', vz: 1, beginn: 0, ende: null, kw: false}]);
  const g = t.get;
  assert.equal(g('planDirty')(), true);
  g('markPlanSaved')();
  assert.equal(g('planDirty')(), false);
  g('SPLAN').items[0].vz = 0.5;
  assert.equal(g('planDirty')(), true);
});

test('Planung gilt in allen Ansichten; Schalter aus = nur Ist-Daten', () => {
  const t = planned([{pnr: 51, ...PROF}], t => [
    {type: 'neu', kreis: 'Professor/in', cluster: 'Informatik', vz: 1, beginn: t.S.today, ende: null, kw: false},
  ], {students: [{sg: 'Informatik B.Sc.', cluster: 'Informatik', cnw: 6, pl: 90, n: 80}]});
  const {get, S} = t;
  assert.equal(S.applyPlan, true, 'Planung ist standardmäßig eingerechnet');
  S.measure = 'koepfe';
  assert.equal(get('snapshot')(S.today).total, 2);
  assert.equal(get('goalEval')('Informatik', S.today).PL, 2);
  S.applyPlan = false;
  assert.equal(get('snapshot')(S.today).total, 1);
  assert.equal(get('goalEval')('Informatik', S.today).PL, 1);
});

test('Offene Stelle („weiterführen“) endet mit Beginn der geplanten Nachbesetzung – keine Doppelzählung', () => {
  const t = planned([{pnr: 61, ende: '31.12.2026'}], t => [
    {type: 'nach', row: t.rec(61).row, vz: 1, beginn: t.get('parseDate')('01.04.2027').v, ende: null, kw: false},
  ]);
  const {get, S} = t, p = s => get('parseDate')(s).v;
  S.refill = true; S.measure = 'koepfe';
  assert.deepEqual(plain(get('snapshot')(p('01.02.2027'))).v, 1, 'Lücke bis zur Nachfolge: offene Stelle');
  const s = get('snapshot')(p('01.06.2027'));
  assert.equal(s.total, 1);
  assert.equal(s.v, 0);
  assert.equal(s.b, 1);
  assert.equal(get('withPlan')(false, () => get('snapshot')(p('01.06.2027')).v), 1, 'ohne Planung bleibt die Stelle offen');
});
