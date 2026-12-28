// Organisationsebenen: Spalte „SAP-OE“ und Auswahl der Ebenen auf der Startseite
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {loadApp, plain, root} = require('./load-app');

const HEUTE = [2026, 12, 17];
const demo = n => ({name: n, data: new Uint8Array(fs.readFileSync(path.join(root, 'testdaten', n)))});
/* Reiter, die ohne Browser zeichnen; Diagramme und Auswahllisten des Bereichs Personal brauchen einen */
const TABS = ['home', 'check', 'geb', 'org', 'frei', 'fc', 'plan', 'pcheck'];
const FELD = {labor: 'laborbereich', elab: 'elab', oe: 'oe', prof: 'professur'};

function lade() {
  const elemente = new Map(), get = loadApp({heute: HEUTE, elemente});
  get('uebernehme')([demo('Testdaten_Raumplanung.xlsx'), demo('Testdaten_Personalliste.xlsx')], true);
  return {get, elemente, S: get('S'), PS: get('PS')};
}
/** Alles, was die Reiter zeichnen, als Text; Attribute wie data-… bleiben enthalten */
function zeichneAlles({get, elemente, S}) {
  let t = '';
  for (const tab of TABS) { elemente.forEach(e => { e.innerHTML = ''; e.textContent = ''; }); S.tab = tab; get('renderAll')(); elemente.forEach(e => { t += '\n' + e.innerHTML + '\n' + e.textContent; }); }
  for (const f of ['freiCsv', 'forecastCsv', 'checkCsv']) t += '\n' + get(f)();
  try { return decodeURIComponent(t.replace(/%(?![0-9A-F]{2})/gi, '%25')); } catch { return t; }
}

test('Spalte „SAP-OE“: neue und frühere Überschrift werden erkannt, in der Anwendung heißt sie „SAP-OE“', () => {
  const get = loadApp(), kopf = h => plain(get('vertragsKopf')(['Name', 'Vorname', 'Beginn', 'Cluster', 'Laborbereich', h]));
  for (const h of ['SAP-OE', 'SAP OE', 'Organisationseinheit', 'OE']) assert.equal(kopf(h).oe, 5, h);
  const a = lade();
  assert.ok(a.PS.recs.some(r => r.oe));
  const t = zeichneAlles(a);
  assert.match(t, /SAP-OE/); assert.doesNotMatch(t, /Organisationseinheit/);
});

for (const [id, name] of [['labor', 'Laborbereich'], ['elab', 'Labor'], ['oe', 'SAP-OE'], ['prof', 'Professur']]) {
  test(`Ebene „${name}“ abgewählt: keine Ansicht, Ausgabe oder Prüfung nennt sie, danach ist alles wie vorher`, () => {
    const a = lade(), {get, S, PS} = a, vorher = zeichneAlles(a), befunde = [S.issues.length, PS.issues.length];
    const namen = [...new Set(S.personal.map(p => p[FELD[id]]).filter(Boolean))], andere = [...new Set(S.personal.flatMap(p => Object.values(FELD).filter(f => f !== FELD[id]).map(f => p[f])).filter(Boolean))].sort((x, y) => y.length - x.length);
    // Namen anderer Ebenen können den Namen enthalten, z. B. „Fachgebiet A (Musterbereich Nord)“
    const zaehle = t => { for (const x of andere) if (!namen.includes(x) && namen.some(n => x.includes(n))) t = t.replaceAll(x, '·'); return namen.filter(n => n !== 'Dekanat' && t.includes(n)); };   // „Dekanat“ gibt es auf mehreren Ebenen
    assert.ok(zaehle(vorher).length, 'mit der Ebene stehen ihre Einheiten da');
    get('wechsleEbene')(id, false);
    assert.deepEqual(zaehle(zeichneAlles(a)), []);
    get('wechsleEbene')(id, true);
    assert.deepEqual([S.issues.length, PS.issues.length], befunde);
  });
}

test('Labor abgewählt: seine Prüfungen entfallen, die übrigen bleiben', () => {
  const {get, PS} = lade(), art = () => new Set(PS.issues.map(i => i.check));
  assert.ok(art().has('Labor fehlt') && art().has('Laborbereich weicht von Laborbereich_alt ab'));
  get('wechsleEbene')('elab', false);
  assert.deepEqual([...art()].filter(c => /^Labor\b/.test(c)), []);
  assert.ok(!PS.issues.some(i => i.sheet === 'Labore'));
  assert.ok(art().has('Laborbereich fehlt') && art().has('Laborbereich weicht von Laborbereich_alt ab'));
});

test('Tabellen unter dem Cluster folgen der feinsten eingeschalteten Ebene', () => {
  const {get} = lade(), fein = () => get('feinsteEinheit')()?.name ?? null, namen = [fein()];
  for (const id of ['oe', 'elab', 'labor']) { get('wechsleEbene')(id, false); namen.push(fein()); }
  assert.deepEqual(namen, ['SAP-OE', 'Labor/Team', 'Bereich', null]);
  const unter = () => plain(get('einheitenUnterCluster')().map(e => e.id));
  assert.deepEqual(unter(), []);
  for (const id of ['oe', 'labor']) get('wechsleEbene')(id, true);
  assert.deepEqual(unter(), ['labor', 'oe'], 'Gliederungen der WiMi-Ausstattung ohne das abgewählte Labor');
});

test('Auswahl der Ebenen: alle an, der Cluster bleibt an, die Wahl übersteht einen Neustart', () => {
  const speicher = new Map(), start = () => { const get = loadApp(); get('globalThis').localStorage = {getItem: k => speicher.get(k) ?? null, setItem: (k, v) => speicher.set(k, String(v))}; get('ladeEbenen')(); return get; };
  const aus = get => plain(get('ausgeblendeteEbenen')().map(e => e.id));
  const a = start();
  assert.deepEqual(aus(a), []);
  a('schalteEbene')('elab', false); a('schalteEbene')('oe', false); a('schalteEbene')('cluster', false);
  assert.deepEqual(aus(a), ['elab', 'oe']);
  const b = start();
  assert.deepEqual(aus(b), ['elab', 'oe']);
  b('schalteEbene')('elab', true);
  assert.deepEqual(aus(start()), ['oe']);
  speicher.set([...speicher.keys()][0], '{kaputt');
  assert.deepEqual(aus(start()), [], 'unlesbarer Eintrag: alle Ebenen an');
});
