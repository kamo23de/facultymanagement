// Einlesen der Personaldatei: Verträge (Regeln in kern/vertrag.js), Studierende, Ermäßigungen und Lehre
import {parseDate, parseNum, r2} from '../kern/util.js';
import {angabe, mapHeaders, normH, pnrKey, VERTRAG_SPALTEN, vertragAus, VERTRAGSANGABEN} from '../kern/vertrag.js';
import {blattZeilen, LESEN} from '../kern/blatt.js';
import {einheitenHinweis, leseEinheitenblatt, setzeEinheiten} from '../kern/labor.js';
import {erkenneBedarf} from '../kern/bedarf.js';
import {setzeTypen} from '../kern/typ.js';
import {css, parseSemester} from './util.js';
import {CATS, PS} from './state.js';
import {grundKey, lehrartKey, LVVO_FASSUNGEN, nichtAnwesend, parseLvvoGruppe} from './lvvo.js';
import {KONTO_FIELDS, kontoFormeln, leseKontoblatt} from './kontoblatt.js';
import {ergaenzeRolle, leseRollen, ROLLEN_FIELDS} from './rollen.js';

export const FIELDS = VERTRAG_SPALTEN;
export const OPTIONAL_COLS = ['ruht bis', 'Ruheanteil', 'Ruhestand', 'Vertretung für', 'LVVO-Gruppe', 'Deputat', 'Professur', 'Labor'];
/** Optionales Blatt „Ermäßigungen“ (LVVO): eine Zeile je Ermäßigung der Lehrverpflichtung. */
export const ERM_FIELDS = [
  ['pnr', 'Personalnummer', ['personalnummer', 'persnr', 'personalnr', 'pnr']],
  ['name', 'Name', ['name']],
  ['grund', 'Grund', ['grund', 'ermässigungsgrund', 'ermäßigungsgrund', 'ermaessigungsgrund', 'anlass']],
  ['lvs', 'LVS', ['lvs', 'ermässigunglvs', 'ermäßigunglvs', 'umfanglvs', 'sws']],
  ['pct', 'Prozent', ['prozent', 'ermässigungprozent', 'ermäßigungprozent', 'anteilprozent']],
  ['von', 'von', ['von', 'gültigab', 'gueltigab']],
  ['bis', 'bis', ['bis', 'gültigbis', 'gueltigbis']],
  ['text', 'Beschreibung', ['beschreibung']],
  ['rolle', 'Rolle', ['rolle']],
  ['bezug', 'Bezug', ['bezug']],
  ['abw', 'abweichende LVS', ['abweichendelvs']],
  ['genehmigt', 'genehmigt am', ['genehmigtam']],
];
/** Optionales Blatt „Lehre“ (LVVO): gehaltene Lehre, eine Zeile je Lehrveranstaltung und Semester. */
export const LEHRE_FIELDS = [
  ['pnr', 'Personalnummer', ['personalnummer', 'persnr', 'personalnr', 'pnr']],
  ['sem', 'Semester', ['semester', 'studiensemester', 'sem']],
  ['titel', 'Veranstaltung', ['veranstaltung', 'lehrveranstaltung', 'modul', 'titel']],
  ['art', 'Art', ['art', 'veranstaltungsart', 'lehrform', 'typ']],
  ['sws', 'SWS', ['sws', 'semesterwochenstunden', 'wochenstunden']],
  ['anteil', 'Anteil', ['anteil', 'lehrbeteiligung', 'beteiligung']],
  ['anzahl', 'Anzahl', ['anzahl', 'durchführungen', 'durchfuehrungen', 'gruppen']],
  ['lvs', 'LVS', ['lvs', 'angerechnet', 'anrechnung']],
];
/** Zahl der Tarif- bzw. Besoldungsgruppe (E13 → 13, A13 → 13, W2 → 2); null, wenn nicht erkennbar. */
export const tarifNum = t => { const m = /^[EWA]?(\d+)/.exec(String(t || '').replace(/^TV-?L?/, '')); return m ? +m[1] : null; };
export function findTable(rows, fields, minHits) {
  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const map = mapHeaders(rows[r] || [], fields);
    if (Object.keys(map).length >= minHits) return {headerRow: r, map};
  }
  return null;
}

