// Einheiten: Blätter „Cluster“, „Laborbereiche“ und „Labore“, Kürzel → Name, Prüfungen, ausgeblendete Spalten, Ebene in den Ansichten
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');
const {loadApp, plain} = require('./load-app');

const KOPF = ['Personalnummer', 'Name', 'Vorname', 'Mitarbeiterkreis', 'VZÄ', 'Vertragsart', 'Beginn', 'Vertragsende', 'Cluster', 'Organisationseinheit', 'Laborbereich_alt', 'Laborbereich', 'Labore'];
const BEREICHE = [['Abkürzung', 'Name', 'Sprecher', 'Stellvertretung'], ['NO', 'Bereich Nord', '0001', 'Buche, Kim'], ['SU', 'Bereich Süd/Mitte', '0002', null]];
const LABORE = [['Abkürzung', 'Name', 'Leitung/Sprecher*In', 'Laborbereich'], ['OPT', 'Labor Optik', '0001', 'NO'], ['ROB', 'Labor Robotik', '0002', 'SU']];
const person = (nr, name, alt, lb, lab, o = {}) => [nr, name, 'Kim', 'WiMi', 1, 'unbefristet', '01.01.2020', o.ende ?? null, 'C1', o.oe ?? 'OE ' + nr, alt, lb, lab];
const GUT = [person('0001', 'Ahorn', 'Bereich Nord', 'NO', 'OPT'), person('0002', 'Buche', 'Bereich Süd und Mitte', 'SU', 'ROB')];

/** App mit einer Personaldatei laden. versteckt: Überschriften der ausgeblendeten Spalten im Blatt Personal */
function lade({personen = GUT, bereiche = BEREICHE, labore = LABORE, kopf = KOPF, namen = ['Laborbereiche', 'Labore'], cluster, studierende, versteckt = [], blaetterVersteckt = {}, format, zellen = {}} = {}) {
  const wb = XLSX.utils.book_new(), dazu = (rows, name, weg) => { const ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = rows[0].map(h => weg.includes(h) ? {hidden: true, wch: 10} : {wch: 10}); if (format) for (const k in ws) if (k[0] !== '!') ws[k].z = format; if (name === 'Personal') Object.assign(ws, zellen); XLSX.utils.book_append_sheet(wb, ws, name); };
  dazu([kopf, ...personen], 'Personal', versteckt);
  if (bereiche) dazu(bereiche, namen[0], blaetterVersteckt.bereiche || []);
  if (labore) dazu(labore, namen[1], blaetterVersteckt.labore || []);
  if (cluster) dazu(cluster.rows || cluster, cluster.name || 'Cluster', []);
  if (studierende) dazu(studierende, 'Studierende', []);
  const elemente = new Map(), get = loadApp({heute: [2026, 12, 17], elemente});
  get('uebernehme')([{name: 'p.xlsx', data: new Uint8Array(XLSX.write(wb, {type: 'array', bookType: 'xlsx'}))}]);
  const PS = get('PS'), S = get('S');
  return {get, PS, S, elemente, rec: pnr => PS.recs.find(r => r.pnr === pnr), befunde: (check, sev) => plain(PS.issues.filter(i => i.check === check && (!sev || i.sev === sev)).map(i => i.msg)),
    zeichne: tab => { S.tab = tab; get('renderAll')(); }};
}
const EINHEIT = /Labor|Blatt|Spalte|Übertragung|Ausgeblendete/;

test('Kürzel werden in beiden Bereichen zum vollen Namen; Blattnamen und Spalte in Einzahl und Mehrzahl', () => {
  for (const [namen, spalte] of [[['Laborbereiche', 'Labore'], 'Labore'], [['Laborbereich', 'Labor'], 'Labor']]) {
    const {PS, S, rec} = lade({namen, kopf: KOPF.map(h => h === 'Labore' ? spalte : h)});
    assert.deepEqual([rec('0001').labor, rec('0001').elab, rec('0001').elabKz], ['Bereich Nord', 'Labor Optik', 'OPT']);
    assert.deepEqual(plain(S.personal.map(p => [p.laborbereich, p.elab])), [['Bereich Nord', 'Labor Optik'], ['Bereich Süd/Mitte', 'Labor Robotik']]);
    assert.deepEqual(plain(PS.issues.filter(i => i.sev !== 'I' && EINHEIT.test(i.check) && !/ArbAnteil|TrfGr|kw/.test(i.field)).map(i => i.msg)), [], 'stimmige Tabelle ohne Fehler und Warnungen');
  }
});

