// Professur: Ebene aus der Personalliste, Abgleich mit der Spalte „Professur“ der Flächenliste
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');
const {loadApp, plain} = require('./load-app');

const PL = ['Personalnummer', 'Name', 'Vorname', 'Mitarbeiterkreis', 'VZÄ', 'Vertragsart', 'Beginn', 'Vertragsende', 'Cluster', 'Organisationseinheit', 'Laborbereich', 'Professur'];
/** AA 0001: Ahorn (Professur Optik) und Buche (Professur Physik); AA 0002: Eibe ohne Professur; AA 0003: Zeder fehlt in der Personalliste */
function lade({profPl = true, leer = false, profFl = ['Professur Optik', 'Professur Akustik', 'Professur Gast']} = {}) {
  const elemente = new Map(), get = loadApp({heute: [2026, 12, 17], elemente});
  const datei = (name, blaetter) => { const wb = XLSX.utils.book_new(); for (const [n, rows] of Object.entries(blaetter)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n); return {name, data: new Uint8Array(XLSX.write(wb, {type: 'array', bookType: 'xlsx'}))}; };
  const sitzt = (raum, n) => ['AA', `${raum}, Büroraum`, 'Büroraum', n, 'Kim', 'OE'];
  const vertrag = (nr, n, prof) => [nr, n, 'Kim', 'WiMi', 1, 'unbefristet', '01.01.2020', '', 'C1', 'OE 1', 'B1', leer ? '' : prof].slice(0, profPl ? 12 : 11);
  get('uebernehme')([datei('r.xlsx', {
    P: [['Gebäude', 'Raum', 'Bezeichnung', 'Nachname', 'Vorname', 'Org-Einheit'], sitzt('AA 0001', 'Ahorn'), sitzt('AA 0001', 'Buche'), sitzt('AA 0002', 'Eibe'), sitzt('AA 0003', 'Zeder')],
    F: [['Raum-Nr.', 'Raumbezeichnung', 'Soll Arbeitsplätze', 'Belegte', 'Freie'], ['AA 0001', 'Büroraum', 3, 2, 1], ['AA 0002', 'Büroraum', 1, 1, 0], ['AA 0003', 'Büroraum', 1, 1, 0]],
    L: [['Raum-Nr.', 'Raumbez.', 'Anteilige Nutzungsfläche [m²]', 'Professur'], ['AA 0001', 'Büroraum', 30, profFl[0]], ['AA 0002', 'Büroraum', 10, profFl[1]], ['AA 0003', 'Büroraum', 10, profFl[2]],
      ['SB 0004', 'Labor', 50, 'Professur Optik']]}),
  datei('p.xlsx', {Personal: [PL.slice(0, profPl ? 12 : 11), vertrag('1', 'Ahorn', 'Professur Optik'), vertrag('2', 'Buche', 'Professur Physik'), vertrag('3', 'Eibe', '')]})]);
  const S = get('S'), html = tab => { S.tab = tab; get('renderAll')(); return [...elemente.values()].map(e => e.innerHTML || '').join('\n'); };
  return {get, S, html, elemente, raum: k => S.raeume.find(r => r.key === k)};
}

test('Professur aus der Personalliste ist eine Ebene der Raumnutzung: Organisation, Raumliste, Freie Plätze', () => {
  const {get, S, html, raum} = lade();
  assert.deepEqual(plain(get('raumEinheiten')(raum('AA0001'), 'professur')), ['Professur Optik', 'Professur Physik']);
  assert.deepEqual(plain(get('raumEinheiten')(raum('SB0004'), 'professur')), [], 'die Flächenliste ordnet keine Einheit zu');
  assert.match(html('org'), /data-nuebene="professur"[^>]*>Professuren</);
  S.nutz = {ebene: 'professur', wahl: ''};
  const seite = html('org');
  for (const t of ['Professur Optik', 'Professur Physik', 'ohne Angabe']) assert.ok(seite.includes(t), t);
  assert.match(html('geb'), /<th[^>]*>Professur/);
  assert.match(get('freiCsv')().split('\n')[0], /Organisationseinheit;Professur/);
});