export const str = v => (v == null ? '' : String(v)).replace(/\s+/g, ' ').trim();

export const STUD_FIELDS = [
  ['sg', 'Studiengang', ['studiengang']],
  ['cl', 'Cluster', ['cluster']],
  ['art', 'Art', ['art', 'abschluss', 'abschlussart', 'studienart']],
  ['cnw', 'CNW', ['cnw', 'curricularernormwert', 'curricularnormwert', 'curricularwert']],
  ['pl', 'Studienplätze', ['studienplätze', 'studienplaetze', 'aufnahmekapazität', 'zulassungszahl', 'plätze']],
  ['n', 'Studierende', ['studierende', 'anzahl', 'studierendenzahl', 'eingeschriebene']],
];

/* Namensabgleich (Blatt „Ermäßigungen“ ↔ Personalblatt): Groß-/Kleinschreibung, Akzente, Satzzeichen und Titel
   egal; Schreibweisen „Name, Vorname“, „Vorname Name“, nur Nachname oder mit Initialen („M. Müller“). */
const TITEL = new Set(['dr', 'prof', 'med', 'rer', 'nat', 'ing', 'dipl', 'phil', 'habil', 'pd', 'apl', 'hc', 'mult', 'jur', 'oec', 'pol']);
// Umlaute: „Müller“, „Mueller“ und „Muller“ gelten als gleich (ä/ae, ö/oe, ü/ue)
export const nameTokens = t => String(t ?? '').toLowerCase().replace(/ß/g, 'ss').replace(/([aou])e/g, '$1').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .split(/[^a-z0-9]+/).filter(w => w && !TITEL.has(w));
/** Passt der Name (Freitext) zur Person r? null, wenn kein Name angegeben ist. */
export function nameMatches(text, r) {
  const e = nameTokens(text); if (!e.length) return null;
  const nach = nameTokens(r.name), alle = [...nach, ...nameTokens(r.vorname)];
  if (!e.some(w => w.length > 1 && nach.includes(w))) return false;                 // Nachname muss vorkommen
  return e.every(w => alle.includes(w) || (w.length === 1 && alle.some(a => a.startsWith(w))));
}
/** Blattart nach dem Blattnamen (nur als Hinweis): 'bereiche', 'labore', 'cluster', 'rollen', 'erm', 'lehre', 'stud', 'pers' oder null. */
export function sheetHint(sn) {
  const einheit = einheitenHinweis(sn);
  if (einheit) return einheit;
  const s = normH(sn).replace(/[äöü]/g, c => ({ä: 'a', ö: 'o', ü: 'u'}[c]));
  if (/^rollen?$/.test(s)) return 'rollen';
  if (/zeitkont/.test(s)) return 'konto';
  if (/ermassig|ermaessig|reduktion|entlastung/.test(s)) return 'erm';
  if (/^lehre|lehrveranstalt|lehrleistung|lehrdeputatsnachweis|gehaltenelehre/.test(s)) return 'lehre';
  if (/studier|studieng/.test(s)) return 'stud';
  if (/personal|mitarbeit|beschaftigt/.test(s)) return 'pers';
  return null;
}

/* Spalten des Blatts „Ermäßigungen“ nach Inhalt der Überschrift erkennen (robuster als feste Namen).
   Reihenfolge der Prüfung je Überschrift: Personalnummer, Rolle, Bezug, Genehmigung, abweichender Umfang, von, bis, Prozent, Umfang (LVS), Name, Beschreibung, Grund.
   „Beschreibung“ ist ein Hilfstext und zählt nicht zur Erkennung des Grundes. */