test('Kürzel des Laborbereichs für die Personalliste; ohne Kürzel im Blatt der Name', () => {
  const {get, rec} = lade({bereiche: [...BEREICHE.slice(0, 2), [null, 'Bereich Süd/Mitte', '0002', null]], personen: [...GUT.slice(0, 1), person('0002', 'Buche', '', 'Bereich Süd/Mitte', 'ROB'), person('0003', 'Eibe', '', 'Bereich Nord', 'OPT'), person('0004', 'Erle', '', null, 'OPT')]});
  assert.deepEqual(['0001', '0002', '0003', '0004'].map(p => get('laborKurz')(rec(p))), ['NO', 'Bereich Süd/Mitte', 'NO', '']);
});

test('Fehlende Zuordnung ist ein Fehler, bei ausgelaufenen Verträgen nicht', () => {
  const {befunde} = lade({personen: [...GUT, person('0003', 'Eibe', '', null, 'OPT'), person('0004', 'Erle', '', 'NO', null), person('0005', 'Esche', '', null, null, {ende: '31.12.2024'})]});
  assert.equal(befunde('Laborbereich fehlt', 'E').length, 1);
  assert.match(befunde('Laborbereich fehlt')[0], /Zu „Labor Optik“ gehört NO \(Bereich Nord\)/);
  assert.equal(befunde('Labor fehlt', 'E').length, 1);
});

test('Unbekanntes Kürzel und Labor eines anderen Laborbereichs sind Fehler', () => {
  const {befunde, rec} = lade({personen: [...GUT, person('0003', 'Eibe', '', 'SU', 'ROBO'), person('0004', 'Erle', '', 'NO', 'ROB'), person('0005', 'Esche', '', 'XX', 'opt')]});
  assert.match(befunde('Labor unbekannt', 'E')[0], /„ROBO“ steht nicht im Blatt „Labore“\. Gemeint ist vielleicht ROB \(Labor Robotik\)/);
  assert.equal(rec('0003').elab, 'ROBO (unbekannt)');
  assert.equal(befunde('Labor passt nicht zum Laborbereich', 'E').length, 1);
  assert.equal(befunde('Laborbereich unbekannt', 'E').length, 1);
  assert.equal(rec('0005').elab, 'Labor Optik', 'Groß- und Kleinschreibung zählt nicht');
});

test('Lücken in den Blättern sind Fehler, das Labor zählt trotzdem', () => {
  const {befunde, rec, S} = lade({labore: [...LABORE, [null, 'Labor Netze', '0001', 'NO'], ['MED', 'Labor Medien', null, null], ['LEE', null, '0001', 'NO']],
    personen: [...GUT, person('0003', 'Eibe', '', 'NO', 'Labor Netze'), person('0004', 'Erle', '', 'NO', 'MED'), person('0005', 'Esche', '', 'NO', 'LEE')]});
  const l = befunde('Labor: Angabe fehlt', 'E');
  assert.equal(l.length, 4);
  assert.match(l[0], /Abkürzung fehlt bei „Labor Netze“\. Der Eintrag wird trotzdem berücksichtigt/);
  assert.deepEqual(['0003', '0004', '0005'].map(p => rec(p).elab), ['Labor Netze', 'Labor Medien', 'LEE']);
  assert.equal(befunde('Labor unbekannt').length, 0);
  assert.ok(S.personal.some(p => p.elab === 'Labor Netze'));
});

test('Leitung und Stellvertretung: unbekannt, ausgeschieden, andere Einheit; doppelte und verwaiste Einträge', () => {
  const {befunde} = lade({personen: [...GUT, person('0003', 'Eibe', '', 'NO', 'OPT', {ende: '31.12.2024'})],
    bereiche: [BEREICHE[0], ['NO', 'Bereich Nord', '0099', 'Niemand, Nie'], ['SU', 'Bereich Süd/Mitte', 'Buche', null]],
    labore: [...LABORE, ['ROB', 'Labor Zwei', '0003', 'ZZ'], ['DRI', 'Labor Drei', '0001', 'NO']]});
  assert.equal(befunde('Laborbereich: Sprecher*in nicht gefunden', 'E').length, 2);
  assert.match(befunde('Laborbereich: Sprecher*in nicht gefunden')[1], /Der Name passt zu Kim Buche \(Pers\.-Nr\. 0002\)/);
  assert.equal(befunde('Laborbereich: Stellvertretung unklar', 'W').length, 1);
  assert.equal(befunde('Labor: Leitung nicht mehr beschäftigt', 'W').length, 1);
  assert.equal(befunde('Labor: Leitung aus anderer Einheit', 'W').length, 1);
  assert.equal(befunde('Labor: Abkürzung doppelt', 'E').length, 2);
  assert.equal(befunde('Labor: Laborbereich unbekannt', 'E').length, 1);
  assert.equal(befunde('Labor ohne Personen', 'I').length, 2);
});

