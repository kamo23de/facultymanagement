// Erzeugt testdaten/Testdaten_Raumplanung.xlsx: erfundene Räume und Personen mit absichtlich eingebauten Fehlern.
// Nur die Gebäudekürzel sind echt, damit der Campusplan etwas zeigt. Aufruf: npm run testdaten
'use strict';
const path = require('path');
const XLSX = require('xlsx');

let seed = 7;
const rnd = n => Math.floor((seed = (seed * 48271) % 2147483647) / 1000) % n;
const nn = ['Ahorn', 'Birke', 'Buche', 'Eiche', 'Erle', 'Esche', 'Fichte', 'Ginster', 'Hasel', 'Holunder', 'Kiefer', 'Lärche', 'Linde', 'Pappel', 'Tanne', 'Ulme', 'Weide', 'Wacholder'];
const vn = ['Alex', 'Chris', 'Dominique', 'Eike', 'Kim', 'Luca', 'Mika', 'Robin', 'Sascha', 'Toni'];
const FAK = 'Fakultät Ingenieurwissenschaften und Informatik';
const vl = [['faculty_name', 'building_name', 'room_name', 'room_type_name', 'room_for_lecture', 'room_number_of_seats', 'room_base_area']];
const pe = [['Standort', 'Gebäude', 'Raum', 'Raum', 'Bezeichnung', 'Nachname', 'Vorname', 'Org-Einheit']];
const fp = [['Büroräume mit freien Arbeitsplätzen (fiktive Testdaten)'], ['Raum-Nr.', 'Raumbezeichnung', 'Aktuelle Org.-Zuordnung', 'Soll Arbeitsplätze Büro', 'Belegte Anzahl Arbeitsplätze', 'Freie Anzahl Arbeitsplätze']];
const fl = [['Ort', 'Lieg.', 'Geb.', 'Geschoss', 'Raum', 'Raumbezeichnung', 'Raumstatus', 'Nutzungsart', 'DIN 277 - Flächenbezeichnung', 'DIN 277-1 ID', 'DIN 277 - Flächengliederung', 'HKS', 'Rechtsverhältnis',
  'Forschungsfläche drittmittelfinanziert', 'Raumnutzer-ID', 'Raumnutzer-Bezeichnung', 'Org.-Zuordnung', 'Anteil Raumfläche [m²]', 'Summe Raumfläche [m²]', 'Laborbereich', 'Labor', 'Professur']];
const ZIFFER = {'NUF 2': 21111, 'NUF 3': 33111, 'NUF 4': 41111, 'NUF 5': 52111, SF: 78111, TF: 81111, VF: 91111};
/** Zeile des Flächenblatts; SD ist angemietet, SO drittmittelfinanzierte Forschung (frei erfunden) */
function flaeche(nr, bez, din, qm, bereich = '', labor = '', o = {}) {
  const geb = nr.slice(0, 2), org = o.org || 'FAK IuI';
  fl.push(['Osnabrück', geb[0], geb, nr.slice(0, 5), nr, bez, 'Aktiv', o.nutzung || 'Eigennutzung', bez, ZIFFER[din], din, '', geb === 'SD' ? 'Anmietung' : 'Eigentum', geb === 'SO' && org === 'FAK IuI' ? 'Ja' : 'Nein',
    org === 'FAK IuI' ? 11 : 999, org === 'FAK IuI' ? FAK : org, org, qm, o.ganz || qm, bereich, labor, '']);
}

// Erfundene Organisationsstruktur: Gebäude → Laborbereich, je Etage ein Labor; das jeweils erste Büro gehört zum Labor
const BEREICH = {AA: 'Musterbereich Nord', AD: 'Musterbereich Nord', SB: 'Musterbereich Süd', SI: 'Musterbereich West', SD: 'Musterbereich West', SO: 'Musterbereich West'};
const LABOR = ['Musterlabor Grundlagen', 'Musterlabor Messen', 'Musterlabor Simulation', 'Musterlabor Robotik'];
// Je Etage eine Professur; ihr gehören die Professorinnen, Professoren und wiss. Mitarbeitenden in den Büros der Etage
const PROFESSUR = (geb, e) => BEREICH[geb] && `Musterprofessur ${['Physik', 'Messtechnik', 'Modellbildung', 'Robotik'][e]} ${BEREICH[geb].split(' ')[1]}`;
const P_SPALTE = 21;   // Spalte „Professur“ der Flächenliste; Büros erhalten sie, wenn die Personalliste steht