const fold = h => normH(h).replace(/[äöü]/g, c => ({ä: 'a', ö: 'o', ü: 'u'}[c]));
const ERM_RULES = [
  ['pnr', h => /personalnummer|personalnr|persnr|^pnr$|^pernr$/.test(h)],
  ['rolle', h => /^(rolle|rollenkurzel)$/.test(h)],
  ['bezug', h => h === 'bezug'],
  ['genehmigt', h => /^(genehmigt|genehmigung|bewilligt)(am|vom|sdatum)?$/.test(h)],
  ['abw', h => /^abweichend/.test(h)],
  ['von', h => /^(von|ab|beginn|start|anfang|vondatum|beginndatum)$/.test(h) || /(gultig|gueltig|zeitraum|ermassigung|ermaessigung)(ab|von)$/.test(h)],
  ['bis', h => /^(bis|ende|enddatum|bisdatum)$/.test(h) || /(gultig|gueltig|zeitraum|ermassigung|ermaessigung)bis$/.test(h)],
  ['pct', (h, raw) => /prozent/.test(h) || String(raw ?? '').includes('%')],
  ['lvs', h => /lvs|sws|stunden|umfang/.test(h)],
  ['name', h => /^(name|nachname|familienname|person|lehrperson|namevorname|vornamename|namevorname)$/.test(h)],
  ['text', h => /beschreibung|erlauterung|erlaeuterung|bemerkung|kommentar|hinweis|notiz|details?$/.test(h)],
  ['grund', h => /grund|anlass|tatbestand|bezeichnung|aufgabe|funktion|^art|art$/.test(h)],
];
const isNumCell = v => typeof v === 'number' || /^\s*\d+([.,]\d+)?\s*%?\s*$/.test(String(v ?? ''));
export function mapErmHeaders(row, dataRows = []) {
  const map = {}, used = new Set();
  (row || []).forEach((raw, j) => {
    const h = fold(raw); if (!h) return;
    for (const [key, test] of ERM_RULES) if (!(key in map) && test(h, raw)) { map[key] = j; used.add(j); return; }
  });
  // „Ermäßigung“ ohne weiteren Hinweis: nach dem Inhalt entscheiden (Text → Grund, Zahl → Umfang)
  (row || []).forEach((raw, j) => {
    if (used.has(j) || !/ermassig|ermaessig/.test(fold(raw))) return;
    const vals = dataRows.map(r => r && r[j]).filter(v => v != null && String(v).trim() !== '');
    const numeric = vals.length && vals.filter(isNumCell).length >= vals.length / 2;
    if (numeric && !('lvs' in map) && !('pct' in map)) { map.lvs = j; used.add(j); }
    else if (!numeric && !('grund' in map)) { map.grund = j; used.add(j); }
  });
  return map;
}

/** Kopfzeile in den ersten 15 Zeilen suchen: erste Zeile, die alle Pflichtspalten enthält und mindestens minHits
 *  Spalten erkennt. Fehlende Spalten werden aus bis zu zwei Zeilen darüber ergänzt, sofern die Kopfzeile dort leer ist
 *  (zweizeilige Köpfe wie „Zeitraum“ über „von“/„bis“). mapper(row, dataRows) liefert {Schlüssel: Spalte}. */
export function findTableBy(rows, mapper, {required = [], minHits = 1} = {}) {
  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const map = mapper(rows[r] || [], rows.slice(r + 1, r + 21));
    if (!required.every(k => k in map) || Object.keys(map).length < minHits) continue;
    for (let up = 1; up <= 2 && r - up >= 0; up++) {
      const extra = mapper(rows[r - up] || [], rows.slice(r + 1, r + 21));
      for (const [k, j] of Object.entries(extra)) {
        const cell = (rows[r] || [])[j];
        if (!(k in map) && !Object.values(map).includes(j) && (cell == null || String(cell).trim() === '')) map[k] = j;
      }
    }
    return {headerRow: r, map};
  }
  return null;
}
/** Überschriften der wahrscheinlichsten Kopfzeile (für Hinweise bei nicht erkannten Blättern). */
export function headerGuess(rows) {
  let best = null;
  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const cells = (rows[r] || []).filter(c => typeof c === 'string' && c.trim());
    if (cells.length >= 2 && (!best || cells.length > best.length)) best = cells;
  }
  return (best || []).map(c => c.trim()).slice(0, 12);
}