test('Übertragung aus „Laborbereich_alt“: Abweichung ist ein Fehler, dazu eine Übersicht je altem Namen', () => {
  const {befunde} = lade({personen: [...GUT, person('0003', 'Eibe', 'Bereich Nord', 'SU', 'ROB'),
    ...['0004', '0005'].map(n => person(n, 'Erle' + n, 'Alter Name', 'SU', 'ROB')), person('0006', 'Esche', 'Alter Name', 'NO', 'OPT')]});
  const l = befunde('Laborbereich weicht von Laborbereich_alt ab', 'E');
  assert.equal(l.length, 2);
  assert.match(l[0], /Bisher „Bereich Nord“, jetzt SU .*Erwartet ist NO/);
  assert.match(l[1], /Bisher „Alter Name“, jetzt NO .*Erwartet ist SU/, 'umbenannt: das häufigste Kürzel gilt');
  const u = befunde('Übertragung Laborbereich: Übersicht', 'I');
  assert.ok(u.some(m => m.startsWith('„Bereich Nord“ → NO (1), SU (1)')) && u.some(m => m.includes('„Alter Name“ → SU (2), NO (1)') && m.includes('steht nicht im Blatt')));
});

test('Ausgeblendete Spalten werden ignoriert und genannt; „_alt“ dient auch ausgeblendet der Prüfung', () => {
  const personen = [...GUT, person('0003', 'Eibe', 'Bereich Nord', 'SU', 'ROB')];
  const alt = lade({personen, versteckt: ['Laborbereich_alt', 'Organisationseinheit']});
  assert.equal(alt.befunde('Laborbereich weicht von Laborbereich_alt ab', 'E').length, 1);
  assert.deepEqual(alt.befunde('Ausgeblendete Spalten'), ['Blatt „Personal“: Ausgeblendete Spalten werden ignoriert: Organisationseinheit.']);
  assert.equal(alt.rec('0001').oe, ''); assert.equal(alt.S.personal[0].oe, '');
  assert.equal(alt.rec('0001').beginn, alt.get('parseDate')('01.01.2020').v, 'die übrigen Spalten bleiben an ihrer Stelle');
  // eine ausgeblendete frühere Spalte neben der sichtbaren gleichen Namens
  const doppelt = lade({kopf: KOPF.map(h => h === 'Laborbereich_alt' ? 'Labor' : h), versteckt: ['Labor']});
  assert.equal(doppelt.rec('0001').elab, 'Labor Optik');
  // auch in den Blättern der Einheiten
  assert.equal(lade({blaetterVersteckt: {labore: ['Leitung/Sprecher*In']}}).befunde('Spalte fehlt', 'E').filter(m => m.includes('im Blatt „Labore“')).length, 1);
  // Andere „_alt“-Spalten ersetzen die eigentliche Spalte nicht
  assert.equal(lade({kopf: KOPF.map(h => h === 'Cluster' ? 'Cluster_alt' : h)}).rec('0001').cluster, '');
  assert.equal(lade({kopf: KOPF.filter(h => h !== 'Laborbereich_alt'), personen: GUT.map(p => p.filter((_, i) => i !== 10))}).befunde('Übertragung Laborbereich: nicht geprüft', 'I').length, 1);
});

test('Datumszellen mit Zahlenformat bleiben Excel-Tageszahlen', () => {
  const ws = XLSX.utils.aoa_to_sheet([KOPF, ...GUT.map(p => p.map((v, i) => i === 6 ? 43831 : v))]);
  for (const k of ['G2', 'G3']) ws[k].z = 'dd.mm.yyyy';
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Personal');
  const get = loadApp({heute: [2026, 12, 17]}); get('readWorkbook')(new Uint8Array(XLSX.write(wb, {type: 'array', bookType: 'xlsx'})), 'x');
  assert.equal(get('PS').recs[0].beginn, get('parseDate')('01.01.2020').v);
});

