// Gebaute Datei: aktuell und ohne Netzwerkzugriff
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const {buildHtml, OUT} = require('../scripts/build');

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
test('Eingebettetes SheetJS ist mindestens 0.20.2 (ältere Versionen: Prototype Pollution, ReDoS)', () => {
  const m = /make_xlsx_lib\(e\)\{e\.version="(\d+)\.(\d+)\.(\d+)"/.exec(html);
  assert.ok(m, 'Versionskennung von SheetJS nicht gefunden');
  const v = m.slice(1).map(Number), min = [0, 20, 2];
  const cmp = v.findIndex((x, i) => x !== min[i]);
  assert.ok(cmp < 0 || v[cmp] > min[cmp], `SheetJS ${v.join('.')} ist älter als ${min.join('.')}`);
});

test('styles.css: keine Deklarationen außerhalb von Regeln (sonst verwirft der Browser die folgende Regel)', () => {
  const css = fs.readFileSync(require('path').join(__dirname, '..', 'src', 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  let depth = 0, top = '';
  for (const ch of css) {
    if (ch === '{') { if (depth === 0) { assert.doesNotMatch(top, /[a-z-]+\s*:[^{};]*;/i, `Deklaration außerhalb einer Regel vor: ${top.trim().slice(0, 80)}`); top = ''; } depth++; }
    else if (ch === '}') { depth--; assert.ok(depth >= 0, 'überzählige schließende Klammer'); }
    else if (depth === 0) top += ch;
  }
  assert.equal(depth, 0, 'nicht geschlossene Klammer');
});

test('Home-Bildschirm: Manifest und alle verlinkten Symbole sind vorhanden', () => {
  const root = require('path').join(__dirname, '..'), da = f => assert.ok(fs.existsSync(require('path').join(root, f)), f);
  const links = [...html.matchAll(/<link rel="(?:manifest|icon|apple-touch-icon)"[^>]*href="([^"]+)"/g)].map(m => m[1]);
  assert.ok(links.includes('manifest.webmanifest') && links.length > 4);
  links.forEach(da);
  JSON.parse(fs.readFileSync(require('path').join(root, 'manifest.webmanifest'), 'utf8')).icons.forEach(i => da(i.src));
});
