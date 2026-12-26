// Detailansicht: Auswahllisten
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {setup, HEADER} = require('./helpers');

test('Detailansicht: Laborbereiche nur mit Verträgen am Stichtag, mit „auch ausgelaufene und künftige Verträge“ alle', () => {
  const elemente = new Map();
  const {get} = setup([
    {labor: 'Labor aktiv'},
    {labor: 'Labor beendet', beginn: '01.01.2020', ende: '31.12.2023'},
    {labor: 'Labor künftig', beginn: '01.01.2028', ende: '31.12.2029'},
  ], {elemente});
  const $ = get('$'), opts = () => elemente.get('#dtLab').innerHTML;
  get('fillLabSelect')();
  assert.match(opts(), /Labor aktiv/);
  assert.doesNotMatch(opts(), /Labor beendet|Labor künftig/);
  $('#dtAll').checked = true;
  get('fillLabSelect')();
  assert.match(opts(), /Labor aktiv.*Labor beendet.*Labor künftig/s);
  $('#dtLab').value = encodeURIComponent('Informatik\u0000Labor beendet');
  $('#dtAll').checked = false;
  get('fillLabSelect')();
  assert.equal($('#dtLab').value, '', 'eine nicht mehr angebotene Auswahl entfällt');
});

test('Detailansicht: Organisationseinheiten und Professuren nur mit Verträgen am Stichtag', () => {
  const elemente = new Map();
  const {get} = setup([
    {oe: 'OE aktiv', prof: 'Professur aktiv'},
    {oe: 'OE beendet', prof: 'Professur beendet', beginn: '01.01.2020', ende: '31.12.2023'},
    {oe: 'OE künftig', prof: 'Professur künftig', beginn: '01.01.2028', ende: '31.12.2029'},
  ], {elemente, header: [...HEADER, 'Professur']});
  const $ = get('$'), html = id => elemente.get(id).innerHTML;
  get('fillOESelect')(); get('fillProfSelect')();
  for (const id of ['#dtOE', '#dtProf']) {
    assert.match(html(id), /aktiv/);
    assert.doesNotMatch(html(id), /beendet|künftig/, id);
  }
  $('#dtAll').checked = true;
  get('fillOESelect')(); get('fillProfSelect')();
  assert.match(html('#dtOE'), /OE aktiv.*OE beendet.*OE künftig/s);
  assert.match(html('#dtProf'), /Professur aktiv.*Professur beendet.*Professur künftig/s);
});

test('Auswahl „Laborbereich“ (Stellenplan, Kapazität, Lehrverpflichtung): je Cluster, mit Cluster im Namen, veraltete Wahl entfällt', () => {
  const elemente = new Map();
  const {get} = setup([
    {cluster: 'Informatik', labor: 'Labor 1'},
    {cluster: 'Informatik', labor: 'Labor 2', beginn: '01.01.2020', ende: '31.12.2023'},
    {cluster: 'Technik', labor: 'Labor 3'},
  ], {elemente});
  const $ = get('$'), fill = get('fillLabAuswahl'), html = () => elemente.get('#lvLab').innerHTML;
  assert.equal(fill('lvLab', null, () => true), null);
  assert.match(html(), /Alle Laborbereiche.*Informatik › Labor 1.*Informatik › Labor 2.*Technik › Labor 3/s);
  $('#lvLab').value = encodeURIComponent('Informatik\u0000Labor 2');
  assert.equal(fill('lvLab', 'Informatik', r => r.cluster === 'Informatik'), 'Informatik\u0000Labor 2');
  assert.doesNotMatch(html(), /›|Labor 3/, 'mit Cluster-Wahl ohne Clusternamen');
  const T = get('PS').today, amStichtag = r => get('inContract')(r, T);
  assert.equal(fill('lvLab', 'Informatik', r => r.cluster === 'Informatik' && amStichtag(r)), null, 'Laborbereich ohne Vertrag am Stichtag entfällt');
  assert.doesNotMatch(html(), /Labor 2/);
});