test('Texte und Wahrheitswerte in als Datum formatierten Zellen bleiben, wie sie sind', () => {
  const kopf = [...KOPF, 'kw'], personen = GUT.map((p, i) => [...p, i === 0]), stand = o => { const {PS, S} = lade({kopf, personen, ...o});
    return plain([PS.recs.map(({rawRow, ...r}) => r), PS.raw.einheiten, PS.issues, S.personal]); };
  const mit = stand({format: 'dd.mm.yyyy'});
  assert.doesNotMatch(JSON.stringify(mit), /Invalid Date/);
  assert.deepEqual(mit[0].map(r => [r.cluster, r.labor, r.elab, r.vart]), [['C1', 'Bereich Nord', 'Labor Optik', 'unbefristet'], ['C1', 'Bereich Süd/Mitte', 'Labor Robotik', 'unbefristet']]);
  assert.deepEqual(mit, stand({}), 'das Zahlenformat ändert nichts');
});

test('Labor aus einer Formel: Ergebnis zählt, 0 und leerer Text gelten als leer, Fehlerwerte werden mit Zelle gemeldet', () => {
  const personen = ['0001', '0002', '0003', '0004', '0005'].map(nr => person(nr, 'P' + nr, '', 'NO', 'x'));
  const {befunde, rec} = lade({personen, zellen: {M2: {t: 's', v: 'OPT', f: 'T(Z1)', z: 'dd.mm.yyyy'}, M3: {t: 'n', v: 0, f: 'Z99'}, M4: {t: 's', v: '', f: 'T(Z99)'}, M5: {t: 'e', v: 42, f: 'NA()'}, M6: {t: 'e', v: 23, f: 'INDIRECT("weg")'}}});
  assert.deepEqual(['0001', '0002', '0003', '0004', '0005'].map(p => rec(p).elab), ['Labor Optik', '', '', '', '']);
  assert.equal(befunde('Labor fehlt', 'E').length, 4);
  assert.equal(befunde('Labor unbekannt').length, 0);
  assert.deepEqual(befunde('Formel ohne Ergebnis', 'E'), ['Blatt „Personal“, Spalte M: 2 Formeln liefern keinen Wert (#NV, #BEZUG!): M5, M6. Diese Zellen zählen als leer.']);
  assert.deepEqual(lade().befunde('Formel ohne Ergebnis'), []);
});

test('Ein Labor gehört zu einem Cluster; ein Cluster darf Labore mehrerer Laborbereiche haben', () => {
  const in2 = p => p.map((v, i) => i === 8 ? 'C2' : v);
  assert.deepEqual(lade().befunde('Labor in mehreren Clustern'), [], 'C1 hat Labore aus zwei Laborbereichen');
  const mehr = [...GUT, person('0003', 'Eibe', '', 'NO', 'OPT')];
  const {befunde, PS} = lade({personen: [...mehr, in2(person('0004', 'Erle', '', 'NO', 'Labor Optik'))]});
  assert.equal(befunde('Labor in mehreren Clustern', 'E').length, 1);
  assert.match(befunde('Labor in mehreren Clustern')[0], /„Labor Optik“ verteilen sich aber auf 2: C1 \(2\), C2 \(1\)\. Eingetragen ist hier „C2“/);
  assert.equal(PS.issues.find(i => i.check === 'Labor in mehreren Clustern').pnr, '0004');
  assert.equal(lade({personen: [...GUT, in2(person('0004', 'Erle', '', 'NO', 'OPT'))]}).befunde('Labor in mehreren Clustern').length, 2, 'bei Gleichstand beide');
  assert.equal(lade({personen: [...GUT, in2(person('0004', 'Erle', '', 'NO', 'OPT', {ende: '31.12.2024'}))]}).befunde('Labor in mehreren Clustern').length, 0, 'ausgelaufene Verträge zählen nicht');
});

