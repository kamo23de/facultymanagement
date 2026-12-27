// Vergleichswerte der beiden Ausgangsanwendungen für die Demodaten, Stichtag 17.12.2026.
// Erfasst wurden sie mit dem Stand vor der Zusammenführung: Raumplanung b73af77, Personalplanung 65e5fe9. Beide Commits
// liegen in der Historie dieses Repositorys; als Ordner der Anwendung z. B.  git worktree add ../personal-alt 65e5fe9
// Der Test referenz.test.js erfasst sie mit dem aktuellen Stand neu und vergleicht.
//
// Aufruf nur bei einer gewollten Änderung:  node tests/referenz/erfassen.js raeume|personal [Ordner der Anwendung]
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const HEUTE = [2026, 12, 17];
const DATEI = art => path.join(__dirname, art + '.json');
const plain = o => JSON.parse(JSON.stringify(o));
const kurz = t => crypto.createHash('sha256').update(t).digest('hex').slice(0, 16);
const zaehle = (liste, f) => { const o = {}; for (const x of liste) { const k = f(x); o[k] = (o[k] || 0) + 1; } return Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1)); };
const r2 = x => Math.round(x * 100) / 100;

/** Raumplanung: Kennzahlen, vollständiges Modell und die gezeichneten Inhalte aller Reiter (als Prüfsummen) */
function erfasseRaeume(app = root) {
  const elemente = new Map(), get = require(path.join(app, 'tests', 'load-app.js')).loadApp({heute: HEUTE, elemente});
  const S = get('S'), demo = n => ({name: n, data: new Uint8Array(fs.readFileSync(path.join(root, 'testdaten', n)))});
  get('uebernehme')([demo('Testdaten_Raumplanung.xlsx'), demo('Testdaten_Personalliste.xlsx')], true);
  const sum = f => r2(S.raeume.reduce((t, r) => t + (f(r) || 0), 0)), frei = get('freiwerdend')(S.raeume, S.heute);
  const out = {
    kennzahlen: {raeume: S.raeume.length, flaeche: sum(r => r.flaeche), soll: sum(r => r.soll), belegt: sum(r => r.belegt), personen: S.personal.length,
      jeGebaeude: zaehle(S.raeume, r => r.geb), befunde: zaehle(S.issues, i => `${i.sev} ${i.thema}`), zuordnung: Object.fromEntries(Object.entries(S.abgleichP).map(([k, v]) => [k, v.length])),
      frei: zaehle(frei, e => get('semesterName')(get('semesterNr')(e.ab ?? e.frei ?? e.tag ?? 0))), bilanz: plain(get('bilanzSumme')(S.bilanz))},
    modell: {}, ansichten: {}, csv: {}
  };
  const ohneZyklen = v => { const g = new WeakSet(); return JSON.stringify(v, (k, x) => { if (k === 'pl' && x) return x.id; if (x && typeof x === 'object') { if (g.has(x)) return '*'; g.add(x); } return x; }); };
  for (const k of ['raeume', 'personal', 'bilanz', 'issues', 'abgleich']) out.modell[k] = kurz(ohneZyklen(S[k]));
  // Alle Reiter zeichnen, Organisation auf jeder Ebene, Gebäude einzeln
  const merke = name => { for (const [sel, e] of elemente) if (e.innerHTML) out.ansichten[`${name} ${sel}`] = kurz(e.innerHTML); elemente.forEach(e => { e.innerHTML = ''; }); };
  elemente.forEach(e => { e.innerHTML = ''; });
  const zeichne = (name, tab, aendern = () => {}) => { S.tab = tab; aendern(); get('renderAll')(); merke(name); };
  for (const t of ['check', 'campus', 'geb', 'bil', 'frei', 'fc', 'plan']) zeichne(t, t);
  for (const e of ['laborbereich', 'elab', 'cluster', 'oe', 'professur']) zeichne('org ' + e, 'org', () => { S.nutz = {ebene: e, wahl: ''}; });
  for (const g of Object.keys(out.kennzahlen.jeGebaeude)) zeichne('geb ' + g, 'geb', () => { S.geb = g; });
  for (const r of S.raeume.filter((x, i) => i % 25 === 0)) { elemente.get('#raumDlg') || get('$')('#raumDlg'); elemente.get('#raumDlg').showModal = () => {}; get('zeigeRaum')(r.key); merke('raum ' + r.key); }
  for (const f of ['checkCsv', 'bilanzCsv', 'freiCsv', 'forecastCsv']) out.csv[f] = kurz(get(f)());
  return out;
}

/** Personalplanung: Bestand, Lehre und Befunde je Semester. Nur Zahlen, damit sie den Umzug der Oberfläche überdauern. */
function erfassePersonal(app = root) {
  const get = require(path.join(app, 'tests', 'load-app.js')).loadApp(), S = get('PS');
  S.today = get('toDay')(...HEUTE);
  get('readWorkbook')(fs.readFileSync(path.join(app, 'testdaten', 'Testdaten_Personalplanung.xlsx')), 'Testdaten');
  get('runChecks')();
  const tage = {heute: S.today};
  for (let j = 2027; j <= 2032; j++) { tage['SS ' + j] = get('toDay')(j, 3, 1); tage['WS ' + j] = get('toDay')(j, 9, 1); }
  const out = {datensaetze: S.recs.length, studiengaenge: S.students.length, befunde: zaehle(S.issues, i => `${i.sev} ${i.check}`), bestand: {}, lehre: {}, zeitkonto: null};
  for (const nach of [false, true]) for (const mass of ['koepfe', 'vzae']) for (const [name, D] of Object.entries(tage)) {
    S.refill = nach; S.measure = mass;
    const s = get('snapshot')(D);
    out.bestand[`${name}, ${mass}${nach ? ', mit offenen Stellen' : ''}`] = {gesamt: s.total, besetzt: s.b, offen: s.v, kreis: plain(s.byKreis), cluster: plain(s.byCluster)};
  }
  S.refill = false; S.measure = 'koepfe';
  for (const [name, D] of Object.entries(tage)) {
    const aktiv = get('used')().filter(r => get('isActive')(r, D)), zahlen = o => Object.fromEntries(Object.entries(plain(o)).filter(([, v]) => typeof v === 'number'));
    out.lehre[name] = {lvvo: zahlen(get('capStats')(aktiv, D)), deputat: zahlen(get('capStats')(aktiv, D, 'deputat')), verpflichtung: zahlen(get('lvvoStats')(aktiv, D))};
  }
  const konten = plain(get('usedBase')().map(r => [r.row, get('zeitkonto')(r)]));
  out.zeitkonto = kurz(JSON.stringify(konten, (k, v) => typeof v === 'object' || typeof v === 'number' ? v : undefined));
  return plain(out);
}

const ARTEN = {raeume: erfasseRaeume, personal: erfassePersonal};
module.exports = {ARTEN, DATEI};
if (require.main === module) {
  const [art, app] = process.argv.slice(2);
  fs.writeFileSync(DATEI(art), JSON.stringify(ARTEN[art](app && path.resolve(app)), null, 1) + '\n');
  console.log(DATEI(art), 'geschrieben');
}