test('Ohne Spalte „Professur“ in der Personalliste entfällt die Ebene, der Abgleich wird als Hinweis gemeldet', () => {
  const {get, S, html} = lade({profPl: false});
  S.nutz = {ebene: 'professur', wahl: ''};
  const seite = html('org');
  assert.doesNotMatch(seite, /Professuren/);
  assert.equal(S.nutz.ebene, 'laborbereich');
  assert.doesNotMatch(get('freiCsv')().split('\n')[0], /Professur/);
  const prof = S.issues.filter(i => i.thema === 'Abgleich Professur');
  assert.deepEqual(plain(prof.map(i => i.sev)), ['I']);
  assert.match(prof[0].msg, /für 4 Räume eine Professur, die Personalliste nennt keine/);
  assert.ok(!S.abgleich.some(p => p.id === 'professur'));
});

test('Spalte „Professur“ vorhanden, aber leer: keine Ebene, kein Abgleich, keine Spalte im Bereich Personal', () => {
  const {get, S, html, elemente} = lade({leer: true});
  assert.doesNotMatch(html('org'), /Professuren/);
  assert.doesNotMatch(get('freiCsv')().split('\n')[0], /Professur/);
  assert.deepEqual(plain(S.issues.filter(i => i.thema === 'Abgleich Professur').map(i => i.sev)), ['I'], 'nur der Hinweis, dass der Abgleich entfällt');
  get('DT').expanded = true; get('renderDetailList')();
  assert.doesNotMatch(elemente.get('#dtLists').innerHTML, /data-k="prof"/);
});

test('Abgleich: Professur der Flächenliste gegen die Personen im Raum, mit Übersichtszeile', () => {
  const {S} = lade({profFl: ['professur optik', 'Professur Akustik', 'Professur Gast']});
  const befunde = plain(S.issues.filter(i => i.thema === 'Abgleich Professur').map(i => [i.sev, i.raum, i.msg]).sort((a, b) => a[1].localeCompare(b[1])));
  assert.deepEqual(befunde, [
    ['I', 'AA 0001', 'Andere Schreibweise: Professur „professur optik“ in der Flächenliste, „Professur Optik“ in der Personalliste.'],
    ['W', 'AA 0002', 'Professur laut Flächenliste „Professur Akustik“; den Personen im Raum ist laut Personalliste keine Professur zugeordnet.']
  ], 'AA 0003 (Person fehlt in der Personalliste) und SB 0004 (ohne Personen) sind nicht vergleichbar');
  assert.deepEqual(plain(S.abgleich.find(p => p.id === 'professur')), {id: 'professur', a: 'L', b: 'Personal', verglichen: 2, gleich: 0, abweichend: 2, offen: 0});
});

test('Abweichende Professur; Räume ohne Eintrag in der Flächenliste werden nicht verglichen', () => {
  const {S, raum} = lade({profFl: ['Professur Akustik', '', '']});
  assert.ok(S.issues.some(i => i.sev === 'W' && i.raum === 'AA 0001' && i.msg === 'Professur laut Flächenliste „Professur Akustik“, laut Personalliste: Professur Optik, Professur Physik.'));
  assert.equal(raum('AA0002').professurFl, undefined);
});

test('Raumfenster nennt Professur der Personen und laut Flächenliste', () => {
  const {get, elemente} = lade();
  elemente.set('#raumDlg', {showModal() {}});
  get('zeigeRaum')('AA0001');
  const t = elemente.get('#rdBody').innerHTML;
  assert.match(t, /<dt>Professur<\/dt><dd>Professur Optik, Professur Physik<\/dd>/);
  assert.match(t, /<dt>Professur laut Flächenliste<\/dt><dd>Professur Optik<\/dd>/);
});

