// Ansichten Freistellungen und LVVO-Zeitkonten (Bereich „Freistellung & LVVO“)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {setup} = require('./helpers');

const PROF = {kreis: 'Professor/in', tarif: 'W2', vart: 'unbefristet', ende: null, beginn: '01.03.2020'};

test('Freistellungen: Stand am Stichtag und Umfang, ungültige Zeilen fehlen', () => {
  const {get, S} = setup([{pnr: 1, ...PROF}, {pnr: 2, ...PROF, vz: 0.5, arb: 50}, {pnr: 3}, {pnr: 4, ...PROF, beginn: '01.03.2028'}], {reductions: [
    {pnr: 1, grund: 'Dekanat', lvs: 13.5, von: '01.09.2025', bis: '31.08.2027'},
    {pnr: 1, grund: 'Forschung', lvs: 4, von: '01.09.2027'},
    {pnr: 1, grund: 'Forschung', lvs: 2, bis: '31.08.2026'},
    {pnr: 2, grund: 'Schwerbehinderung', pct: 25},
    {pnr: 3, grund: 'Forschung', lvs: 2},          // WiMi: keine Regellehrverpflichtung
    {pnr: 4, grund: 'Forschung', pct: 50},         // Vertrag beginnt später
    {pnr: 1, grund: 'Forschung'},                  // ohne Umfang
    {pnr: 99, grund: 'Forschung', lvs: 2},         // unbekannte Person
  ]});
  const z = [...get('freistellungen')(S.recs, S.today)];
  assert.deepEqual(z.map(o => [o.r.pnr, o.stand, o.lvs]), [['1', 'laeuft', 13.5], ['1', 'geplant', 4], ['1', 'beendet', 2], ['2', 'laeuft', 2.25], ['3', 'ohne', 2], ['4', 'ohne', 9]]);
  assert.equal(z.filter(o => o.stand === 'laeuft').reduce((t, o) => t + o.lvs, 0), get('lvvoStats')(S.recs, S.today).erm);
});

test('Zeitkonten im Überblick: Stand je Semester, nur mit Regellehrverpflichtung', () => {
  const {get, S} = setup([{pnr: 1, name: 'Berg', ...PROF}, {pnr: 2, name: 'Arndt', ...PROF}, {pnr: 3, deputat: 2}], {teaching: [
    {pnr: 1, sem: 'SS 2025', art: 'Vorlesung', sws: 20}, {pnr: 1, sem: 'SS 2026', art: 'Vorlesung', sws: 18},
    {pnr: 2, sem: 'SS 2026', art: 'Vorlesung', sws: 17},
    {pnr: 3, sem: 'SS 2026', art: 'Übung', sws: 2},
  ]});
  const v = [...get('kontoVerlauf')(S.recs)], sem = ['SS 2025', 'WS 2025/26', 'SS 2026'].map(get('parseSemester'));
  assert.deepEqual(v.map(o => [o.r.name, o.konto, ...sem.map(s => o.ende.get(s)?.ende ?? null)]), [['Arndt', -1, null, null, -1], ['Berg', -16, 2, -16, -16]]);
});