test('Ältere Datei ohne Blätter und Spalte: Ebene Labor entfällt, keine neuen Befunde', () => {
  const {S, PS, get, rec, elemente} = lade({bereiche: null, labore: null, kopf: KOPF.filter((_, i) => i !== 10 && i !== 12), personen: GUT.map(p => p.filter((_, i) => i !== 10 && i !== 12))});
  assert.equal(rec('0001').labor, 'NO', 'die Angabe bleibt, wie sie ist');
  assert.ok(!get('pebenen')(S.personal).some(e => e.id === 'elab'));
  assert.deepEqual(plain(PS.issues.filter(i => /Labor|Blatt fehlt|Übertragung/.test(i.check)).map(i => i.msg)), []);
  get('renderDetailList')();
  assert.doesNotMatch(elemente.get('#dtLists').innerHTML, /data-k="elab"/);
});

test('Fehlt eines der Blätter, ist das ein Fehler; das Kürzel bleibt lesbar', () => {
  const {befunde, rec} = lade({labore: null});
  assert.equal(befunde('Blatt fehlt', 'E').length, 1);
  assert.equal(rec('0001').elab, 'OPT');
});

test('Demodaten: jede Ansicht kennt die Ebene Labor mit vollem Namen, Filter und Planung', () => {
  const elemente = new Map(), get = loadApp({heute: [2026, 12, 17], elemente}), lies = n => ({name: n, data: new Uint8Array(fs.readFileSync(path.join(__dirname, '..', 'testdaten', n)))});
  get('uebernehme')(['Testdaten_Raumplanung.xlsx', 'Testdaten_Personalliste.xlsx'].map(lies));
  const S = get('S'), PS = get('PS'), zeichne = tab => { S.tab = tab; get('renderAll')(); }, von = id => elemente.get(id).innerHTML;
  get('fillElabSelect')();
  for (const [tab, id] of [['', '#dtElab'], ['plan', '#plElab'], ['fc', '#fcFilter']]) {
    if (tab) zeichne(tab);
    assert.match(von(id), /Labor Robotik/, tab); assert.doesNotMatch(von(id), />ROB</, tab);
  }
  S.nutz = {ebene: 'laborbereich', wahl: 'Musterbereich Süd'}; zeichne('org');
  assert.match(von('#nuListe'), />Labor<[^]*Labor Robotik/, 'Personen eines Laborbereichs mit ihrem Labor');
  S.nutz = {ebene: 'elab', wahl: ''}; zeichne('org');
  assert.match(von('#nuTable'), /Labor Netze<\/a><br><span class="note">Cluster B › Musterbereich West</, 'Labor mit Cluster und Laborbereich');
  assert.match(von('#nuTable'), /Labor Regelungstechnik/, 'auch das Labor ohne Abkürzung zählt');
  assert.match(get('freiCsv')().split('\n')[0], /Bereich;Labor\/Team;SAP-OE/);
  assert.match(get('forecastCsv')().split('\n')[0], /Bereich;Labor\/Team;SAP-OE/);
  // Filter
  elemente.get('#dtElab').value = encodeURIComponent('Labor Robotik'); get('fillElabSelect')();
  const gefiltert = get('detailRows')();
  assert.ok(gefiltert.length > 0 && gefiltert.every(r => r.elab === 'Labor Robotik'));
  assert.equal(elemente.get('#dtElab').value, encodeURIComponent('Labor Robotik'));
  S.fc.elab = 'Labor Robotik';
  assert.ok(get('forecastListe')().every(e => e.pl.elab === 'Labor Robotik'));
  // Suche, Leitung und Personen des Fensters
  assert.deepEqual(plain([...get('gsMatches')('robotik')].filter(x => x.type === 'elab').map(x => x.u.name)), ['Labor Robotik']);
  assert.equal(get('leitungText')('labore', 'Labor Robotik'), 'Leitung: Kim Platane');
  assert.ok(get('einheitPersonen')('elab', 'Cluster B', 'Labor Robotik', S.heute).length > 0);
  // Planung: Nachbesetzung übernimmt das Labor, neue Stelle nennt es selbst
  const SPLAN = get('SPLAN'), prev = PS.recs.find(r => r.elab === 'Labor Robotik');
  SPLAN.items.push({id: 1, type: 'nach', row: prev.row, vz: 1, beginn: S.heute + 100, ende: null}, {id: 2, type: 'neu', label: 'Neu', kreis: 'WiMi', cluster: 'Cluster B', elab: 'Labor Netze', vz: 1, beginn: S.heute, ende: null});
  get('planTouch')();
  assert.deepEqual(plain(get('planRecords')().filter(r => r.plan).map(r => r.elab)), ['Labor Robotik', 'Labor Netze']);
  // absichtliche Fehler der Demodaten
  for (const c of ['Labor fehlt', 'Labor unbekannt', 'Labor passt nicht zum Laborbereich', 'Laborbereich weicht von Laborbereich_alt ab', 'Labor: Angabe fehlt', 'Labor: Leitung nicht gefunden']) assert.ok(PS.issues.some(i => i.sev === 'E' && i.check === c), c);
});