let person = 0;
for (const [geb, etagen] of [['AA', 3], ['AD', 2], ['SB', 4], ['SI', 2], ['SD', 2], ['SO', 2], ['MA', 1]]) {
  for (let e = 0; e < etagen; e++) {
    const org = BEREICH[geb] ? [BEREICH[geb], LABOR[e]] : ['', ''];
    for (let i = 1; i <= 6; i++) {   // Büros
      const nr = `${geb} 0${e}${60 + i}`, soll = 1 + rnd(3), belegt = Math.min(soll, rnd(soll + 3));
      fp.push([nr, 'Büroraum', 'FAK IuI', soll, belegt, soll - belegt]);
      flaeche(nr, 'Büroraum', 'NUF 2', 10 + soll * 5 + rnd(40) / 10, ...(i === 1 ? org : []));
      for (let k = 0; k < belegt; k++) { pe.push([geb[0], `${geb[0]}_${geb}`, `${nr}, Büroraum`, nr, 'Büroraum', nn[person % nn.length], vn[Math.floor(person / nn.length) % vn.length], FAK]); person++; }
    }
    [['Seminarraum', 'NUF 5', 70, 40], ['Labor', 'NUF 3', 90, 16], ['PC-Pool', 'NUF 5', 60, 24]].forEach(([typ, din, qm, pl], i) => {
      const f = qm + rnd(300) / 10, nr = `0${e}${80 + i}`;
      vl.push([FAK, geb, geb + nr, typ, 1, pl, f]);
      flaeche(`${geb} ${nr}`, typ, din, f, ...(typ === 'Labor' ? org : []));
      if (typ === 'Labor' && BEREICH[geb]) fl[fl.length - 1][P_SPALTE] = PROFESSUR(geb, e);
    });
    flaeche(`${geb} 0${e}90`, 'Lager', 'NUF 4', 12 + rnd(80) / 10, '', '', geb === 'MA' ? {nutzung: 'Vermietung'} : {});
    [['Flur', 'VF', 60], ['Toilette', 'SF', 14], ['Technik', 'TF', 18]].forEach(([b, din, qm], i) => flaeche(`${geb} 0${e}9${i + 1}`, b, din, qm + e, '', '', {org: 'Allgemeine Hochschulfläche'}));
  }
  flaeche(`${geb} -101`, 'Werkstatt', 'NUF 3', 45 + rnd(200) / 10, ...(geb === 'SO' ? ['', 'Musterwerkstatt'] : BEREICH[geb] ? [BEREICH[geb], 'Musterwerkstatt'] : []));
}
// Absichtliche Fehler (dazu oben: Musterwerkstatt in SO ohne Laborbereich)
vl.push([...vl[1]]);                                                           // identische Wiederholung
vl.push([FAK, 'SB', 'SB0099', 'Hörsaal', 1, 120, 0]);                          // Fläche 0, nicht in der Flächenliste
fp.push(['AA 0071', 'Büroraum', 'FAK IuI', 2, 1, 5]);                          // Rechenfehler
fp.push(['AA 0072', 'Büroraum', 'FAK IuI', 1, 2, -1]);                         // überbelegt
fp.push(['AA 0073', 'Büroraum', 'FAK IuI', 'zwei', 0, 0]);                     // keine Zahl
fp.push(['Anbau 3', 'Büroraum', 'FAK IuI', 1, 0, 1]);                          // Raumnummer nicht lesbar
pe.push(['X', 'X_XY', 'XY 0001, Büroraum', 'XY 0001', 'Büroraum', 'Zeder', 'Kim', FAK]);   // unbekanntes Gebäude, Raum fehlt bei den Plätzen
pe.push(['S', 'S_SB', 'AA 0071, Büroraum', 'AA 0071', 'Büroraum', 'Zypresse', 'Mika', FAK]); // falsches Gebäude

