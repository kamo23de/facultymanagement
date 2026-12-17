// Feedback-Dialog: Inhalt der Anfrage, Prüfung, Hinweis auf Personendaten, Freigabe genau einer Adresse
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {buildHtml} = require('../scripts/build');
const {loadApp, plain} = require('./load-app');

const TEXT = 'Ein ausreichend langer Text';
test('Feedback: gesendet wird nur der Dialoginhalt, der Betreff nennt die Anwendung', () => {
  const f = loadApp()('fbAnfrage');
  assert.deepEqual(plain(f({art: 'fehler', betreff: ' Titel ', beschreibung: ` ${TEXT} `, name: ' Kim '})), {category: 'fehler', title: 'Fakultätsmanagement: Titel', text: TEXT, name: 'Kim', website: ''});
  assert.equal(f({art: 'fehler', beschreibung: TEXT}).title, 'Fakultätsmanagement: ' + TEXT);
  assert.deepEqual(plain(f({art: 'fehler', beschreibung: TEXT}, {view: 'Campus'}).context), {view: 'Campus'});
});

test('Feedback: längster erlaubter Betreff hält die Grenze des Dienstes ein', () => {
  const get = loadApp(), b = 'x'.repeat(get('FB_GRENZEN').betreff), n = o => get('fbPruefe')({art: 'fehler', beschreibung: TEXT, ...o}).length;
  assert.equal(get('fbAnfrage')({art: 'fehler', betreff: b, beschreibung: TEXT}).title.length, 100);
  assert.ok(get('fbAnfrage')({art: 'fehler', beschreibung: 'y'.repeat(4000)}).title.length <= 100);
  assert.deepEqual([n({}), n({betreff: b}), n({betreff: b + 'x'}), n({beschreibung: 'kurz'}), n({beschreibung: 'x'.repeat(4001)}), n({art: 'x'}), n({name: 'n'.repeat(101)})], [0, 0, 1, 1, 1, 1, 1]);
});

test('Feedback: Hinweis auf Namen und Personalnummern aus den geladenen Tabellen', () => {
  const f = loadApp()('fbPersonen'), p = [{nachname: 'Müller-Ahorn', vorname: 'Eva', pnr: '00100234'}, {nachname: 'Koch', vorname: 'Bo'}];
  assert.deepEqual(plain(f('Bei Eva Müller, Nummer 100234, fehlt der Raum', p)).sort(), ['100234', 'Eva', 'Müller']);
  assert.deepEqual(plain(f('Ich koche gern, koch 7', p)), []);
});

test('Feedback: erlaubt ist nur die eingetragene Adresse, ohne Eintrag keine', () => {
  const alt = process.env.FEEDBACK_URL, csp = () => /Content-Security-Policy" content="([^"]+)"/.exec(buildHtml())[1];
  try {
    process.env.FEEDBACK_URL = 'https://feedback.beispiel.test/pfad';
    assert.match(csp(), /connect-src https:\/\/feedback\.beispiel\.test;/);
    process.env.FEEDBACK_URL = '';
    assert.match(csp(), /connect-src 'none';/);
    process.env.FEEDBACK_URL = 'http://boese.example';
    assert.throws(buildHtml, /https/);
  } finally { if (alt == null) delete process.env.FEEDBACK_URL; else process.env.FEEDBACK_URL = alt; }
});