/* Spalte „Typ“ */
const mitTyp = (rows, typen) => rows.map((z, i) => [...z, i ? typen[i - 1] ?? null : 'Typ']);
const T_BEREICHE = [...BEREICHE, ['DE', 'Dekanat', '0003', null], ['ME', 'Mechanik', '0004', null]], T_LABORE = [...LABORE, ['STU', 'Studienbüro', '0003', 'DE'], ['FER', 'Fertigung', '0004', 'ME']];
const T_PERSONEN = [...GUT, person('0003', 'Eibe', '', 'DE', 'STU'), person('0004', 'Linde', '', 'ME', 'FER')];
const getypt = (o = {}) => lade({personen: T_PERSONEN, bereiche: mitTyp(T_BEREICHE, ['Laborbereich', null, 'dekanat', 'Werkstätten']), labore: mitTyp(T_LABORE, ['Labor', null, 'Team', 'Teams']), ...o});

test('Typ: Einheiten heißen nach ihrem Typ, gemischte Listen „Bereich“ und „Labor/Team“, reine Listen nach dem einen Typ', () => {
  const {get, S, PS, elemente, befunde, zeichne} = getypt(), wort = (e, n) => get('ebenenWort')(e, n).name, von = id => elemente.get(id).innerHTML;
  assert.deepEqual([wort('labor'), wort('elab'), wort('elab', ['Studienbüro', 'Fertigung', '']), wort('elab', ['Labor Optik']), wort('laborbereich', ['Dekanat'])], ['Bereich', 'Labor/Team', 'Team', 'Labor', 'Dekanat']);
  assert.deepEqual(['Bereich Nord', 'Dekanat', 'Mechanik', '(ohne Bereich)'].map(n => get('typTitel')('labor', n)), ['Laborbereich Bereich Nord', 'Dekanat', 'Werkstatt Mechanik', '(ohne Bereich)']);
  assert.deepEqual(['Labor Optik', 'Studienbüro'].map(n => get('typTitel')('elab', n)), ['Labor Optik', 'Team Studienbüro']);
  assert.deepEqual([get('funktionText')('labore', 'Studienbüro'), get('funktionText')('bereiche', 'Mechanik'), get('funktionText')('bereiche', 'Bereich Nord')], ['Leitung des Teams Studienbüro', 'Leitung der Werkstatt Mechanik', 'Sprecher*in des Laborbereichs Bereich Nord']);
  assert.deepEqual([befunde('Labor: Typ fehlt', 'I').length, befunde('Laborbereich: Typ fehlt', 'I').length], [1, 1], 'leerer Typ ist nur ein Hinweis');
  assert.deepEqual(plain(PS.issues.filter(i => i.field === 'Typ' && i.sev !== 'I')), []);
  // Personenfenster, Fenster einer Einheit, Detailansicht
  get('$')('#dtCluster').options = [];
  for (const id of ['#pdClose', '#oeClose']) get('$')(id).focus = () => {};
  get('showPerson')(PS.recs.find(r => r.pnr === '0003').row);
  assert.match(von('#pdBody'), /<dt>Dekanat<\/dt><dd>Dekanat/); assert.match(von('#pdBody'), /<dt>Team<\/dt><dd>Studienbüro/); assert.match(von('#pdBody'), /Leitung des Teams Studienbüro/);
  get('showLab')('C1', 'Mechanik', PS.today);
  assert.match(von('#oeTitle'), /Werkstatt · /); assert.match(von('#oeBody'), /<th>Team<\/th>/);
  get('DT').group = 'elab'; get('renderDetail')();
  assert.match(von('#dtLists'), /› Team Studienbüro</); assert.match(von('#dtLab'), /Alle Bereiche/); assert.match(von('#dtElab'), /Alle Labore\/Teams/);
  // Räume und Planung
  zeichne('plan');
  assert.match(von('#plElab'), /Alle Labore\/Teams/);
  assert.match(get('freiCsv')().split('\n')[0], /Bereich;Labor\/Team;/);
  assert.deepEqual(plain(get('gsMatches')('fertigung').filter(x => x.type === 'elab').map(x => x.u.name)), ['Fertigung']);
});