for (const org of ['FAK IuI', 'FAK WiSo']) flaeche('SL 0001', 'Projektraum', 'NUF 2', 30, '', '', {org, ganz: 60});   // geteilter Raum
flaeche('SL 0002', 'Seminarraum', 'NUF 5', 80, '', '', {org: 'FAK WiSo'});
flaeche('SL 0003', 'Büroraum', 'NUF 2', 18, '', '', {org: 'Externe', nutzung: 'Vermietung'});
flaeche('SL 0004', 'Lager', 'NUF 4', 20, '', '', {ganz: 25});                      // Anteil und Summe passen nicht zusammen
flaeche('SL 0005', 'Labor', 'NUF 3', 50);
fl[fl.length - 1][9] = 52111;                                                  // ID gehört nicht zur Gruppe NUF 3
vl.push([FAK, 'AA', 'AA0091', 'Seminarraum', 1, 30, 60]);                      // laut Flächenblatt ein Flur

// Abweichungen zwischen den Blättern
fp.find(r => r[0] === 'SB 0062')[1] = 'Projektraum';                           // Bezeichnung nur hier anders
vl.find(r => r[2] === 'SI0080')[6] += 5;                                       // Fläche deutlich anders
vl.find(r => r[2] === 'SI0180')[6] += 0.4;                                     // Fläche knapp anders


// --- Personalliste (testdaten/Testdaten_Personalliste.xlsx) zu denselben erfundenen Personen, Stand 1.11.2026 ---
const tag = (j, m, t) => Math.round(Date.UTC(j, m - 1, t) / 864e5) + 25569;   // Excel-Datumszahl
const KOPF_PL = ['Personalnummer', 'Name', 'Vorname', 'Mitarbeiterkreis', 'ArbAnteil', 'VZÄ', 'Vertragsart', 'Beginn', 'Vertragsende', 'Ruhestand', 'ruht bis', 'Ruheanteil', 'Vertretung für', 'Vertretung für 2.', 'kw', 'Cluster', 'SAP-OE', 'Laborbereich', 'TrfGr', 'Deputat', 'Professur'];
const TARIF = {WiMi: 'E13', Professur: 'W2', MTV: 'E9', LfbA: 'E13'}, DEPUTAT = {WiMi: 4, Professur: 18, LfbA: 20};
// Personal und Studierende nennen die Kürzel des Blatts „Cluster“
const L_CLUSTER = [['Abkürzung', 'Name'], ['CLA', 'Cluster A'], ['CLB', 'Cluster B'], ['ZEN', 'Zentral']];
const CLUSTER = {'Musterbereich Nord': 'CLA', 'Musterbereich Süd': 'CLB', 'Musterbereich West': 'CLB', Dekanat: 'ZEN'};
const pl = [KOPF_PL], gesehen = new Set(), profRaum = new Map();   // profRaum: erste Professur der Personen je Büro
const plZeile = (o = {}) => pl.push(KOPF_PL.map(k => ({TrfGr: TARIF[o.Mitarbeiterkreis], Deputat: DEPUTAT[o.Mitarbeiterkreis], ...o})[k] ?? null));
const einheit = bereich => ({Cluster: CLUSTER[bereich], Laborbereich: bereich, 'SAP-OE': bereich === 'Dekanat' ? 'Dekanat' : `Fachgebiet ${'ABCDEF'[rnd(6)]} (${bereich})`});
for (const z of pe.slice(1)) {
  const [, geb, , , , nachname, vorname] = z, name = nachname + '|' + vorname, n = gesehen.size;
  if (gesehen.has(name)) continue;
  gesehen.add(name);
  if (n % 11 === 10) continue;                                                 // steht nicht in der Personalliste
  const bereich = BEREICH[geb.slice(2)] || 'Dekanat', befristet = n % 3 === 0, jahr = 2027 + rnd(5);
  const kreis = befristet ? 'WiMi' : ['Professur', 'MTV', 'LfbA'][n % 3], prof = ['WiMi', 'Professur'].includes(kreis) && PROFESSUR(geb.slice(2), +z[3][4]) || null;
  if (prof && !profRaum.has(z[3])) profRaum.set(z[3], prof);
  plZeile({Personalnummer: String(100000 + n).padStart(8, '0'), Name: nachname, Vorname: vorname, Mitarbeiterkreis: kreis, ArbAnteil: 1, 'VZÄ': 1,
    Vertragsart: befristet ? 'Zeitvertrag' : 'unbefristet', Beginn: '01.11.2026', Vertragsende: befristet ? tag(jahr, 3 + 6 * rnd(2), 0) : null, Ruhestand: tag(befristet ? 2055 : 2028 + rnd(25), 3 + 6 * rnd(2), 0), kw: befristet && n % 2 ? 'x' : null, Professur: prof, ...einheit(bereich)});
}
const plPerson = i => pl[i];
const plSetze = (i, feld, wert) => { plPerson(i)[KOPF_PL.indexOf(feld)] = wert; };
// Absichtliche Fehler der Personalliste
plSetze(1, 'Vertragsende', tag(2026, 10, 31));                                 // abgelaufen, Raum noch belegt
plSetze(2, 'Vorname', plPerson(2)[2] + '-Maria');                              // Vorname weicht ab
plSetze(3, 'Ruhestand', 'bald');                                               // kein Datum
plSetze(5, 'Laborbereich', null);
plSetze(6, 'ruht bis', tag(2027, 8, 31)); plSetze(6, 'Ruheanteil', 1);
plSetze(7, 'Vertretung für', '00999999');                                      // unbekannte Nummer
plSetze(8, 'Vertragsende', tag(2026, 5, 1)); plSetze(8, 'Vertragsart', 'Zeitvertrag');   // endet vor dem Beginn
plSetze(9, 'Laborbereich', 'Musterbereich  nord');                             // andere Schreibweise
plSetze(pl.findIndex(r => r[KOPF_PL.indexOf('Professur')] === 'Musterprofessur Robotik Süd'), 'Professur', 'Musterprofessur Robotik süd');   // andere Schreibweise
plZeile({...Object.fromEntries(KOPF_PL.map((k, i) => [k, pl[4][i]])), Beginn: tag(2027, 9, 1), Vertragsende: tag(2029, 8, 31)});   // Folgevertrag
plZeile({Personalnummer: '00200001', Name: 'Platane', Vorname: 'Kim', Mitarbeiterkreis: 'Professur', 'VZÄ': 1, Vertragsart: 'unbefristet', Beginn: '01.11.2026', Ruhestand: tag(2045, 2, 28), ...einheit('Musterbereich Süd')});   // ohne Raum
plZeile({Personalnummer: '00200002', Name: 'Robinie', Vorname: 'Toni', Mitarbeiterkreis: 'WiMi', 'VZÄ': 0.5, Vertragsart: 'Zeitvertrag', Beginn: tag(2027, 9, 1), Vertragsende: tag(2030, 8, 31), ...einheit('Musterbereich West')});   // künftig, ohne Raum
plZeile({Personalnummer: '00100001', Name: 'Salweide', Vorname: 'Robin', Mitarbeiterkreis: 'MTV', 'VZÄ': 1, Vertragsart: 'Zeitvertrag', Beginn: '01.11.2026', ...einheit('Dekanat')});   // doppelte Nummer, ohne Ende und ohne Raum