test('Bereich Personal: Spalte „Professur“ in der erweiterten Detailansicht und im CSV, Personenfenster', () => {
  const {get, elemente} = lade(), PS = get('PS'), DT = get('DT');
  const kopf = () => { get('renderDetailList')(); return elemente.get('#dtLists').innerHTML; };
  assert.doesNotMatch(kopf(), /data-k="prof"/);
  DT.expanded = true;
  assert.match(kopf(), /data-k="prof"/);
  const r = PS.recs.find(x => x.name === 'Ahorn');
  assert.equal(r.prof, 'Professur Optik');
  elemente.set('#pdClose', {focus() {}});
  get('showPerson')(r.row);
  assert.match(elemente.get('#pdBody').innerHTML, /<dt>Professur<\/dt><dd>Professur Optik<\/dd>/);
  get('showPerson')(PS.recs.find(x => x.name === 'Eibe').row);
  assert.doesNotMatch(elemente.get('#pdBody').innerHTML, /<dt>Professur<\/dt>/, 'ohne Eintrag keine Zeile');
});

/** Demodaten: Personalliste mit Professuren, Forecast mit Einträgen */
function demo() {
  const elemente = new Map(), get = loadApp({heute: [2026, 12, 17], elemente}), lies = n => ({name: n, data: new Uint8Array(fs.readFileSync(path.join(__dirname, '..', 'testdaten', n)))});
  get('uebernehme')(['Testdaten_Raumplanung.xlsx', 'Testdaten_Personalliste.xlsx'].map(lies));
  const S = get('S'), html = tab => { S.tab = tab; get('renderAll')(); return [...elemente.values()].map(e => e.innerHTML || '').join('\n'); };
  return {get, S, html, elemente};
}

test('Raum-Forecast: Spalte, Filter und CSV-Spalte „Professur“, nur wenn die Personalliste sie nennt', () => {
  const {get, S, html, elemente} = demo();
  S.fc.ziel = get('semesterEnde')(get('semesterNr')(S.heute) + 12);
  html('fc');
  assert.match(elemente.get('#fcFilter').innerHTML, /data-fcwahl="prof"/);
  assert.match(elemente.get('#fcListe').innerHTML, /data-sort="fcListe:prof"/);
  assert.match(get('forecastCsv')().split('\n')[0], /Organisationseinheit;Professur;Grund/);
  const alle = get('forecastListe')().length, prof = get('forecastListe')().find(e => e.pl.professur).pl.professur;
  S.fc.prof = prof;
  const gefiltert = plain(get('forecastListe')().map(e => e.pl.professur));
  assert.ok(gefiltert.length > 0 && gefiltert.length < alle && gefiltert.every(p => p === prof));
  html('fc');
  assert.match(elemente.get('#fcFilter').innerHTML, /<option value="\(ohne Professur\)">\(ohne Professur\)<\/option><\/select>/);
  S.fc.prof = '(ohne Professur)';
  const ohneProf = plain(get('forecastListe')().map(e => e.pl.professur));
  assert.ok(ohneProf.length > 0 && ohneProf.every(p => !p), 'nur Einträge ohne Professur');
  S.fc.prof = '';
  assert.equal(ohneProf.length, get('forecastListe')().filter(e => !e.pl.professur).length, 'genau die Einträge ohne Professur');

  const ohne = lade({profPl: false});
  ohne.S.fc.prof = 'Professur Optik';   // ein Rest aus einer früheren Auswahl
  const seite = ohne.html('fc');
  assert.doesNotMatch(seite, /data-fcwahl="prof"|fcListe:prof/);
  assert.equal(ohne.S.fc.prof, '');
  assert.doesNotMatch(ohne.get('forecastCsv')().split('\n')[0], /Professur/);
});

test('Neue Stelle: Professuren je Cluster zur Auswahl; die Planstelle trägt die Professur in Forecast und Raumnutzung', () => {
  const {get, S} = demo(), PS = get('PS'), SPLAN = get('SPLAN');
  const cluster = PS.recs.find(r => r.prof).cluster, liste = plain(get('unitsInCluster')(cluster, 'prof'));
  assert.ok(liste.length > 1 && liste.every(p => PS.recs.some(r => r.prof === p && r.cluster === cluster)));
  SPLAN.items.push({id: SPLAN.seq++, type: 'neu', label: 'Neue Stelle', kreis: 'WiMi', cluster, oe: '', labor: '', prof: liste[0], beginn: S.heute + 10, ende: null, vz: 1, kw: false});
  get('planTouch')();
  const r = get('planRecords')().find(x => x.plan && x.plan.type === 'neu');
  assert.equal(r.prof, liste[0]);
  assert.equal(plain(get('planStellen')()).find(z => z.stelle.type === 'neu').pl.professur, liste[0]);
  const nach = PS.recs.find(x => x.prof && x.ende != null);
  SPLAN.items.push({id: SPLAN.seq++, type: 'nach', row: nach.row, beginn: nach.ende + 1, ende: null, vz: 1, label: 'Nachbesetzung'});
  get('planTouch')();
  assert.equal(get('planRecords')().find(x => x.plan && x.plan.type === 'nach').prof, nach.prof, 'Nachbesetzung übernimmt die Professur');
});