test('Typ: ohne die Spalte gelten Laborbereich und Labor ohne Befund; unbekannter Typ ist ein Fehler, die Einheit zählt trotzdem', () => {
  const a = lade();
  assert.deepEqual([a.get('ebenenWort')('labor').name, a.get('ebenenWort')('elab').mehrzahl], ['Laborbereich', 'Labore']);
  assert.deepEqual(plain(a.PS.issues.filter(i => i.field === 'Typ')), []);
  const b = getypt({labore: mitTyp(T_LABORE, ['Labor', 'Labor', 'Gruppe', 'Team'])});
  assert.match(b.befunde('Labor: Typ unbekannt', 'E')[0], /Typ „Gruppe“ von „Studienbüro“ ist unbekannt\. Möglich sind Labor, Team\./);
  assert.equal(b.rec('0003').elab, 'Studienbüro'); assert.equal(b.get('typWort')('elab', 'Studienbüro').name, 'Labor');
  // eine neue Datei ohne Typ setzt die Bezeichnungen zurück
  const wb = XLSX.utils.book_new(); for (const [rows, name] of [[[KOPF, ...GUT], 'Personal'], [BEREICHE, 'Laborbereiche'], [LABORE, 'Labore']]) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  b.get('uebernehme')([{name: 'q.xlsx', data: new Uint8Array(XLSX.write(wb, {type: 'array', bookType: 'xlsx'}))}]);
  assert.equal(b.get('ebenenWort')('elab').name, 'Labor');
});

const CLUSTER = [['Abkürzung', 'Name'], ['C1', 'Cluster Eins'], ['C2', 'Cluster Zwei']];
const STUD = [['Studiengang', 'Cluster', 'Art', 'CNW', 'Studienplätze', 'Studierende'], ['Alpha', 'Cluster Eins', 'Bachelor', 5, 40, 100], ['Beta', 'c1', 'Master', 3, 20, 50]];

test('Blatt „Cluster“: Kürzel und voller Name in Personal und Studierende meinen denselben Cluster, in beiden Bereichen', () => {
  const voll = person('0003', 'Eibe', '', 'NO', 'OPT').map((v, i) => i === 8 ? 'cluster eins' : v);
  const {PS, S, rec, befunde} = lade({cluster: CLUSTER, studierende: STUD, personen: [...GUT, voll]});
  assert.deepEqual([rec('0001').cluster, rec('0001').clusterKz, rec('0003').cluster], ['Cluster Eins', 'C1', 'Cluster Eins']);
  assert.deepEqual(plain(PS.students.map(s => s.cluster)), ['Cluster Eins', 'Cluster Eins']);
  assert.deepEqual(plain(S.personal.map(p => p.cluster)), ['Cluster Eins', 'Cluster Eins', 'Cluster Eins']);
  for (const c of ['Cluster ohne Personal', 'Cluster unbekannt', 'Blatt nicht erkannt', 'Blatt nicht ausgewertet', 'Labor in mehreren Clustern']) assert.deepEqual(befunde(c), [], c);
  assert.equal(befunde('Cluster ohne Personen', 'I').length, 1, 'Cluster Zwei');
});

