// Einlesen der Excel-Datei(en): Blätter und Spalten werden an den Überschriften erkannt, nicht am Blattnamen
import {norm, text} from './util.js';
import {istAlt, vertragsKopf} from './vertrag.js';
import {blattZeilen, LESEN} from './blatt.js';
import {leseEinheitenblatt} from './labor.js';
import {bedarfZeilen, erkenneBedarf} from './bedarf.js';

/** Erwartete Blätter. Spalten: Muster auf der vereinheitlichten Überschrift (norm); pflicht = zum Erkennen nötig. */
export const BLAETTER = {
  vl: {name: 'IuI_Vorlesungsraeume', inhalt: 'Hörsäle, Seminarräume und Labore', pflicht: ['raum', 'typ'], soll: ['geb', 'plaetze', 'flaeche'], felder: {
    raum: /^roomname$/, geb: /^buildingname$/, typ: /^roomtypename$/, lehre: /^roomforlecture$/, plaetze: /^roomnumberofseats$/, flaeche: /^roombasearea$/}},
  pe: {name: 'IuI_Personal', inhalt: 'Zuordnung von Personen zu Räumen', pflicht: ['raum', 'nachname'], soll: ['geb', 'vorname', 'oe'], felder: {
    raum: /^raum(nr|nummer)?$/, geb: /^gebaeude$/, bez: /^bezeichnung$/, nachname: /^(nach)?name$/, vorname: /^vorname$/, oe: /^sapoe|^orgeinheit|^organisationseinheit/}},
  fp: {name: 'IuI_freiePlätze', inhalt: 'Arbeitsplätze in Büroräumen', pflicht: ['raum', 'soll'], soll: ['bez', 'belegt', 'frei'], felder: {
    raum: /^raum(nr|nummer)?$/, bez: /^raumbez/, org: /orgzuordnung/, soll: /^soll.*arbeitsplaetze/, belegt: /^belegt/, frei: /^freie?/}},
  // Personalliste: Spalten erkennt vertrag.js mit den Schreibweisen der Personalplanung
  pl: {name: 'Personal', datei: 'Personalliste', inhalt: 'Personalliste: Verträge und Organisationsebenen', optional: true, kopf: vertragsKopf,
    soll: ['pnr', 'vorname', 'kreis', 'vart', 'beginn', 'ende', 'ruhestand', 'kw', 'oe', 'labor']},
  fb: {name: 'IuI_Flaechen', inhalt: 'Flächen mit Rechtsverhältnis und Nutzung', optional: true, pflicht: ['raum', 'flaeche', 'orgzu'], soll: ['bez', 'din', 'nutzart', 'recht', 'forschung', 'summe'], felder: {
    raum: /^raum(nr|nummer)?$/, geb: /^geb(aeude)?$/, lieg: /^lieg/, bez: /^raumbez/, nutzart: /^nutzungsart$/, dinId: /^din277.*id$/, din: /^din277.*gliederung$/, recht: /^rechtsverhaeltnis/,
    forschung: /^forschungsflaeche/, nutzer: /^raumnutzerbez/, orgzu: /^orgzuordnung/, flaeche: /^anteilraumflaeche/, summe: /^summeraumflaeche/, prof: /^professur$/}},
  fl: {name: 'IuI_Flaechenliste', inhalt: 'Ältere Liste der Fakultätsflächen', optional: true, pflicht: ['raum', 'flaeche'], soll: ['bez', 'din'], felder: {
    raum: /^raum(nr|nummer)?$/, bez: /^raumbez/, din: /^din277/, orgzu: /^raumnutzungdurch/, flaeche: /nutzungsflaeche.*m2|^flaeche/, prof: /^professur$/}}
};
/** Titelzeile der Zusatzblätter in einer ausgegebenen Planung – beim erneuten Einlesen werden sie übergangen */
export const PLAN_TITEL = 'Raumplanung IuI –';
export const FELDNAME = {raum: 'Raum', typ: 'Raumtyp', geb: 'Gebäude', plaetze: 'Sitzplätze', flaeche: 'Fläche', nachname: 'Nachname', vorname: 'Vorname',
  oe: 'Org-Einheit', soll: 'Soll Arbeitsplätze', belegt: 'Belegte Arbeitsplätze', frei: 'Freie Arbeitsplätze', bez: 'Raumbezeichnung', din: 'DIN 277 - Flächengliederung',
  nutzart: 'Nutzungsart', recht: 'Rechtsverhältnis', forschung: 'Forschungsfläche drittmittelfinanziert', summe: 'Summe Raumfläche', orgzu: 'Org.-Zuordnung', prof: 'Professur'};