test('Detailansicht: Filter „Professur“ nur mit Professuren in der Personalliste, Liste je Auswahl', () => {
  const {get, elemente} = lade(), $ = get('$');
  get('fillProfSelect')();
  assert.match(elemente.get('#dtProf').innerHTML, /Alle Professuren.*Professur Optik.*Professur Physik.*\(ohne Professur\)/s);
  $('#dtProf').value = encodeURIComponent('Professur Optik');
  assert.deepEqual(plain(get('detailRows')().map(r => r.name)), ['Ahorn']);
  $('#dtProf').value = encodeURIComponent('(ohne Professur)');
  assert.deepEqual(plain(get('detailRows')().map(r => r.name)), ['Eibe']);

  const ohne = lade({profPl: false});
  ohne.get('fillProfSelect')();
  assert.equal(ohne.elemente.get('#dtProf').innerHTML, '<option value="">Alle Professuren</option>', 'keine Einträge; das Feld ist ausgeblendet');
  assert.equal(ohne.get('$')('#dtProf').value, '');
});

test('Kapazität und Lehrverpflichtung: Filter „Professur“ nur mit Professuren in der Personalliste', () => {
  const {get, elemente} = lade(), $ = get('$');
  assert.equal(get('fillProfAuswahl')('lvProf', 'lvProfCtl', () => true), null);
  assert.match(elemente.get('#lvProf').innerHTML, /Alle Professuren.*Professur Optik.*Professur Physik.*\(ohne Professur\)/s);
  $('#lvProf').value = encodeURIComponent('Professur Physik');
  assert.equal(get('fillProfAuswahl')('lvProf', 'lvProfCtl', () => true), 'Professur Physik');
  assert.equal(get('fillProfAuswahl')('lvProf', 'lvProfCtl', r => r.name !== 'Buche'), null, 'nicht mehr in der Auswahl → zurückgesetzt');

  const ohne = lade({profPl: false});
  assert.equal(ohne.get('fillProfAuswahl')('capProf', 'capProfCtl', () => true), null);
  assert.equal(ohne.elemente.get('#capProf').innerHTML, '<option value="">Alle Professuren</option>');
});

test('Stellenplan: Wirkung Ist/Plan lässt sich auf eine Professur einschränken', () => {
  const {get} = lade(), D = get('PS').today;
  assert.equal(get('snapshot')(D).b, 3);
  assert.equal(get('snapshot')(D, null, r => get('profOf')(r) === 'Professur Optik').b, 1);
  assert.equal(get('snapshot')(D, null, r => get('profOf')(r) === '(ohne Professur)').b, 1);
});

test('Raum-Forecast: Filter „Cluster“ schränkt Liste, Laborbereiche und Professuren ein', () => {
  const {get, S, html, elemente} = demo();
  S.fc.ziel = get('semesterEnde')(get('semesterNr')(S.heute) + 12);
  html('fc');
  assert.match(elemente.get('#fcFilter').innerHTML, /data-fcwahl="cl"/);
  const alle = get('forecastListe')();
  const cl = alle.find(e => e.pl.cluster).pl.cluster;
  S.fc.cl = cl;
  const gefiltert = get('forecastListe')();
  assert.ok(gefiltert.length > 0 && gefiltert.length < alle.length && gefiltert.every(e => e.pl.cluster === cl));
  const fremd = S.personal.find(p => p.cluster && p.cluster !== cl && p.laborbereich && !S.personal.some(q => q.cluster === cl && q.laborbereich === p.laborbereich));
  S.fc.lab = fremd.laborbereich;
  html('fc');
  assert.equal(S.fc.lab, '', 'Laborbereich aus einem anderen Cluster entfällt');
  assert.doesNotMatch(elemente.get('#fcFilter').innerHTML, new RegExp(`value="${fremd.laborbereich}"`));
});

