// Detailansicht: Auswahllisten
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {setup} = require('./helpers');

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
