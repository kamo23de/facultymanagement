// Einlesen der Excel-Datei(en): Blätter und Spalten werden an den Überschriften erkannt, nicht am Blattnamen
import {norm, text} from './util.js';
import {ORG} from './org.js';

/** Erwartete Blätter. Spalten: Muster auf der vereinheitlichten Überschrift (norm); pflicht = zum Erkennen nötig. */
export const BLAETTER = {
  vl: {name: 'IuI_Vorlesungsraeume', inhalt: 'Hörsäle, Seminarräume und Labore', pflicht: ['raum', 'typ'], soll: ['geb', 'plaetze', 'flaeche'], felder: {
    raum: /^roomname$/, geb: /^buildingname$/, typ: /^roomtypename$/, lehre: /^roomforlecture$/, plaetze: /^roomnumberofseats$/, flaeche: /^roombasearea$/}},
  pe: {name: 'IuI_Personal', inhalt: 'Zuordnung von Personen zu Räumen', pflicht: ['raum', 'nachname'], soll: ['geb', 'vorname', 'oe'], felder: {
    raum: /^raum(nr|nummer)?$/, geb: /^gebaeude$/, bez: /^bezeichnung$/, nachname: /^(nach)?name$/, vorname: /^vorname$/, oe: /^orgeinheit|^organisationseinheit/}},
  fp: {name: 'IuI_freiePlätze', inhalt: 'Arbeitsplätze in Büroräumen', pflicht: ['raum', 'soll'], soll: ['bez', 'belegt', 'frei'], felder: {
    raum: /^raum(nr|nummer)?$/, bez: /^raumbez/, org: /orgzuordnung/, soll: /^soll.*arbeitsplaetze/, belegt: /^belegt/, frei: /^freie?/}},
  fl: {name: 'IuI_Flaechen', inhalt: 'Flächen aller Räume (optional)', optional: true, pflicht: ['raum', 'flaeche'], soll: ['bez', 'din'], felder: {
    raum: /^raum(nr|nummer)?$/, bez: /^raumbez/, din: /^din277/, flaeche: /nutzungsflaeche.*m2|^flaeche/, ...Object.fromEntries(ORG.map(e => [e.id, e.spalte]))}}
};
/** Titelzeile der Zusatzblätter in einer ausgegebenen Planung – beim erneuten Einlesen werden sie übergangen */
export const PLAN_TITEL = 'Raumplanung IuI –';
export const FELDNAME = {raum: 'Raum', typ: 'Raumtyp', geb: 'Gebäude', plaetze: 'Sitzplätze', flaeche: 'Fläche', nachname: 'Nachname', vorname: 'Vorname',
  oe: 'Org-Einheit', soll: 'Soll Arbeitsplätze', belegt: 'Belegte Arbeitsplätze', frei: 'Freie Arbeitsplätze', bez: 'Raumbezeichnung', din: 'DIN 277-1'};

/** Überschriftenzeile eines Blatts suchen (erste 10 Zeilen) und das Blatt einer Art zuordnen. */
export function erkenneBlatt(rows) {
  for (let z = 0; z < Math.min(rows.length, 10); z++) {
    const kopf = (rows[z] || []).map(norm);
    for (const [art, def] of Object.entries(BLAETTER)) {
      const map = {};
      for (const [feld, re] of Object.entries(def.felder)) {
        const i = kopf.findIndex(k => k && re.test(k));   // bei doppelter Überschrift („Raum“) zählt die erste Spalte
        if (i >= 0) map[feld] = i;
      }
      if (def.pflicht.every(f => f in map)) return {art, kopfzeile: z, map, fehlend: def.soll.filter(f => !(f in map))};
    }
  }
  return null;
}

/** Datenzeilen als Objekte mit Excel-Zeilennummer; leere Zeilen entfallen. */
export function zeilen(rows, erk) {
  const out = [];
  for (let i = erk.kopfzeile + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const o = {};
    let voll = false;
    for (const [feld, sp] of Object.entries(erk.map)) { o[feld] = r[sp] ?? null; if (text(o[feld])) voll = true; }
    if (voll) { o.zeile = i + 1; out.push(o); }
  }
  return out;
}

/** Dateien [{name, data: Uint8Array}] einlesen. Mehrere Dateien ergänzen sich (z. B. Modell + Flächenliste). */
export function leseDateien(dateien) {
  const raw = {dateien: dateien.map(d => d.name), blaetter: {}, unbekannt: [], doppelt: []};
  for (const d of dateien) {
    const wb = XLSX.read(d.data, {type: 'array'});
    for (const sn of wb.SheetNames) {
      // blankrows + range: 0 hält die Zeilennummern deckungsgleich mit Excel
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], {header: 1, defval: null, blankrows: true, range: 0});
      if (!rows.some(r => r.some(c => text(c)))) continue;
      if (text(rows[0]?.[0]).startsWith(PLAN_TITEL)) continue;
      const erk = erkenneBlatt(rows);
      const ort = {datei: d.name, blatt: sn};
      if (!erk) raw.unbekannt.push({...ort, kopf: (rows.find(r => r.some(c => text(c))) || []).map(text).filter(Boolean).slice(0, 8)});
      else if (raw.blaetter[erk.art]) raw.doppelt.push({...ort, art: erk.art});
      else raw.blaetter[erk.art] = {...ort, ...erk, rows, zeilen: zeilen(rows, erk)};
    }
  }
  return raw;
}