export function readWorkbook(buf, fileName) {
  const wb = XLSX.read(buf, LESEN);
  const sheets = wb.SheetNames.map(sn => ({sn, hint: sheetHint(sn), ...blattZeilen(wb.Sheets[sn], {raw: true, blankrows: false})}));
  // Personalblatt: mindestens sechs bekannte Spalten, darunter eine Vertragsspalte; Blätter, deren Name auf
  // Ermäßigungen, Lehre oder Studierende deutet, nur wenn kein anderes passt
  for (const s of sheets) if (erkenneBedarf(s.rows)) s.kind = 'bedarf';   // Blätter der Tabelle „Lehrbedarf“ liest kern/parse.js
  const persOf = s => { const t = findTable(s.rows, FIELDS, 6); return t && VERTRAGSANGABEN.some(k => k in t.map) ? t : null; };
  let pers = null;
  for (const pass of [s => !['erm', 'lehre', 'stud'].includes(s.hint), () => true]) {
    for (const s of sheets) { if (pers || s.kind || !pass(s)) continue; const t = persOf(s); if (t) { pers = {sn: s.sn, rows: s.rows, ...t}; s.kind = 'pers'; } }
    if (pers) break;
  }
  // Blätter „Cluster“, „Laborbereiche“ und „Labore“ (optional), vor den übrigen: „Leitung (Personalnummer)“ sieht sonst wie eine Personalnummer aus
  const einheiten = {};
  for (const s of sheets) {
    if (s.kind) continue;
    const e = leseEinheitenblatt(s.sn, blattZeilen(wb.Sheets[s.sn], {raw: true, blankrows: true, range: 0}).rows);
    if (e && !einheiten[e.art]) { einheiten[e.art] = e; s.kind = e.art; }
  }
  let stud = null, erm = null, lehre = null, rollen = null, konto = null;
  for (const s of sheets) {
    if (s.kind) continue;
    if (!konto) {
      const t = findTableBy(s.rows, row => mapHeaders(row, KONTO_FIELDS), {required: ['pnr', 'sem', 'ende'], minHits: 4});
      if (t) { konto = {sn: s.sn, rows: s.rows, ...t, formeln: kontoFormeln(wb.Sheets[s.sn], t.map)}; s.kind = 'konto'; continue; }
    }
    if (s.hint === 'konto') continue;   // nicht lesbar: nicht für ein anderes Blatt halten
    if (!rollen && !['erm', 'lehre', 'stud'].includes(s.hint)) {
      const t = findTableBy(s.rows, row => 'pnr' in mapErmHeaders(row) ? {} : mapHeaders(row, ROLLEN_FIELDS), {required: ['rolle', 'lvs'], minHits: 2});
      if (t) { rollen = {sn: s.sn, rows: s.rows, ...t}; s.kind = 'rollen'; continue; }
    }
    if (!stud && s.hint !== 'erm' && s.hint !== 'lehre') {
      const t = findTableBy(s.rows, row => mapHeaders(row, STUD_FIELDS), {required: ['sg'], minHits: 2});
      if (t) { stud = {sn: s.sn, rows: s.rows, ...t}; s.kind = 'stud'; continue; }
    }
    if (!erm && s.hint !== 'lehre') {
      const suche = required => findTableBy(s.rows, mapErmHeaders, {required, minHits: 2}), t = s.hint === 'erm' ? suche(['pnr']) : suche(['pnr', 'grund']) || suche(['pnr', 'rolle']);
      if (t) { erm = {sn: s.sn, rows: s.rows, ...t}; s.kind = 'erm'; continue; }
    }
    if (!lehre && s.hint !== 'erm') {
      const t = findTableBy(s.rows, row => mapHeaders(row, LEHRE_FIELDS), {required: s.hint === 'lehre' ? ['pnr'] : ['pnr', 'sem'], minHits: 3});
      if (t) { lehre = {sn: s.sn, rows: s.rows, ...t}; s.kind = 'lehre'; }
    }
  }
  const ausgeblendet = sheets.filter(s => s.ausgeblendet.length).map(s => ({sn: s.sn, spalten: s.ausgeblendet}));
  // Formeln mit Fehlerwert, nur in den gelesenen Spalten: je Blatt und Spalte die Zellen
  const fehlerwerte = [];
  for (const s of sheets.filter(x => x.kind && x.kind !== 'bedarf' && x.fehlerwerte.length)) {
    const map = {pers, stud, erm, lehre, rollen, konto, ...einheiten}[s.kind].map, erste = XLSX.utils.decode_range(wb.Sheets[s.sn]['!ref']).s.c;
    for (const [feld, nr] of Object.entries(map)) {
      const zellen = s.fehlerwerte.filter(f => XLSX.utils.decode_cell(f.zelle).c === nr + erste);
      if (zellen.length) fehlerwerte.push({sn: s.sn, kind: s.kind, feld, spalte: XLSX.utils.encode_col(nr + erste), zellen});
    }
  }
  if (!pers) throw new Error('Kein Tabellenblatt mit Personaldaten gefunden. Erwartet werden Überschriften wie Personalnummer, Name, Mitarbeiterkreis, VZÄ, Vertragsende, Cluster …' +
    (ausgeblendet.length ? ` Ausgeblendete Spalten werden ignoriert: ${ausgeblendet.flatMap(a => a.spalten).join(', ')}.` : ''));
  const sheetInfo = sheets.map(s => ({sn: s.sn, hint: s.hint, kind: s.kind || null, headers: s.kind ? [] : headerGuess(s.rows)}));
  PS.raw = {fileName, pers, stud, erm, lehre, rollen, konto, einheiten, ausgeblendet, fehlerwerte, sheetNames: wb.SheetNames, sheetInfo};
  buildRecords();
}