test('Auswahl „Organisationseinheit“ (Kapazität, Lehrverpflichtung): Namen in scope, veraltete Wahl entfällt', () => {
  const elemente = new Map();
  const {get} = setup([{oe: 'OE B'}, {oe: 'OE A'}, {oe: 'OE C', cluster: 'Technik'}, {oe: ''}], {elemente});
  const $ = get('$'), fill = get('fillOEAuswahl'), html = () => elemente.get('#lvOE').innerHTML;
  assert.equal(fill('lvOE', () => true), null);
  assert.match(html(), /Alle Organisationseinheiten.*OE A.*OE B.*OE C.*\(ohne/s);
  $('#lvOE').value = encodeURIComponent('OE C');
  assert.equal(fill('lvOE', () => true), 'OE C');
  assert.equal(fill('lvOE', r => r.cluster === 'Informatik'), null, 'OE aus einem anderen Cluster entfällt');
  assert.doesNotMatch(html(), /OE C/);
});

test('Betreuung & WiMi: Personen einer Organisationseinheit für das Fenster, nach Gruppe und Name', () => {
  const {get, S} = setup([
    {oe: 'OE A', name: 'Zeder', kreis: 'Wiss. Mitarbeiter/in'},
    {oe: 'OE A', name: 'Ahorn', kreis: 'Wiss. Mitarbeiter/in'},
    {oe: 'OE A', name: 'Birke', kreis: 'Professor/in'},
    {oe: 'OE A', name: 'Esche', beginn: '01.01.2020', ende: '31.12.2023'},
    {oe: 'OE A', name: 'Fichte', cluster: 'Technik'},
    {oe: 'OE B', name: 'Linde'},
  ]);
  S.catMap['Professor/in'] = 'Professor/in';
  const namen = [...get('oePersonen')('Informatik', 'OE A', S.today).map(r => r.name)];
  assert.deepEqual(namen, ['Birke', 'Ahorn', 'Zeder'], 'nur aktive Verträge der OE im Cluster, Professuren zuerst');
});

test('Laborbereich: Personen eines Laborbereichs für das Fenster, ohne Laborbereich eigene Gruppe', () => {
  const {get, S} = setup([
    {labor: 'Labor X', oe: 'OE A', name: 'Zeder', kreis: 'Wiss. Mitarbeiter/in'},
    {labor: 'Labor X', oe: 'OE B', name: 'Birke', kreis: 'Professor/in'},
    {labor: 'Labor X', name: 'Esche', beginn: '01.01.2020', ende: '31.12.2023'},
    {labor: 'Labor X', name: 'Fichte', cluster: 'Technik'},
    {labor: 'Labor Y', name: 'Linde'},
    {labor: '', name: 'Ulme'},
  ]);
  S.catMap['Professor/in'] = 'Professor/in';
  const lab = (l) => [...get('labPersonen')('Informatik', l, S.today).map(r => r.name)];
  assert.deepEqual(lab('Labor X'), ['Birke', 'Zeder'], 'nur aktive Verträge des Laborbereichs im Cluster, über Organisationseinheiten hinweg');
  assert.deepEqual(lab('(ohne Laborbereich)'), ['Ulme']);
});

test('Professur: Personen einer Professur für das Fenster, über Laborbereiche und Organisationseinheiten hinweg', () => {
  const {get, S} = setup([
    {prof: 'Prof. Robotik', labor: 'Labor X', oe: 'OE A', name: 'Zeder', kreis: 'Wiss. Mitarbeiter/in'},
    {prof: 'Prof. Robotik', labor: 'Labor Y', oe: 'OE B', name: 'Birke', kreis: 'Professor/in'},
    {prof: 'Prof. Robotik', name: 'Esche', beginn: '01.01.2020', ende: '31.12.2023'},
    {prof: 'Prof. Robotik', name: 'Fichte', cluster: 'Technik'},
    {prof: 'Prof. Sensorik', name: 'Linde'},
    {name: 'Ulme'},
  ], {header: [...HEADER, 'Professur']});
  S.catMap['Professor/in'] = 'Professor/in';
  const prof = (p) => [...get('profPersonen')('Informatik', p, S.today).map(r => r.name)];
  assert.deepEqual(prof('Prof. Robotik'), ['Birke', 'Zeder'], 'nur aktive Verträge der Professur im Cluster');
  assert.deepEqual(prof('(ohne Professur)'), ['Ulme']);
});

test('Cluster: Personen eines Clusters für das Fenster, über alle Einheiten hinweg', () => {
  const {get, S} = setup([
    {oe: 'OE A', name: 'Zeder', kreis: 'Wiss. Mitarbeiter/in'},
    {oe: 'OE B', labor: '', name: 'Birke', kreis: 'Professor/in'},
    {name: 'Esche', beginn: '01.01.2020', ende: '31.12.2023'},
    {name: 'Fichte', cluster: 'Technik'},
  ]);
  S.catMap['Professor/in'] = 'Professor/in';
  const cl = c => [...get('einheitPersonen')('cluster', c, c, S.today).map(r => r.name)];
  assert.deepEqual(cl('Informatik'), ['Birke', 'Zeder'], 'nur aktive Verträge des Clusters');
  assert.deepEqual(cl('Technik'), ['Fichte']);
});

test('Mitarbeiterkreis: Personen eines Mitarbeiterkreises im Cluster oder in der ganzen Fakultät', () => {
  const {get, S} = setup([
    {name: 'Zeder', kreis: 'Wiss. Mitarbeiter/in'},
    {name: 'Ahorn', kreis: 'Wiss. Mitarbeiter/in', cluster: 'Technik'},
    {name: 'Esche', kreis: 'Wiss. Mitarbeiter/in', beginn: '01.01.2020', ende: '31.12.2023'},
    {name: 'Birke', kreis: 'Professor/in'},
  ]);
  const kr = c => [...get('einheitPersonen')('kreis', c, 'Wiss. Mitarbeiter/in', S.today).map(r => r.name)];
  assert.deepEqual(kr('Informatik'), ['Zeder']);
  assert.deepEqual(kr(null), ['Ahorn', 'Zeder'], 'null: ganze Fakultät');
});
