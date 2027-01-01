// Blatt „Zeitkonto“: festgestellte Semester bleiben stehen, ihr Endstand geht ins nächste Semester über (§ 11 Abs. 3 LVVO)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('xlsx');
const {loadApp} = require('../load-app');

const PERSONAL = [['Personalnummer', 'Name', 'Vorname', 'Mitarbeiterkreis', 'ArbAnteil', 'VZÄ', 'TrfGr', 'Vertragsart', 'Beginn', 'Vertragsende', 'Cluster', 'Deputat'],
  ['1', 'Arndt', 'Kim', 'Professor/in', 100, 1, 'W2', 'unbefristet', '01.01.2015', null, 'INF', 18],
  ['2', 'Berg', 'Robin', 'Wiss. Mitarbeiter/in', 100, 1, 'E13', 'unbefristet', '01.01.2015', null, 'INF', 10]];
const KOPF = ['Personalnummer', 'Name', 'Semester', 'Anfangs-stand', 'Regellehr-verpflichtung', 'Ermäßigung', 'Soll', 'Ist', 'Saldo', 'verfallen', 'Endstand', 'Status', 'festgestellt am'];
const fest = (sem, anfang, soll, ist, ende, o = {}) => [o.pnr ?? '1', 'Arndt, Kim', sem, anfang, 18, 0, soll, ist, null, o.verfallen ?? null, ende, o.status ?? 'festgestellt', 'am' in o ? o.am : '15.03.2026'];
const lehre = (...z) => z.map(([sem, lvs, art = 'Vorlesung', pnr = '1']) => [pnr, sem, 'Modul', art, null, lvs]);

function lies({konto = null, zeilen = [], kopf = KOPF, heute = [2026, 11, 26], formel = null, puffer = null} = {}) {
  const wb = XLSX.utils.book_new(), dazu = (n, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n);
  dazu('Personal', PERSONAL);
  if (zeilen.length) dazu('Lehre', [['Personalnummer', 'Semester', 'Veranstaltung', 'Art', 'SWS', 'LVS'], ...zeilen]);
  if (konto) dazu('Zeitkonto', [kopf, ...konto]);
  if (puffer) XLSX.utils.book_append_sheet(wb, XLSX.read(puffer).Sheets.Zeitkonto, 'Zeitkonto');
  if (formel) wb.Sheets.Zeitkonto[formel].f = '1+1';
  const get = loadApp(), S = get('PS');
  S.today = get('toDay')(...heute);
  get('readWorkbook')(XLSX.write(wb, {type: 'array', bookType: 'xlsx'}), 'test.xlsx');
  get('runChecks')();
  const r = S.recs.find(x => x.pnr === '1');
  return {get, S, r, k: get('zeitkonto')(r), titel: Array.from(S.issues).map(i => i.check).filter(t => /^Zeitkonto/.test(t))};
}
const stand = k => Array.from(k.semester, e => [e.anfang, e.soll, e.ist, e.ende, !!e.fest]);