// Laborbereiche und Labore als Kürzel mit eigenen Blättern. Die frühere Spalte mit den vollen Namen heißt „Laborbereich_alt“ und ist ausgeblendet
// Typ leer: gilt als Laborbereich bzw. Labor (die Datenprüfung nennt es als Hinweis)
const L_BEREICHE = [['Abkürzung', 'Name', 'Sprecher', 'Stellvertretung', 'Typ'], ['MBN', 'Musterbereich Nord', '00100017', 'Buche, Chris', 'Laborbereich'], ['MBS', 'Musterbereich Süd', '00200001', 'Muster, Maxi', 'Laborbereich'],   // Stellvertretung unbekannt
  ['MBW', 'Musterbereich West', '00100086', null, null], ['DEK', 'Dekanat', '00100125', null, 'Dekanat'], ['MEL', 'Mechanik und Elektronik', '00100127', null, 'Werkstatt']];
const L_LABORE = [['Abkürzung', 'Name', 'Leitung/Sprecher*In', 'Laborbereich', 'Typ'], ['MES', 'Labor Messtechnik', '00100017', 'MBN', 'Labor'], ['OPT', 'Labor Optik', '00100005', 'MBN', 'Labor'], ['WST', 'Labor Werkstoffe', '00100014', 'MBN', 'Labor'],
  ['ROB', 'Labor Robotik', '00200001', 'MBS', 'Labor'], ['ANT', 'Labor Antriebstechnik', '00100068', 'MBS', 'Labor'], [null, 'Labor Regelungstechnik', '00100050', 'MBS', 'Labor'],   // ohne Abkürzung
  ['DAT', 'Labor Datenbanken', '00100086', 'MBW', 'Labor'], ['NET', 'Labor Netze', '00999999', 'MBW', 'Labor'], ['MED', 'Labor Medien', null, 'MBW', null],   // NET: unbekannte Nummer, MED: ohne Leitung
  ['STU', 'Studienbüro', '00100125', 'DEK', 'Team'], ['FIN', 'Finanzen und Personal', '00100124', 'DEK', 'Team'], ['FER', 'Fertigung', '00100127', 'MEL', 'Team']];