/** Abschluss aus Freitext: 'Bachelor', 'Master', 'Sonstige' oder '' (ohne Angabe) */
export function abschlussArt(artRaw) {
  const al = artRaw.toLowerCase();
  if (al.includes('bachelor') || /^(b|ba|bsc|b\.\s?(sc|a|eng|ed)\.?)$/.test(al)) return 'Bachelor';
  if (al.includes('master') || /^(m|ma|msc|m\.\s?(sc|a|eng|ed)\.?)$/.test(al)) return 'Master';
  return artRaw ? 'Sonstige' : '';
}
export function buildRecords() {
  const {pers, stud, erm, lehre} = PS.raw, M = pers.map;
  PS.colMap = M;
  PS.missingCols = FIELDS.filter(f => !(f[0] in M) && f[0] !== 'laborAlt').map(f => f[1]);
  PS.parseIssues = [];
  const get = (row, k) => (k in M ? row[M[k]] : null);
  PS.recs = [];
  for (let i = pers.headerRow + 1; i < pers.rows.length; i++) {
    const row = pers.rows[i];
    if (!row || row.every(c => c == null || String(c).trim() === '')) continue;
    const z = {zeile: i + 1};
    for (const [feld] of FIELDS) z[feld] = get(row, feld);
    const r = Object.assign(vertragAus(z), {rawRow: row, problems: [], kreisRaw: z.kreis, clusterRaw: z.cluster});
    r.tarif = str(z.tarif).toUpperCase().replace(/\s/g, '');
    const dp = parseNum(z.deputat); r.deputat = dp.v == null ? null : r2(dp.v); r.deputatErr = dp.err;
    r.lvvoRaw = str(get(row, 'lvvo')); r.lvvoSpalte = parseLvvoGruppe(r.lvvoRaw);   // LVVO-Gruppe aus der Tabelle (überschreibt die Ableitung)
    r.laborAlt = angabe(z.laborAlt);   // frühere Angabe des Laborbereichs, nur für die Prüfung der Übertragung
    PS.recs.push(r);
  }
  // Studierende
  PS.students = [];
  if (stud) {
    for (let i = stud.headerRow + 1; i < stud.rows.length; i++) {
      const row = stud.rows[i]; if (!row || row.every(c => c == null || String(c).trim() === '')) continue;
      const cell = k => stud.map[k] != null ? row[stud.map[k]] : null;
      const n = parseNum(cell('n')), cnw = parseNum(cell('cnw')), pl = parseNum(cell('pl'));
      const artRaw = str(cell('art')), art = abschlussArt(artRaw);
      PS.students.push({row: i + 1, sg: str(cell('sg')), clusterRaw: cell('cl') ?? '', cluster: str(cell('cl')), n: n.v, nErr: n.err,
        artRaw, art, cnw: cnw.v == null ? null : r2(cnw.v), cnwErr: cnw.err, pl: pl.v, plErr: pl.err});
    }
  }
  setzeEinheiten(PS.recs, PS.raw.einheiten);
  setzeTypen(PS.raw.einheiten);
  setzeEinheiten(PS.students, PS.raw.einheiten);   // Cluster: Kürzel und voller Name meinen denselben
  // Ermäßigungen der Lehrverpflichtung (LVVO)
  PS.reductions = []; PS.rollen = leseRollen(PS.raw.rollen);
  if (erm) {
    for (let i = erm.headerRow + 1; i < erm.rows.length; i++) {
      const row = erm.rows[i]; if (!row || row.every(c => c == null || String(c).trim() === '')) continue;
      const cell = k => erm.map[k] != null ? row[erm.map[k]] : null;
      // Vorbereitete Zeilen, in denen nur die Formeln für Grund und LVS stehen, sind leer
      if (erm.map.rolle != null && !['pnr', 'name', 'rolle', 'bezug', 'text', 'abw', 'von', 'bis'].some(k => str(cell(k))) && !str(cell('grund')) && !parseNum(cell('lvs')).v) continue;
      const abw = parseNum(cell('abw')), abweichend = abw.v != null || !!abw.err, lvs = abweichend ? abw : parseNum(cell('lvs')), p = parseNum(cell('pct')), von = parseDate(cell('von')), bis = parseDate(cell('bis')), genehmigt = parseDate(cell('genehmigt'));
      const grundRaw = str(cell('grund'));
      PS.reductions.push(ergaenzeRolle({row: i + 1, pnr: str(cell('pnr')).replace(/\.0+$/, ''), pk: pnrKey(cell('pnr')), grundRaw, grund: grundKey(grundRaw),
        name: str(cell('name')), text: str(cell('text')),
        lvs: lvs.v == null ? null : r2(lvs.v), lvsErr: lvs.err,
        pct: p.v == null ? null : r2(p.pct || p.v > 1 ? p.v : p.v * 100), pctErr: p.err,   // 0,25 und 25 % bedeuten beide 25 %
        von: von.v, vonErr: von.err, bis: bis.v, bisErr: bis.err,
        rolleRaw: str(cell('rolle')), bezug: str(cell('bezug')), abweichend, genehmigt: genehmigt.v ?? null, genehmigtErr: genehmigt.err}));
    }
  }
  // Gehaltene Lehre (LVVO): angerechnete LVS je Zeile nach § 13 Abs. 5, § 14 und Anlage; § 15 (Deckel) in teaching.js
  PS.teaching = []; PS.konten = leseKontoblatt(PS.raw.konto);
  if (lehre) {
    const F = LVVO_FASSUNGEN[0];
    for (let i = lehre.headerRow + 1; i < lehre.rows.length; i++) {
      const row = lehre.rows[i]; if (!row || row.every(c => c == null || String(c).trim() === '')) continue;
      const cell = k => lehre.map[k] != null ? row[lehre.map[k]] : null;
      const sws = parseNum(cell('sws')), an = parseNum(cell('anteil')), cnt = parseNum(cell('anzahl')), lv = parseNum(cell('lvs'));
      const semRaw = str(cell('sem')), artRaw = str(cell('art')), art = lehrartKey(artRaw), A = F.lehrarten.find(a => a.key === art);
      const t = {row: i + 1, pnr: str(cell('pnr')).replace(/\.0+$/, ''), pk: pnrKey(cell('pnr')), semRaw, sem: parseSemester(semRaw), titel: str(cell('titel')), artRaw, art,
        sws: sws.v, swsErr: sws.err, anteil: an.v == null ? 1 : (an.pct || an.v > 1 ? an.v / 100 : an.v), anteilErr: an.err,
        anzahl: cnt.v == null ? 1 : cnt.v, anzahlErr: cnt.err, lvsEin: lv.v, lvsErr: lv.err};
      // Faktor der Art (unbekannte Art: 1), bei fehlender ständiger Anwesenheit drei Zehntel (§ 14 Abs. 2)
      t.faktor = A ? A.faktor : 1;
      t.nichtAnwesend = nichtAnwesend(artRaw) && t.faktor >= F.nichtAnwesend.ab;
      if (t.nichtAnwesend) t.faktor = F.nichtAnwesend.faktor;
      t.lvs = t.lvsEin != null ? r2(t.lvsEin) : t.sws != null ? r2(t.sws * t.faktor * t.anteil * t.anzahl) : null;
      t.ok = !!t.pnr && t.sem != null && t.lvs != null && !t.swsErr && !t.anteilErr && !t.anzahlErr && !t.lvsErr && t.lvs >= 0 && t.anteil > 0 && t.anteil <= 1;
      PS.teaching.push(t);
    }
  }
  normalizeCategories();
  // Kategorien der Mitarbeiterkreise
  const counts = {};
  PS.recs.forEach(r => { counts[r.kreis || '(ohne Angabe)'] = (counts[r.kreis || '(ohne Angabe)'] || 0) + 1; });
  for (const k of Object.keys(counts)) if (!(k in PS.catMap)) PS.catMap[k] = guessCat(k);
  PS.kreisCounts = counts;
  orderKreise();
}