test('Raumbelegung: Filter „Cluster“ schränkt Personen und Räume ein', () => {
  const {get, S, html, elemente} = demo();
  html('plan');
  assert.match(elemente.get('#plCl').innerHTML, /Alle Cluster.*Cluster A.*Cluster B/s);
  const knoepfe = () => (elemente.get('#plPersonen').innerHTML.match(/data-plp=/g) || []).length;
  const raeume = () => (elemente.get('#plRaeume').innerHTML.match(/data-plraum=/g) || []).length;
  S.plan.nurFrei = false; html('plan');
  const alleP = knoepfe(), alleR = raeume();
  S.plan.cl = 'Cluster A'; html('plan');
  assert.ok(knoepfe() > 0 && knoepfe() < alleP, 'weniger Personen');
  assert.ok(raeume() > 0 && raeume() < alleR, 'weniger Räume');
  S.plan.cl = 'Gibt es nicht'; html('plan');
  assert.equal(S.plan.cl, '', 'unbekannter Cluster entfällt');
});

test('Raumbelegung: Filter „Professur“ mit „(ohne Professur)“, eingeschränkt auf den Cluster', () => {
  const {S, html, elemente} = demo();
  S.plan.nurFrei = false; html('plan');
  assert.match(elemente.get('#plProf').innerHTML, /Alle Professuren.*Musterprofessur.*\(ohne Professur\)<\/option>$/s);
  const knoepfe = () => (elemente.get('#plPersonen').innerHTML.match(/data-plp=/g) || []).length;
  const raeume = () => (elemente.get('#plRaeume').innerHTML.match(/data-plraum=/g) || []).length;
  const alleP = knoepfe(), alleR = raeume();
  S.plan.prof = 'Musterprofessur Physik Nord'; html('plan');
  assert.ok(knoepfe() > 0 && knoepfe() < alleP && raeume() < alleR);
  const leer = () => [...elemente.get('#plRaeume').innerHTML.matchAll(/<div class="plraum[^]*?(?=<div class="plraum|$)/g)].filter(m => !/data-plp=/.test(m[0])).length;
  assert.equal(leer(), 0, 'keine Räume ohne Personen bei gewählter Professur');
  S.plan.prof = ''; S.plan.cl = 'Cluster A'; html('plan');
  assert.equal(leer(), 0, 'auch beim Cluster-Filter keine Räume ohne Personen');
  S.plan.cl = '';
  S.plan.prof = '(ohne Professur)'; html('plan');
  const ohne = knoepfe();
  assert.ok(ohne > 0 && ohne < alleP);
  S.plan.prof = 'Musterprofessur Physik Nord'; S.plan.cl = 'Cluster B'; html('plan');
  assert.equal(S.plan.prof, '', 'Professur aus einem anderen Cluster entfällt');
  assert.doesNotMatch(elemente.get('#plProf').innerHTML, /Physik Nord/);

  const ohneSpalte = lade({profPl: false});
  ohneSpalte.S.plan.prof = 'Professur Optik'; ohneSpalte.html('plan');
  assert.equal(ohneSpalte.S.plan.prof, '');
});

test('Raum-Forecast: mit Professur zählen die Kennzahlen nur ihre Räume, keine leeren Räume', () => {
  const {S, html, elemente} = demo();
  const frei = () => +elemente.get('#fcKpis').innerHTML.match(/frei heute<\/div><div class="v">(\d+)/)[1];
  html('fc');
  const alle = frei();
  S.fc.prof = 'Musterprofessur Physik Nord'; html('fc');
  assert.match(elemente.get('#fcKpis').innerHTML, /in den 4 Räumen der Professur/);
  assert.ok(frei() < alle);
  assert.match(elemente.get('#fcKpis').innerHTML, /Räume der Professur, /);
});