const WERKSTATT = ['00100127', '00100130', '00100133'];   // Personen der Werkstatt, sonst wie das Dekanat
const S_ALT = KOPF_PL.indexOf('Laborbereich'), S_OE = KOPF_PL.indexOf('SAP-OE'), S_LB = KOPF_PL.length, S_LAB = S_LB + 1;
for (const r of pl.slice(1)) {
  const oe = r[S_OE], werkstatt = WERKSTATT.includes(r[KOPF_PL.indexOf('Personalnummer')]);
  const kz = werkstatt ? 'MEL' : L_BEREICHE.find(b => b[1] === 'Dekanat' ? oe === b[1] : oe.includes(b[1]))[0];
  if (werkstatt) r[S_ALT] = 'Mechanik und Elektronik';
  const lab = L_LABORE.filter(l => l[3] === kz)[werkstatt ? 0 : kz === 'DEK' ? (r[KOPF_PL.indexOf('Mitarbeiterkreis')] === 'MTV' ? 1 : 0) : Math.floor('ABCDEF'.indexOf(oe.split(' ')[1]) / 2)];
  r[S_LB] = r[S_ALT] ? kz : null;
  r[S_LAB] = lab[0] || lab[1];   // ohne Kürzel steht der volle Name da
}
KOPF_PL[S_ALT] = 'Laborbereich_alt'; KOPF_PL.push('Laborbereich', 'Labore');
// Absichtliche Fehler der Zuordnung
pl[29][S_LAB] = null;                                                          // Labor fehlt
pl[44][S_LAB] = 'ROBO';                                                        // unbekanntes Kürzel
pl[59][S_LB] = 'MBW';                                                          // Laborbereich falsch übertragen, passt auch nicht zum Labor
pl[74][S_LB] = 'MBS'; pl[74][S_LAB] = 'ROB';                                   // falsch übertragen, in sich stimmig

// Professur der Büros in der Flächenliste: wie bei den Personen im Raum, dazu absichtliche Abweichungen
for (const z of fl.slice(1)) if (z[19] && z[5] === 'Büroraum' && profRaum.has(z[4])) z[P_SPALTE] = profRaum.get(z[4]);
const buero = fl.filter(z => z[5] === 'Büroraum' && z[P_SPALTE]);
buero[1][P_SPALTE] = buero[1][P_SPALTE].replace('Musterprofessur ', 'Musterprofessur-');   // andere Schreibweise
buero[3][P_SPALTE] = 'Musterprofessur Gast';                                  // keine Person im Raum gehört dazu

const wb = XLSX.utils.book_new();
for (const [n, rows] of [['IuI_Vorlesungsraeume', vl], ['IuI_Personal', pe], ['IuI_freiePlätze', fp], ['IuI_Flaechen', fl]]) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n);
wb.Props = {CreatedDate: new Date(Date.UTC(2026, 0, 1))};
XLSX.writeFile(wb, path.join(__dirname, '..', 'testdaten', 'Testdaten_Raumplanung.xlsx'), {compression: true});
console.log('Testdaten geschrieben:', person, 'Personen');