export function guessCat(k) {
  const s = k.toLowerCase();
  if (/hilfskr|\bshk\b|\bwhk\b|\bshk|tutor|azubi|auszubild/.test(s)) return 'Sonstige';
  if (/lfba|lehrkr|lehrkraft|besondere aufgaben/.test(s)) return 'LfbA';
  if (/prof/.test(s)) return 'Professor/in';
  if (/wimi|wiss|wissenschaftl/.test(s)) return 'WiMi';
  return 'Sonstige';
}
export function orderKreise() {
  const ks = Object.keys(PS.kreisCounts);
  ks.sort((a, b) => CATS.indexOf(PS.catMap[a]) - CATS.indexOf(PS.catMap[b]) || PS.kreisCounts[b] - PS.kreisCounts[a] || a.localeCompare(b, 'de'));
  PS.kreisOrder = ks;
}
export const kreisOf = r => r.kreis || '(ohne Angabe)';
export const clusterOf = r => r.cluster || '(ohne Cluster)';
export function kreisColor(k) {
  const i = PS.kreisOrder.indexOf(k);
  return i >= 0 && i < 8 ? css('--s' + (i + 1)) : css('--muted');
}
export const catColor = c => css('--s' + (CATS.indexOf(c) + 1));

/* Schreibvarianten vereinheitlichen (Groß/Klein, Leerzeichen) */
export function normalizeCategories() {
  for (const field of ['cluster', 'kreis']) {
    const freq = {}, byLow = {};
    const all = PS.recs.map(r => r[field]).concat(field === 'cluster' ? PS.students.map(s => s.cluster) : []);
    all.forEach(v => { if (v) freq[v] = (freq[v] || 0) + 1; });
    for (const v of Object.keys(freq)) { const l = v.toLowerCase(); if (!byLow[l] || freq[v] > freq[byLow[l]]) byLow[l] = v; }
    const fix = o => { if (o[field] && byLow[o[field].toLowerCase()] !== o[field]) { o[field + 'Case'] = o[field]; o[field] = byLow[o[field].toLowerCase()]; } };
    PS.recs.forEach(fix);
    if (field === 'cluster') PS.students.forEach(fix);
  }
}