test('Raum-Forecast: mit Cluster zählen die Kennzahlen nur dessen Räume, keine leeren Räume', () => {
  const {S, html, elemente} = demo();
  const frei = () => +elemente.get('#fcKpis').innerHTML.match(/frei heute<\/div><div class="v">(\d+)/)[1];
  html('fc');
  const alle = frei();
  S.fc.cl = 'Cluster A'; html('fc');
  assert.match(elemente.get('#fcKpis').innerHTML, /in den \d+ Räumen des Clusters/);
  assert.match(elemente.get('#fcKpis').innerHTML, /Räume des Clusters, /);
  assert.ok(frei() < alle);
  S.fc.prof = 'Musterprofessur Physik Nord'; html('fc');
  assert.match(elemente.get('#fcKpis').innerHTML, /in den 4 Räumen der Professur/);
});

test('Raum-Forecast: mit Laborbereich zählen die Kennzahlen nur dessen Räume, keine leeren Räume', () => {
  const {S, html, elemente} = demo();
  const frei = () => +elemente.get('#fcKpis').innerHTML.match(/frei heute<\/div><div class="v">(\d+)/)[1];
  html('fc');
  const alle = frei();
  S.fc.lab = S.personal.find(p => p.laborbereich).laborbereich; html('fc');
  assert.match(elemente.get('#fcKpis').innerHTML, /in den \d+ Räumen des Laborbereichs/);
  assert.match(elemente.get('#fcKpis').innerHTML, /Räume des Laborbereichs, /);
  assert.ok(frei() < alle);
});

test('Raumbelegung: Filter „Laborbereich“ schränkt Personen, Räume und Professuren ein', () => {
  const {S, html, elemente} = demo();
  S.plan.nurFrei = false; html('plan');
  assert.match(elemente.get('#plLab').innerHTML, /Alle Laborbereiche.*Musterbereich Nord/s);
  const knoepfe = () => (elemente.get('#plPersonen').innerHTML.match(/data-plp=/g) || []).length;
  const raeume = () => (elemente.get('#plRaeume').innerHTML.match(/data-plraum=/g) || []).length;
  const alleP = knoepfe(), alleR = raeume();
  S.plan.lab = 'Musterbereich Nord'; html('plan');
  assert.ok(knoepfe() > 0 && knoepfe() < alleP && raeume() > 0 && raeume() < alleR);
  assert.doesNotMatch(elemente.get('#plProf').innerHTML, /Süd|West/, 'nur Professuren des Laborbereichs');
  S.plan.cl = 'Cluster B'; html('plan');
  assert.equal(S.plan.lab, '', 'Laborbereich aus einem anderen Cluster entfällt');
});

test('Raumbelegung: Professuren ohne passenden Raum (z. B. ohne freie Plätze) stehen nicht zur Auswahl', () => {
  const {S, html, elemente} = demo();
  const raeume = () => (elemente.get('#plRaeume').innerHTML.match(/data-plraum=/g) || []).length;
  const angeboten = () => [...elemente.get('#plProf').innerHTML.matchAll(/<option(?: selected)?>([^<]*)</g)].map(m => m[1]).filter(Boolean);
  S.plan.nurFrei = false; html('plan');
  const alle = angeboten();
  assert.ok(alle.includes('Musterprofessur Physik Nord'));
  S.plan.prof = 'Musterprofessur Physik Nord'; S.plan.nurFrei = true; html('plan');
  const frei = angeboten();
  assert.ok(frei.length < alle.length && !frei.includes('Musterprofessur Physik Nord'), 'Professur ohne Raum mit freien Plätzen entfällt');
  assert.equal(S.plan.prof, '', 'die Auswahl entfällt mit');
  for (const prof of frei) {
    S.plan.prof = prof; html('plan');
    assert.ok(raeume() > 0, prof + ' hat mindestens einen Raum');
  }
});