const wbP = XLSX.utils.book_new();
const blattP = XLSX.utils.aoa_to_sheet(pl);
blattP['!cols'] = KOPF_PL.map((_, i) => i === S_ALT ? {hidden: true, wch: 20} : {wch: 14});
XLSX.utils.book_append_sheet(wbP, blattP, 'Personal');
XLSX.utils.book_append_sheet(wbP, XLSX.utils.aoa_to_sheet(L_CLUSTER), 'Cluster');
XLSX.utils.book_append_sheet(wbP, XLSX.utils.aoa_to_sheet(L_BEREICHE), 'Laborbereiche');
XLSX.utils.book_append_sheet(wbP, XLSX.utils.aoa_to_sheet(L_LABORE), 'Labore');
XLSX.utils.book_append_sheet(wbP, XLSX.utils.aoa_to_sheet([['Studiengang', 'Cluster', 'Art', 'CNW', 'Studienplätze', 'Studierende'], ['Musterstudiengang Nord', 'CLA', 'Bachelor', 5.5, 40, 130],
  ['Musterstudiengang Süd', 'CLB', 'Bachelor', 5.2, 60, 190], ['Musterstudiengang West', 'CLB', 'Master', 2.8, 20, 35]]), 'Studierende');
wbP.Props = wb.Props;
XLSX.writeFile(wbP, path.join(__dirname, '..', 'testdaten', 'Testdaten_Personalliste.xlsx'), {compression: true});
console.log('Personalliste geschrieben:', pl.length - 1, 'Zeilen');

// --- Lehrbedarf (testdaten/Testdaten_Lehrbedarf.xlsx): Studiengänge der Demo-Personalliste mit Ordnungen und Aufnahme im Verlauf ---
const L_SG = [['Kürzel', 'Studiengang', 'Abschluss', 'Cluster'], ['MSN-BA', 'Musterstudiengang Nord', 'Bachelor', 'CLA'], ['MSS-BA', 'Musterstudiengang Süd', 'Bachelor', 'CLB'], ['MSW-MA', 'Musterstudiengang West', 'Master', 'CLB']];
const L_SO = [['Studienordnung', 'Studiengang', 'Bezeichnung', 'Aufnahme ab', 'Aufnahme bis', 'Regelstudienzeit', 'CNW'],
  ['MSN-BA-2018', 'MSN-BA', 'StO 2018', 'WS 2018/19', 'SS 2025', 6, 5.8], ['MSN-BA-2025', 'MSN-BA', 'StO 2025', 'WS 2025/26', null, 6, 5.5],
  ['MSS-BA-2022', 'MSS-BA', 'StO 2022', 'WS 2022/23', null, 6, 5.2], ['MSW-MA-2021', 'MSW-MA', 'StO 2021', 'WS 2021/22', null, 4, 2.8]];
const L_AU = [['Semester', 'Studiengang', 'Studienordnung', 'Studienplätze', 'Anfänger', 'Eingeschriebene', 'Bemerkung']];
for (const [sem, kz, pl, anf, n] of [['WS 2024/25', 'MSN-BA', 45, 43], ['WS 2024/25', 'MSS-BA', 60, 57], ['WS 2024/25', 'MSW-MA', 12, 11], ['SS 2025', 'MSW-MA', 8, 7],
  ['WS 2025/26', 'MSN-BA', 45, 38], ['WS 2025/26', 'MSS-BA', 60, 61], ['WS 2025/26', 'MSW-MA', 12, 12], ['SS 2026', 'MSW-MA', 8, 6],
  ['WS 2026/27', 'MSN-BA', 40, 41, 130], ['WS 2026/27', 'MSS-BA', 60, 55, 190], ['WS 2026/27', 'MSW-MA', 12, 10, 35], ['SS 2027', 'MSW-MA', 8],
  ['WS 2027/28', 'MSN-BA', 40], ['WS 2027/28', 'MSS-BA', 65]]) L_AU.push([sem, kz, null, pl, anf ?? null, n ?? null, null]);
