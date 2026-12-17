// Gebaute Datei: aktuell und ohne Netzwerkzugriff; Module vollständig verknüpft
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const {buildHtml, OUT} = require('../scripts/build');
const {analyze} = require('../scripts/modules');

const html = fs.readFileSync(OUT, 'utf8');
test('Fakultaetsmanagement.html entspricht dem Quelltext (sonst: npm run build)', () => {
  assert.ok(buildHtml() === html, 'Fakultaetsmanagement.html ist veraltet – bitte „npm run build“ ausführen und mit einchecken.');
});
test('Content-Security-Policy verbietet Netzwerkverbindungen außer zum Feedback-Dienst, keine externen Quellen', () => {
  const dienst = `connect-src ${new URL(require('../feedback.config.json').url).origin};`, roh = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
  assert.ok(roh.includes(dienst), 'freigegeben ist genau die Adresse aus feedback.config.json');
  const p = roh.replace(dienst, "connect-src 'none';");
  assert.match(p, /default-src 'none'/); assert.match(p, /connect-src 'none'/); assert.match(p, /form-action 'none'/);
  assert.doesNotMatch(p, /https?:|\*/);
  assert.doesNotMatch(html, /<(script|link|img)\b[^>]*\b(src|href)="(https?:)?\/\//i);
});
test('Importe und Exporte der Module sind vollständig', () => assert.deepEqual([...analyze().problems], []));