test('Raumbelegung: Cluster und Laborbereiche ohne passenden Raum stehen nicht zur Auswahl', () => {
  const {S, html, elemente} = demo();
  const raeume = () => (elemente.get('#plRaeume').innerHTML.match(/data-plraum=/g) || []).length;
  const angeboten = id => [...elemente.get(id).innerHTML.matchAll(/<option(?: selected)?>([^<]*)</g)].map(m => m[1]).filter(Boolean);
  S.plan.nurFrei = false; html('plan');
  // Ein Laborbereich, dessen Räume alle belegt sind: eine Person in einem vollen Raum umhängen
  const voll = S.raeume.find(r => r.soll != null && r.frei === 0 && r.personen.some(p => p.pl?.laborbereich));
  voll.personen.find(p => p.pl).pl.laborbereich = 'Bereich ohne Platz'; html('plan');
  assert.ok(angeboten('#plLab').includes('Bereich ohne Platz'));
  S.plan.lab = 'Bereich ohne Platz'; S.plan.nurFrei = true; html('plan');
  assert.ok(!angeboten('#plLab').includes('Bereich ohne Platz'), 'Laborbereich ohne Raum mit freien Plätzen entfällt');
  assert.equal(S.plan.lab, '', 'die Auswahl entfällt mit');
  for (const cl of angeboten('#plCl')) {
    S.plan.cl = cl; S.plan.lab = ''; html('plan');
    assert.ok(raeume() > 0, cl + ' hat mindestens einen Raum');
    for (const lab of angeboten('#plLab')) {
      S.plan.lab = lab; html('plan');
      assert.ok(raeume() > 0, lab + ' hat mindestens einen Raum');
    }
  }
});