/** Überschriftenzeile eines Blatts suchen (erste 10 Zeilen) und das Blatt einer Art zuordnen. */
export function erkenneBlatt(rows) {
  for (let z = 0; z < Math.min(rows.length, 10); z++) {
    const kopf = (rows[z] || []).map(h => istAlt(h) ? '' : norm(h));
    for (const [art, def] of Object.entries(BLAETTER)) {
      if (def.kopf) {
        const map = def.kopf(rows[z] || []);
        if (map) return {art, kopfzeile: z, map, fehlend: def.soll.filter(f => !(f in map))};
        continue;
      }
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

/** Vollständig gleiche Zeilen der Personalliste: dupOf = Excel-Zeile der ersten. Verglichen werden alle Spalten, auch die nicht übernommenen. */
function markiereDoppelte(rows, daten) {
  const gesehen = new Map();
  for (const z of daten) { const k = JSON.stringify(rows[z.zeile - 1]); if (gesehen.has(k)) z.dupOf = gesehen.get(k); else gesehen.set(k, z.zeile); }
}

/** Dateien [{name, data: Uint8Array}] einlesen. Mehrere Dateien ergänzen sich (z. B. Modell + Flächenliste). */
export function leseDateien(dateien) {
  const raw = {dateien: dateien.map(d => d.name), blaetter: {}, unbekannt: [], doppelt: [], ausgeblendet: [], bedarf: {blaetter: {}, doppelt: [], weitere: []}}, einheiten = new Map();
  for (const d of dateien) {
    const wb = XLSX.read(d.data, LESEN), unbekannt = raw.unbekannt.length, versteckt = raw.ausgeblendet.length;
    let bedarf = false, anderes = false;
    for (const sn of wb.SheetNames) {
      // blankrows + range: 0 hält die Zeilennummern deckungsgleich mit Excel
      const {rows, ausgeblendet, fehlerwerte} = blattZeilen(wb.Sheets[sn], {blankrows: true, range: 0});
      if (!rows.some(r => r.some(c => text(c)))) continue;
      if (text(rows[0]?.[0]).startsWith(PLAN_TITEL)) continue;
      const ort = {datei: d.name, blatt: sn};
      const be = erkenneBedarf(rows);   // Tabelle „Lehrbedarf“
      if (be) {
        bedarf = true;
        if (raw.bedarf.blaetter[be.art]) raw.bedarf.doppelt.push({...ort, art: be.art});
        else raw.bedarf.blaetter[be.art] = {...ort, ...be, ausgeblendet, fehlerwerte: fehlerwerte.filter(f => Object.values(be.map).includes(XLSX.utils.decode_cell(f.zelle).c)), zeilen: bedarfZeilen(rows, be)};
        continue;
      }
      const erk = erkenneBlatt(rows);
      if (erk) anderes = true;
      if (ausgeblendet.length) raw.ausgeblendet.push({...ort, spalten: ausgeblendet});
      if (!erk) {
        const e = leseEinheitenblatt(sn, rows), je = einheiten.get(d.name) || {};
        if (e && !je[e.art]) { je[e.art] = e; einheiten.set(d.name, je); }
        raw.unbekannt.push({...ort, kopf: (rows.find(r => r.some(c => text(c))) || []).map(text).filter(Boolean).slice(0, 8)});
      } else if (raw.blaetter[erk.art]) raw.doppelt.push({...ort, art: erk.art});
      // Von der Personalliste bleiben nur die benötigten Spalten im Speicher
      else {
        const daten = zeilen(rows, erk);
        if (erk.art === 'pl') markiereDoppelte(rows, daten);
        raw.blaetter[erk.art] = {...ort, ...erk, rows: erk.art === 'pl' ? [] : rows, zeilen: daten};
      }
    }
    // Eigene Datei für den Lehrbedarf: Ihre übrigen Blätter nennt die Datenprüfung des Bereichs Personal, nicht die der Räume
    if (bedarf && !anderes) { raw.bedarf.weitere.push(...raw.unbekannt.splice(unbekannt).map(u => u.blatt)); raw.ausgeblendet.splice(versteckt); }
  }
  if (raw.blaetter.pl) raw.blaetter.pl.einheiten = einheiten.get(raw.blaetter.pl.datei) || {};
  // Die übrigen Blätter der Personaldatei (Laborbereiche, Labore, Studierende, Ermäßigungen, Lehre) und ihre ausgeblendeten Spalten prüft der Bereich Personal
  raw.unbekannt = raw.unbekannt.filter(u => u.datei !== raw.blaetter.pl?.datei);
  raw.ausgeblendet = raw.ausgeblendet.filter(u => u.datei !== raw.blaetter.pl?.datei);
  return raw;
}