test('Ohne Blatt „Zeitkonto“ und mit nur vorläufigen Zeilen rechnet die App wie bisher', () => {
  const zeilen = lehre(['WS 2025/26', 20], ['SS 2026', 17]), ohne = lies({zeilen});
  assert.deepEqual(stand(ohne.k), [[0, 18, 20, 2, false], [2, 18, 17, 1, false]]);
  assert.equal(ohne.S.raw.konto, null);
  const mit = lies({zeilen, konto: [fest('WS 2025/26', 0, 18, 30, 12, {status: 'vorläufig', am: null})]});
  assert.equal(mit.S.raw.konto.sn, 'Zeitkonto'); assert.deepEqual(stand(mit.k), stand(ohne.k)); assert.deepEqual(mit.titel, ohne.titel);
});
test('Ein festgestelltes Semester bleibt stehen, der Endstand geht ins nächste über', () => {
  const {k, titel} = lies({zeilen: lehre(['WS 2025/26', 25], ['SS 2026', 17]), konto: [fest('WS 2025/26', 3, 18, 20, 5)]});
  assert.deepEqual(stand(k), [[3, 18, 20, 5, true], [5, 18, 17, 4, false]]);
  assert.equal(k.konto, 4);
  assert.deepEqual(titel, ['Zeitkonto: Angaben später geändert']);   // Lehre später auf 25 LVS geändert
});
test('Der Endstand allein genügt, auch ohne Blatt „Lehre“; ohne Status zählt das Datum', () => {
  const {k, S, get} = lies({kopf: ['Personalnummer', 'Semester', 'Endstand', 'festgestellt am'], konto: [['1', 'SS 2026', 7.5, '15.10.2026']]});
  assert.equal(k.konto, 7.5); assert.ok(k.semester[0].fest);
  assert.ok(!S.issues.some(i => i.check === 'Lehre nicht erfasst'));
  assert.deepEqual({...get('freistellungUndKonten')().konten}, {n: 1, minus: 0});
  assert.ok(get('studienjahre')().includes(get('parseSemester')('WS 2025/26')));
});
test('Kappung, Lücken und Übertrag rechnen ab dem festgestellten Stand', () => {
  const a = lies({zeilen: lehre(['SS 2026', 20]), konto: [fest('WS 2025/26', 36, 18, 20, 36, {verfallen: 2})]});
  assert.deepEqual(stand(a.k), [[36, 18, 20, 36, true], [36, 18, 20, 36, false]]); assert.equal(a.k.semester[1].verfallen, 2);
  const b = lies({zeilen: lehre(['SS 2026', 18], ['SS 2026', 5, 'Übertrag']), konto: [fest('WS 2025/26', 0, 18, 23, 5)]});
  assert.equal(b.k.konto, 10); assert.ok(b.titel.includes('Zeitkonto: Übertrag nach Feststellung'));
});
test('Unbrauchbare Zeilen werden gemeldet und nicht verwendet', () => {
  const t = (...konto) => lies({zeilen: lehre(['WS 2025/26', 18], ['SS 2026', 18]), konto});
  for (const [zeile, titel] of [[fest('WS 2025/26', 0, 18, 18, null), 'Endstand fehlt'], [fest('WS 2025/26', 0, 'x', 18, 9), 'Zahl nicht lesbar'], [fest('Winter', 0, 18, 18, 9), 'Semester nicht erkannt'],
    [fest('WS 2025/26', 0, 18, 18, 9, {status: 'fertig?'}), 'Status nicht erkannt'], [fest('WS 2025/26', 0, 18, 18, 9, {pnr: '99'}), 'Person nicht gefunden'], [fest('WS 2025/26', 0, 18, 18, 9, {pnr: '2'}), 'Person ohne Konto']]) {
    const o = t(zeile); assert.ok(o.titel.includes('Zeitkonto: ' + titel), titel); assert.equal(o.k.konto, 0, titel);
  }
  const d = t(fest('WS 2025/26', 0, 18, 18, 0), fest('WS 2025/26', 0, 18, 20, 2)); assert.equal(d.k.konto, 0); assert.ok(d.titel.includes('Zeitkonto: Semester doppelt'));
});
test('Widersprüche im festgestellten Stand', () => {
  const t = o => lies({zeilen: lehre(['WS 2025/26', 18], ['SS 2026', 18]), ...o}).titel;
  assert.deepEqual(t({konto: [fest('WS 2025/26', 0, 18, 18, 0), fest('SS 2026', 0, 18, 18, 0)]}), []);
  assert.deepEqual(t({konto: [fest('WS 2025/26', 0, 18, 18, 4)]}), ['Zeitkonto: Rechnung geht nicht auf']);
  assert.deepEqual(t({konto: [fest('WS 2025/26', 0, 18, 18, 0), fest('SS 2026', 3, 18, 18, 3)]}), ['Zeitkonto: Anfangsstand passt nicht']);
  assert.deepEqual(t({konto: [fest('WS 2025/26', 0, 18, 18, 0)], formel: 'K2'}), ['Zeitkonto: Formel im festgestellten Stand']);
  assert.ok(t({konto: [fest('SS 2026', 0, 18, 18, 0)], heute: [2026, 6, 1]}).includes('Zeitkonto: Semester noch nicht abgeschlossen'));
});
test('Fortgeschriebenes Blatt: feste Werte, festgestellte Zeilen unverändert, wieder einlesbar', () => {
  const zeilen = lehre(['WS 2025/26', 25], ['SS 2026', 17], ['SS 2026', 9, 'Vorlesung', '2']), konto = [fest('WS 2025/26', 3, 18, 20, 5), fest('SS 2025', 0, 18, 19, 1, {pnr: '99'})];
  const a = lies({zeilen, konto}), blatt = Array.from(a.get('kontoblattZeilen')(), z => Array.from(z));
  assert.deepEqual(blatt.slice(1).map(z => [z[0], z[2], z[3], z[7], z[10], z[11], z[12]]).sort(), [
    ['1', 'SS 2026', 5, 17, 4, 'vorläufig', null], ['1', 'WS 2025/26', 3, 20, 5, 'festgestellt', '15.03.2026'], ['99', 'SS 2025', 0, 19, 1, 'festgestellt', '15.03.2026']]);
  const b = lies({zeilen, puffer: a.get('kontoblattDatei')()});
  assert.deepEqual(stand(b.k), stand(a.k)); assert.deepEqual(Array.from(b.get('kontoblattZeilen')(), z => Array.from(z)), blatt);
});
test('Dokumentation nach § 18 zeigt den festgestellten Stand', () => {
  const {get} = lies({zeilen: lehre(['WS 2025/26', 25], ['SS 2026', 17]), konto: [fest('WS 2025/26', 3, 18, 20, 5)]});
  const d = get('dokuDaten')(get('parseSemester')('WS 2025/26')), p = d.personen.find(x => x.r.pnr === '1');
  assert.deepEqual([p.semester[0].L.ist, p.ist, p.kontoEnde], [20, 37, 4]);
  const html = get('dokuHtml')(d); assert.match(html, /20,00 LVS<\/b>, festgestellt <span class="note">\(nach den heutigen Blättern 25,00 LVS\)/); assert.match(html, /festgestellt am 15\.03\.2026/);
});