test('Raum-Forecast: Cluster ohne Raum mit Arbeitsplätzen im gewählten Gebäude stehen nicht zur Auswahl', () => {
  const {S, html, elemente} = demo();
  const cluster = () => { const m = elemente.get('#fcFilter').innerHTML.match(/data-fcwahl="cl">([^]*?)<\/select>/); return [...m[1].matchAll(/value="([^"]+)"/g)].map(x => x[1]); };
  html('fc');
  assert.deepEqual(cluster(), ['Cluster A', 'Cluster B', 'Zentral']);
  S.fc.cl = 'Cluster A'; S.fc.geb = 'MA'; html('fc');
  assert.deepEqual(cluster(), ['Zentral'], 'im Gebäude MA nutzt nur Zentral Räume mit Arbeitsplätzen');
  assert.equal(S.fc.cl, '', 'die Auswahl entfällt mit');
  for (const geb of ['AA', 'AD', 'SB', 'XY']) {
    S.fc.geb = geb;
    html('fc');
    for (const cl of cluster()) {
      S.fc.cl = cl; html('fc');
      assert.doesNotMatch(elemente.get('#fcKpis').innerHTML, /in den 0 Räumen/, `${geb} / ${cl}`);
    }
    S.fc.cl = '';
  }
});

test('Raum-Forecast: Laborbereiche und Professuren ohne Raum mit Arbeitsplätzen im Gebäude stehen nicht zur Auswahl', () => {
  const {S, html, elemente} = demo();
  const werte = f => { const m = elemente.get('#fcFilter').innerHTML.match(new RegExp(`data-fcwahl="${f}">([^]*?)</select>`)); return m ? [...m[1].matchAll(/value="([^"]+)"/g)].map(x => x[1].replace(/&amp;/g, '&')) : []; };
  html('fc');
  assert.ok(werte('lab').includes('Musterbereich West'));
  S.fc.lab = 'Musterbereich West'; S.fc.geb = 'AA'; html('fc');
  assert.ok(!werte('lab').includes('Musterbereich West'), 'Laborbereich ohne Raum in AA entfällt');
  assert.equal(S.fc.lab, '', 'die Auswahl entfällt mit');
  for (const geb of ['', 'AA', 'AD', 'SB', 'SO']) {
    S.fc.geb = geb; S.fc.cl = ''; S.fc.lab = ''; S.fc.prof = ''; html('fc');
    for (const lab of werte('lab')) {
      S.fc.lab = lab; S.fc.prof = ''; html('fc');
      assert.doesNotMatch(elemente.get('#fcKpis').innerHTML, /in den 0 Räumen/, `${geb} / ${lab}`);
      for (const prof of werte('prof')) {
        S.fc.prof = prof; html('fc');
        assert.doesNotMatch(elemente.get('#fcKpis').innerHTML, /in den 0 Räumen/, `${geb} / ${lab} / ${prof}`);
      }
    }
  }
});

test('Gebäudefenster: Personen laut Raumtabelle, mit Raum und Angaben aus der Personalliste', () => {
  const {get, elemente} = lade();
  const ps = [...get('gebPersonen')('AA')].map(x => `${x.p.nachname} ${x.r.label}`);
  assert.deepEqual(ps, ['Ahorn AA 0001', 'Buche AA 0001', 'Eibe AA 0002', 'Zeder AA 0003']);
  elemente.set('#oeClose', {focus() {}});
  get('zeigeGebPersonen')('AA');
  assert.match(elemente.get('#oeSub').textContent, /^4 Personen laut Raumtabelle in 3 Räumen · 1 nicht in der Personalliste$/);
  const t = elemente.get('#oeBody').innerHTML;
  assert.equal((t.match(/data-gebrow=/g) || []).length, 3, 'nur Personen der Personalliste öffnen das Personenfenster');
  assert.match(t, /Zeder, Kim <span class="pill sev-W">nicht in der Personalliste/);
  assert.match(get('gebPersLink')('AA'), /title="4 Personen im Gebäude anzeigen">4<\/a>/);
  assert.equal(get('gebPersLink')('SB'), '', 'ohne Personen kein Link');
});

test('Raumfenster: Personen der Personalliste sind Links, „Als Tabelle“ zeigt das kompakte Fenster des Raums', () => {
  const {get, elemente} = lade();
  elemente.set('#raumDlg', {showModal() {}}); elemente.set('#oeClose', {focus() {}});
  get('zeigeRaum')('AA0003');
  assert.doesNotMatch(elemente.get('#rdBody').innerHTML, /data-raumpers/, 'Zeder steht nicht in der Personalliste');
  get('zeigeRaum')('AA0001');
  const t = elemente.get('#rdBody').innerHTML;
  assert.equal((t.match(/data-raumpers="\d+"/g) || []).length, 2);
  assert.match(t, /data-raumtab="AA0001"/);
  get('zeigeRaumPersonen')('AA0001');
  assert.equal(elemente.get('#oeSub').textContent, '2 Personen laut Raumtabelle');
  assert.doesNotMatch(elemente.get('#oeBody').innerHTML, /<th>Raum<\/th>/);
});

test('Raumorganisation: Name wählt die Einheit statt das Personenfenster zu öffnen, Summenzeile, Balken und vergrößerte Grafik', () => {
  const {get, S, html, elemente} = lade();
  for (const [ebene, wahl] of [['laborbereich', 'B1'], ['cluster', 'C1']]) {
    S.nutz = {ebene, wahl};
    const t = html('org'), tab = elemente.get('#nuTable').innerHTML;
    assert.match(tab, new RegExp(`<a href="#" data-nuwahl="${wahl}"[^>]*>${wahl}</a>`));
    assert.doesNotMatch(t, /data-nulab|data-fenster|Personen des (Laborbereichs|Clusters)/);
    assert.equal(elemente.get('#nuTitel').textContent, wahl);
    // Summe: jeder Raum einmal, Fläche des ganzen Bestands
    const summe = [...tab.match(/<tfoot>(.*?)<\/tfoot>/s)[1].matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(m => m[1]);
    assert.deepEqual([summe[0], summe[2], summe[4]], ['Summe', String(S.raeume.length), get('qm')(S.raeume.reduce((s, r) => s + (r.flaeche || 0), 0))]);
    assert.match(tab, new RegExp(`data-nugross="${wahl}"`));
    elemente.set('#nuDlg', {showModal() {}});
    get('zeigeNutzungGross')(wahl);
    assert.match(elemente.get('#nuBars').innerHTML, new RegExp(`class="bz breit click wahl" data-nuzeige="${wahl}"`));
  }
});