L_AU.push(['WS 2026/27', 'MSX-BA', null, 20, null, null, 'absichtlicher Fehler: unbekannter Studiengang']);
// Curriculum: Nord und Süd teilen sich die Grundlagen, Gruppengrößen stehen als Richtwert je Lehrform
const L_MO = [['Modulkennung', 'Modul', 'Cluster', 'Turnus']], L_LF = [['Modulkennung', 'Lehrform', 'SWS', 'Gruppengröße', 'Gruppen fest', 'Faktor']], L_CU = [['Studienordnung', 'Modulkennung', 'Fachsemester', 'Art', 'Anteil', 'Zug']];
const modulL = (kz, name, cl, turnus, formen) => { L_MO.push([kz, name, cl, turnus]); for (const [a, sws, gr] of formen) L_LF.push([kz, a, sws, gr ?? null, null, null]); return kz; };
const VPL = [['Vorlesung', 2], ['Praktikum', 2]], THESIS = [['Betreuung', 0.2, 1]];
const grund = Array.from({length: 10}, (_, i) => modulL(`G${i + 1}`, `Grundlagen ${i + 1}`, i < 5 ? 'CLA' : 'CLB', i < 5 ? 'WS' : 'SS', i === 0 ? [['Vorlesung', 4, 120], ['Übung', 2]] : VPL));
const vertiefung = (p, name, cl) => Array.from({length: 18}, (_, i) => modulL(`${p}${i + 1}`, `${name} ${i + 1}`, cl, i >= 15 ? 'beide' : Math.floor(i / 5) % 2 ? 'SS' : 'WS', VPL));
const nord = vertiefung('N', 'Vertiefung Nord', 'CLA'), sued = vertiefung('S', 'Vertiefung Süd', 'CLB'), west = Array.from({length: 9}, (_, i) => modulL(`W${i + 1}`, `Master West ${i + 1}`, 'CLB', 'beide', [['Seminar', 4]]));
modulL('BA', 'Bachelorarbeit', 'CLB', 'beide', THESIS); modulL('MA', 'Masterarbeit', 'CLB', 'beide', [['Betreuung', 0.4, 1]]);
for (const [so, eigene] of [['MSN-BA-2018', nord], ['MSN-BA-2025', nord], ['MSS-BA-2022', sued]]) {
  grund.forEach((m, i) => L_CU.push([so, m, i < 5 ? 1 : 2, 'Pflicht', 1, so === 'MSS-BA-2022' && m === 'G2' ? 'Süd' : null]));
  eigene.forEach((m, i) => L_CU.push([so, m, 3 + Math.floor(i / 5), i >= 15 ? 'Wahlpflicht' : 'Pflicht', i >= 15 ? 0.5 : 1, null]));
  L_CU.push([so, 'BA', 6, 'Pflicht', 1, null]);
}
west.forEach((m, i) => L_CU.push(['MSW-MA-2021', m, 1 + Math.floor(i / 3), 'Pflicht', 1, null])); L_CU.push(['MSW-MA-2021', 'MA', 4, 'Pflicht', 1, null]);
L_CU.push(['MSW-MA-2021', 'W99', 2, 'Pflicht', 1, null]);   // absichtlicher Fehler: unbekanntes Modul
const L_GG = [['Lehrform', 'Gruppengröße'], ['Vorlesung', 60], ['Übung', 30], ['Seminar', 20], ['Praktikum', 15]];
const L_VB = [['Studiengang', 'FS 1', 'FS 2', 'FS 3', 'FS 4', 'FS 5', 'FS 6'], ['MSN-BA', 1, 0.9, 0.8, 0.75, 0.72, 0.7], ['MSS-BA', 1, 0.9, 0.82, 0.78, 0.75, 0.72], ['MSW-MA', 1, 0.95, 0.92, 0.9]];
const L_LE = [['Semester', 'Art', 'Cluster', 'Modulkennung', 'LVS', 'Bemerkung'], ['WS 2026/27', 'Lehrauftrag', 'CLA', 'G1', 6, null], ['SS 2027', 'Export', 'CLB', null, 4, 'für eine andere Fakultät']];
const wbL = XLSX.utils.book_new();
for (const [n, rows] of [['Studiengänge', L_SG], ['Studienordnungen', L_SO], ['Aufnahme', L_AU], ['Verbleib', L_VB], ['Module', L_MO], ['Lehrformen', L_LF], ['Gruppengrößen', L_GG], ['Curriculum', L_CU], ['Lehraufträge & Export', L_LE]]) XLSX.utils.book_append_sheet(wbL, XLSX.utils.aoa_to_sheet(rows), n);
wbL.Props = wb.Props;
XLSX.writeFile(wbL, path.join(__dirname, '..', 'testdaten', 'Testdaten_Lehrbedarf.xlsx'), {compression: true});
console.log('Lehrbedarf geschrieben:', L_AU.length - 1, 'Aufnahmen');