test('Cluster: Auswahllisten mit vollem Namen, ebenso Überschriften, Summenzeilen und Personenfenster; Zeilen nur mit Kürzel', () => {
  const {elemente, get, PS} = lade({cluster: CLUSTER, studierende: STUD});
  get('$')('#dtCluster').options = [];
  for (const id of ['#pdClose', '#oeClose']) get('$')(id).focus = () => {};
  get('renderDetail')();
  const html = id => elemente.get(id).innerHTML, ohneTitel = t => t.replace(/ title="[^"]*"/g, '').replace(/ data-[a-z]+="[^"]*"/g, '');
  assert.match(html('#dtCluster'), /<option>Cluster Eins<\/option>/);
  assert.match(html('#dtLab'), />Cluster Eins › Bereich Nord</);
  for (const id of ['#dtLists', '#dtLabTable']) { assert.match(ohneTitel(html(id)), /\bC1\b/, id); assert.doesNotMatch(ohneTitel(html(id)), /Cluster Eins/, id); }
  elemente.get('#dtCluster').value = 'Cluster Eins'; get('renderDetail')();
  assert.match(elemente.get('#dtRatioTitle').textContent, /Cluster Eins$/);
  assert.match(elemente.get('#dtLabTitle').textContent, /Cluster Eins/);
  assert.match(html('#dtLabTable'), /<td>Cluster Eins gesamt/);
  elemente.get('#dtCluster').value = ''; get('DT').group = 'lab'; get('renderDetailList')();
  assert.match(html('#dtLists'), /<summary>[^]*?>Cluster Eins › Bereich Nord</, 'Gruppenüberschrift');
  assert.match(html('#dtRatio'), /150 Studierende/, 'beide Schreibweisen der Studierenden zählen');
  get('showPerson')(PS.recs[0].row);
  assert.match(html('#pdBody'), /<dt>Cluster<\/dt><dd>Cluster Eins<\/dd>/);
  get('showCluster')('Cluster Eins', PS.today);
  assert.match(html('#oeTitle'), /^Cluster Eins /);
  assert.match(html('#oeBody'), /<td title="Bereich Nord">NO<\/td>/, 'Laborbereich in der Personenliste als Kürzel');
  assert.doesNotMatch(ohneTitel(html('#oeBody')), /Bereich Nord/);
  get('showLab')('Cluster Eins', 'Bereich Nord', PS.today);
  assert.match(html('#oeTitle'), /Laborbereich · Cluster Eins</);
});

test('Lücken im Blatt „Cluster“ und unbekannte Kürzel sind Fehler, der Eintrag zählt trotzdem', () => {
  const p = (nr, cl) => person(nr, 'Eibe', '', 'NO', 'OPT').map((v, i) => i === 8 ? cl : v);
  const {befunde, rec, get} = lade({cluster: [CLUSTER[0], ['C1', null], [null, 'Cluster Zwei'], ['CX', 'Cluster X'], ['CX', 'Cluster Y']], studierende: [STUD[0], ['Alpha', 'C9', 'Bachelor', 5, 40, 100]], personen: [...GUT, p('0003', 'Cluster Zwei'), p('0004', 'C7')]});
  assert.equal(befunde('Cluster: Angabe fehlt', 'E').length, 2);
  assert.equal(befunde('Cluster: Abkürzung doppelt', 'E').length, 2);
  assert.equal(befunde('Cluster unbekannt', 'E').length, 2, 'Person und Studiengang');
  assert.deepEqual([rec('0001').cluster, rec('0003').cluster, rec('0004').cluster], ['C1', 'Cluster Zwei', 'C7 (unbekannt)']);
  assert.deepEqual(plain(['Energie', 'Cluster Zwei'].map(get('clusterTitel'))), ['Cluster Energie', 'Cluster Zwei']);
  assert.equal(get('clusterKurz')('Cluster Zwei'), 'Cluster Zwei', 'ohne Kürzel der Name');
});

test('Ohne Blatt „Cluster“ bleibt die Angabe, ohne neue Befunde; ein Blatt der Studiengänge ist kein Clusterblatt', () => {
  const ohne = lade({studierende: STUD});
  assert.equal(ohne.rec('0001').cluster, 'C1');
  assert.deepEqual(plain(ohne.PS.issues.filter(i => /^Cluster( unbekannt|:)|Blatt/.test(i.check)).map(i => i.msg)), []);
  const {PS} = lade({cluster: {name: 'Studiengänge je Cluster', rows: [['Abkürzung', 'Studiengang', 'Cluster', 'Studierende'], ['ALP', 'Alpha', 'C1', 10]]}});
  assert.equal(PS.raw.einheiten.cluster, undefined);
  assert.equal(PS.students.length, 1);
});

test('Gespeicherte Planung: neue Stelle findet ihren Cluster über Kürzel und vollen Namen', () => {
  const {get} = lade({cluster: CLUSTER}), neu = cluster => ({type: 'neu', kreis: 'WiMi', cluster, beginn: '2027-04-01', ende: null, vz: 1});
  assert.deepEqual(plain(get('planFromJson')({items: ['C1', 'Cluster Eins', 'Fremd'].map(neu)}).items.map(i => i.cluster)), ['Cluster Eins', 'Cluster Eins', 'Fremd']);
});
