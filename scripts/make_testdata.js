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
const fl = [['Alle Flächen (fiktive Testdaten)'], ['Raum-Nr.', 'Raumbez.', 'Raumnutzung durch', 'DIN 277-1 Nutzungsflächengliederung', 'Anteilige Nutzungsfläche [m²]', 'Laborbereich', 'Labor']];

// Erfundene Organisationsstruktur: Gebäude → Laborbereich, je Etage ein Labor; das jeweils erste Büro gehört zum Labor
const BEREICH = {AA: 'Musterbereich Nord', AD: 'Musterbereich Nord', SB: 'Musterbereich Süd', SI: 'Musterbereich West', SD: 'Musterbereich West', SO: 'Musterbereich West'};
const LABOR = ['Musterlabor Grundlagen', 'Musterlabor Messen', 'Musterlabor Simulation', 'Musterlabor Robotik'];

let person = 0;
for (const [geb, etagen] of [['AA', 3], ['AD', 2], ['SB', 4], ['SI', 2], ['SD', 2], ['SO', 2], ['MA', 1]]) {
  for (let e = 0; e < etagen; e++) {
    const org = BEREICH[geb] ? [BEREICH[geb], LABOR[e]] : ['', ''];
    for (let i = 1; i <= 6; i++) {   // Büros
      const nr = `${geb} 0${e}${60 + i}`, soll = 1 + rnd(3), belegt = Math.min(soll, rnd(soll + 3));
      fp.push([nr, 'Büroraum', 'FAK IuI', soll, belegt, soll - belegt]);
      fl.push([nr, 'Büroraum', 'FAK IuI', 'NUF 2', 10 + soll * 5 + rnd(40) / 10, ...(i === 1 ? org : ['', ''])]);
      for (let k = 0; k < belegt; k++) { pe.push([geb[0], `${geb[0]}_${geb}`, `${nr}, Büroraum`, nr, 'Büroraum', nn[person % nn.length], vn[Math.floor(person / nn.length) % vn.length], FAK]); person++; }
    }
    [['Seminarraum', 'NUF 5', 70, 40], ['Labor', 'NUF 3', 90, 16], ['PC-Pool', 'NUF 5', 60, 24]].forEach(([typ, din, qm, pl], i) => {
      const f = qm + rnd(300) / 10, nr = `0${e}${80 + i}`;
      vl.push([FAK, geb, geb + nr, typ, 1, pl, f]);
      fl.push([`${geb} ${nr}`, typ, 'FAK IuI', din, f, ...(typ === 'Labor' ? org : ['', ''])]);
    });
    fl.push([`${geb} 0${e}90`, 'Lager', 'FAK IuI', 'NUF 4', 12 + rnd(80) / 10, '', '']);
  }
  fl.push([`${geb} -101`, 'Werkstatt', 'FAK IuI', 'NUF 3', 45 + rnd(200) / 10, ...(geb === 'SO' ? ['', 'Musterwerkstatt'] : [BEREICH[geb] || '', BEREICH[geb] ? 'Musterwerkstatt' : ''])]);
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

const wb = XLSX.utils.book_new();
for (const [n, rows] of [['IuI_Vorlesungsraeume', vl], ['IuI_Personal', pe], ['IuI_freiePlätze', fp], ['IuI_Flaechen', fl]]) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n);
wb.Props = {CreatedDate: new Date(Date.UTC(2026, 0, 1))};
XLSX.writeFile(wb, path.join(__dirname, '..', 'testdaten', 'Testdaten_Raumplanung.xlsx'), {compression: true});
console.log('Testdaten geschrieben:', person, 'Personen');
