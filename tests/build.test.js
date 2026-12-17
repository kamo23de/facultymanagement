// Gebaute Datei: aktuell und ohne Netzwerkzugriff; Module vollständig verknüpft
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const {buildHtml, OUT} = require('../scripts/build');
const {analyze} = require('../scripts/modules');

const html = fs.readFileSync(OUT, 'utf8');
test('Raumplanung_IuI.html entspricht dem Quelltext (sonst: npm run build)', () => {
  assert.ok(buildHtml() === html, 'Raumplanung_IuI.html ist veraltet – bitte „npm run build“ ausführen und mit einchecken.');
});
test('Content-Security-Policy verbietet Netzwerkverbindungen, keine externen Quellen', () => {
  const p = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
  assert.match(p, /default-src 'none'/); assert.match(p, /connect-src 'none'/); assert.match(p, /form-action 'none'/);
  assert.doesNotMatch(p, /https?:|\*/);
  assert.doesNotMatch(html, /<(script|link|img)\b[^>]*\b(src|href)="(https?:)?\/\//i);
});
test('Importe und Exporte der Module sind vollständig', () => assert.deepEqual([...analyze().problems], []));
