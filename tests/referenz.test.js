// Vergleich mit den Ausgangsanwendungen: gleiche Demodaten, gleicher Stichtag, gleiche Ergebnisse.
// Eine Abweichung ist ein Fehler oder eine gewollte Regeländerung; dann die Vergleichswerte bewusst neu erfassen (referenz/erfassen.js).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const {ARTEN, DATEI} = require('./referenz/erfassen');

for (const art of Object.keys(ARTEN)) {
  const soll = JSON.parse(fs.readFileSync(DATEI(art), 'utf8')), ist = ARTEN[art]();
  for (const teil of Object.keys(soll)) test(`Vergleichswerte ${art}: ${teil}`, () => assert.deepEqual(ist[teil], soll[teil]));
}
