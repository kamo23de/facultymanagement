// Lehrbedarf aus dem Curriculum: Module, Lehrformen und Gruppengrößen (Tabelle „Lehrbedarf“).
// Teilnehmende desselben Moduls zählen über Studiengänge und Studienordnungen hinweg zusammen (gemeinsame Veranstaltung);
// Gruppen = Teilnehmende ÷ Gruppengröße, aufgerundet; LVS = SWS × Faktor × Gruppen.
import {norm, parseNum, r2, text} from '../kern/util.js';
import {setzeEinheiten} from '../kern/labor.js';
import {BEDARF_BLAETTER} from '../kern/bedarf.js';
import {parseSemester, semLabel, sumR} from './util.js';
import {bedarfImJahr, gueltigeOrdnungen, key, studienjahrName, studienjahrVon} from './bedarf.js';

export const EXTERN = 'EXT';   // „Cluster“ der Module, die eine andere Fakultät lehrt
/** Angebot eines Moduls: 1 = nur Wintersemester, 0 = nur Sommersemester, null = in beiden; bekannt: false, wenn die Angabe nicht gedeutet werden konnte */
export function leseTurnus(v) {
  const n = norm(v), ws = /^(nur|jedes)?(ws|wise|winter(semester)?)$/.test(n), ss = /^(nur|jedes)?(ss|sose|sommer(semester)?)$/.test(n);
  return {nur: ws ? 1 : ss ? 0 : null, bekannt: ws || ss || /^(beide|jedessemester|wsss|wsundss|winterundsommersemester|unregelmaessig)$/.test(n)};
}
const groesserNull = v => { const n = parseNum(v); return {v: n.v > 0 ? n.v : null, err: !!n.err || n.v != null && !(n.v > 0)}; };
/** Anteil: 1, 0,5, 50 % und 50 (als Prozent) */
const anteil = v => { const s = text(v), n = parseNum(s.endsWith('%') ? s.slice(0, -1) : v), x = n.v == null ? null : s.endsWith('%') || n.v > 1 ? n.v / 100 : n.v;
  return {v: x != null && x >= 0 && x <= 1 ? x : null, err: !!n.err || x != null && !(x >= 0 && x <= 1)}; };

/** Blätter zum Curriculum in Datensätze übersetzen; null, solange Module, Lehrformen und Curriculum nicht alle geladen sind */
export function baueCurriculum(roh, einheiten) {
  if (!['mo', 'lf', 'cu'].every(a => roh.blaetter[a])) return null;
  const zeilen = art => roh.blaetter[art]?.zeilen || [];
  const mo = zeilen('mo').map(z => ({row: z.row, kz: text(z.mk), name: text(z.name), cluster: text(z.cluster), turnusRaw: text(z.turnus), turnus: leseTurnus(z.turnus)}));
  setzeEinheiten(mo, einheiten);
  for (const m of mo) if (m.clusterKz.toUpperCase() === EXTERN) m.cluster = EXTERN;
  const gg = zeilen('gg').map(z => ({row: z.row, art: text(z.art), gr: groesserNull(z.gr), faktor: groesserNull(z.faktor)})), standard = a => gg.find(g => norm(g.art) === norm(a));
  const lf = zeilen('lf').map(z => { const art = text(z.art), sws = groesserNull(z.sws), gr = groesserNull(z.gr), fest = groesserNull(z.fest), faktor = groesserNull(z.faktor), st = standard(art);
    return {row: z.row, mk: text(z.mk), art, sws: sws.v, swsErr: sws.v == null, gr: gr.v ?? st?.gr.v ?? null, grErr: gr.err, fest: fest.v, festErr: fest.err,
      faktor: faktor.v ?? st?.faktor.v ?? (/^exkursion/.test(norm(art)) ? 0.3 : 1), faktorErr: faktor.err}; });
  const cu = zeilen('cu').map(z => { const fs = groesserNull(z.fs), a = anteil(z.anteil), art = text(z.art), wahl = /^wahl/.test(norm(art));
    return {row: z.row, so: text(z.so), mk: text(z.mk), fs: Number.isInteger(fs.v) ? fs.v : null, art, wahl, anteil: a.v ?? (a.err || wahl ? null : 1), anteilErr: a.err, zug: text(z.zug)}; });
  const vb = zeilen('vb').map(z => ({row: z.row, sg: text(z.sg), fs: Array.from({length: 12}, (_, i) => anteil(z[`fs${i + 1}`]))}));
  const le = zeilen('le').map(z => { const sem = text(z.sem) ? parseSemester(z.sem) : null, art = norm(z.art);
    return {row: z.row, semRaw: text(z.sem), sem, artRaw: text(z.art), art: art.startsWith('lehrauftr') ? 'auftrag' : art.startsWith('export') ? 'export' : null, cluster: text(z.cluster), mk: text(z.mk), lvs: groesserNull(z.lvs).v}; });
  setzeEinheiten(le, einheiten);
  return {mo, lf, gg, cu, vb, le};
}

/** Anteil eines Jahrgangs, der ein Fachsemester erreicht; ohne Angabe 100 % */
const verbleib = (C, sg, fs) => C.vb.find(v => key(v.sg) === key(sg))?.fs[fs - 1]?.v ?? 1;
const rechenbar = c => c.fs != null && c.anteil != null;
const gruppen = (l, n) => !(n > 0) ? 0 : l.fest ?? (l.gr ? Math.ceil(Math.round(n * 1e4) / 1e4 / l.gr) : null);

/** Bedarf aus dem Curriculum im Studienjahr ab Wintersemester ws.
 *  zeilen: je Curriculumszeile {c, so, sg, modul, n: [WS, SS], allein, req}; module: je Modul und Zug {modul, zug, cluster, zeilen, n, formen, lvs: [WS, SS], allein};
 *  allein = LVS, wenn jede Studienordnung ihre eigenen Gruppen hätte. ohneGroesse: Lehrformen ohne Gruppengröße (zählen nicht), luecken: Studiengänge, deren ältere Jahrgänge fehlen */
export function curriculumImJahr(B, ws) {
  const C = B.cur, ordnung = kz => B.so.find(o => o.kz && key(o.kz) === key(kz)), modul = kz => C.mo.find(m => m.kz && key(m.kz) === key(kz));
  const gueltig = C.cu.filter(c => ordnung(c.so) && modul(c.mk)), tief = Math.max(0, ...gueltig.filter(rechenbar).map(c => c.fs));
  // Jahrgänge: wie in der CNW-Rechnung, auch für noch nicht eingetragene Jahre; bis zum höchsten Fachsemester zurück
  const jahrgaenge = [];
  for (let j = ws; j >= ws - tief - 1; j -= 2) for (const z of bedarfImJahr(B, j)) for (const p of z.posten) if (p.so) jahrgaenge.push({so: p.so, sem: p.sem, n: p.aufnahme});
  const start = (so, sem) => jahrgaenge.filter(g => g.so === so && g.sem === sem).reduce((t, g) => t + g.n, 0);
  const formen = mk => C.lf.filter(l => key(l.mk) === key(mk) && l.sws != null), lvs = (l, n) => r2((gruppen(l, n) ?? 0) * l.sws * l.faktor), summe = (fs, n) => sumR(fs, l => lvs(l, n));

  const zeilen = gueltig.filter(rechenbar).map(c => {
    const so = ordnung(c.so), m = modul(c.mk), q = c.anteil * verbleib(C, so.sg, c.fs), nur = m.turnus.nur;
    // Fällt das Fachsemester in die Lücke eines nur jährlich angebotenen Moduls, wird es im nächsten Semester belegt
    const n = [ws, ws + 1].map(s => nur != null && s % 2 !== nur ? 0 : q * (start(so, s - c.fs + 1) + (nur == null ? 0 : start(so, s - c.fs))));
    return {c, so, sg: so.sg, modul: m, n, allein: r2(summe(formen(c.mk), n[0]) + summe(formen(c.mk), n[1]))};
  });
  const module = new Map();
  for (const z of zeilen) { const id = key(z.modul.kz) + '\u0000' + key(z.c.zug), m = module.get(id) ?? {modul: z.modul, zug: z.c.zug, cluster: z.modul.cluster, zeilen: []}; m.zeilen.push(z); module.set(id, m); }
  for (const m of module.values()) {
    const fs = formen(m.modul.kz);
    m.n = [0, 1].map(i => m.zeilen.reduce((t, z) => t + z.n[i], 0));
    m.formen = fs.map(l => ({l, gruppen: m.n.map(n => gruppen(l, n)), lvs: m.n.map(n => lvs(l, n))}));
    m.lvs = m.n.map(n => summe(fs, n)); m.allein = sumR(m.zeilen, z => z.allein);
    // Auf die Studienordnungen wird nach Teilnehmenden verteilt
    for (const z of m.zeilen) z.req = [0, 1].reduce((t, i) => t + (m.n[i] ? m.lvs[i] * z.n[i] / m.n[i] : 0), 0);
  }
  const genutzt = [...module.values()].filter(m => m.n[0] + m.n[1] > 0);
  const luecken = [...new Set(zeilen.map(z => z.sg))].filter(sg => {
    const erstes = Math.min(...B.au.filter(a => a.sem != null && key(a.sg) === key(sg) && (a.pl != null || a.anf != null)).map(a => studienjahrVon(a.sem))), fs = Math.max(...zeilen.filter(z => z.sg === sg).map(z => z.c.fs));
    for (let j = ws - 2; j > ws - fs; j -= 2) if (j < erstes && gueltigeOrdnungen(B, sg, j).some(o => zeilen.some(z => z.so === o))) return true;
    return false;
  });
  const sonst = art => C.le.filter(l => l.art === art && l.lvs != null && (l.sem === ws || l.sem === ws + 1));
  return {zeilen, module: genutzt, luecken, offen: gueltig.filter(c => !rechenbar(c)), ohneGroesse: genutzt.flatMap(m => m.formen.filter(f => f.gruppen.includes(null)).map(f => ({modul: m.modul, l: f.l}))),
    ohneForm: genutzt.filter(m => !m.formen.length).map(m => m.modul), auftraege: sonst('auftrag'), export: sonst('export'), ordnungen: [...new Set(gueltig.map(c => ordnung(c.so)))]};
}
/** Curricularwert einer Studienordnung aus dem Curriculum: Summe aus SWS × Faktor ÷ Gruppengröße × Anteil. null, wenn eine Gruppengröße fehlt */
export function curricularwert(B, so) {
  const C = B.cur; let summe = 0;
  for (const c of C.cu.filter(x => key(x.so) === key(so.kz) && rechenbar(x))) for (const l of C.lf.filter(x => key(x.mk) === key(c.mk) && x.sws != null)) { if (!l.gr) return null; summe += c.anteil * l.sws * l.faktor / l.gr; }
  return r2(summe);
}

/** Datenprüfung der Blätter zum Curriculum; add wie in checks.js */
export function pruefeCurriculum(B, add, clusterDa, ws) {
  const CHECK = 'Curriculum: ', C = B.cur, da = ['mo', 'lf', 'cu'].filter(a => B.blaetter[a]), name = a => BEDARF_BLAETTER[a].name;
  const ref = (art, z, n = '') => ({row: z?.row ?? null, pnr: '', name: n, vorname: '', sheet: B.blaetter[art]?.blatt || name(art)});
  if (!C) { if (da.length) add('W', CHECK + 'Blatt fehlt', null, 'Blatt', `Für den Bedarf aus dem Curriculum fehlen: ${['mo', 'lf', 'cu'].filter(a => !B.blaetter[a]).map(a => `„${name(a)}“`).join(', ')}. Der Bedarf nach CNW ist davon nicht betroffen.`); return; }
  const modul = new Map(), zug = new Set(), form = new Set(C.lf.map(l => key(l.mk))), ordnung = new Map(B.so.map(o => [key(o.kz), o]));
  for (const m of C.mo) {
    const r = ref('mo', m, m.name || m.kz), k = key(m.kz);
    if (!k) { add('E', CHECK + 'Pflichtfeld leer', r, 'Modulkennung', 'Modulkennung fehlt – das Modul wird nicht gezählt.'); continue; }
    if (modul.has(k)) add('E', CHECK + 'Eintrag doppelt', r, 'Modulkennung', `„${m.kz}“ steht auch in Zeile ${modul.get(k)} – es gilt die erste Zeile.`); else modul.set(k, m.row);
    if (!m.turnus.bekannt) add('W', CHECK + 'Turnus unklar', r, 'Turnus', `Turnus „${m.turnusRaw || '(leer)'}“ nicht erkannt (erwartet: WS, SS oder beide) – gerechnet wird mit beiden Semestern.`);
  }
  for (const c of new Set(C.mo.map(m => m.cluster))) if (c && c !== EXTERN && !clusterDa.has(c)) { const l = C.mo.filter(m => m.cluster === c);
    add('W', CHECK + 'Cluster ohne Personal', ref('mo', l[0], l[0].name), 'Cluster', `Cluster „${c}“ kommt im Personalblatt nicht vor – dem Bedarf seiner ${l.length} Module steht kein Lehrangebot gegenüber.`); }
  const ohneCluster = C.mo.filter(m => m.kz && !m.cluster);
  if (ohneCluster.length) add('W', CHECK + 'Module ohne Cluster', ref('mo'), 'Cluster', `${ohneCluster.length} von ${C.mo.length} Modulen haben keinen Cluster – ihr Bedarf wird keinem Cluster zugeordnet: ${ohneCluster.slice(0, 8).map(m => m.name || m.kz).join(', ')}${ohneCluster.length > 8 ? ' …' : ''}.`);
  for (const g of C.gg) if (g.gr.err) add('E', CHECK + 'Zahl unlesbar', ref('gg', g, g.art), 'Gruppengröße', 'Gruppengröße muss eine Zahl größer als 0 sein.');
  for (const l of C.lf) {
    const r = ref('lf', l, `${l.mk} · ${l.art}`);
    if (!modul.has(key(l.mk))) add('E', CHECK + 'Modul unbekannt', r, 'Modulkennung', `„${l.mk || '(leer)'}“ steht nicht im Blatt Module – die Zeile wird nicht gezählt.`);
    if (l.swsErr) add('E', CHECK + 'Zahl unlesbar', r, 'SWS', 'SWS fehlen oder sind keine Zahl größer als 0 – die Lehrform wird nicht gezählt.');
    for (const [f, n] of [['gr', 'Gruppengröße'], ['fest', 'Gruppen fest'], ['faktor', 'Faktor']]) if (l[f + 'Err']) add('E', CHECK + 'Zahl unlesbar', r, n, `${n} ist keine Zahl größer als 0 – der Wert zählt als leer.`);
  }
  const ohneGr = C.lf.filter(l => l.sws != null && !l.gr && !l.fest), arten = [...new Set(ohneGr.map(l => l.art || '(ohne Lehrform)'))];
  if (ohneGr.length) add('W', CHECK + 'Gruppengröße fehlt', ref('lf'), 'Gruppengröße', `Bei ${ohneGr.length} Lehrformen fehlt die Gruppengröße, sie zählen nicht mit: ${arten.join(', ')}. Ein Richtwert je Lehrform im Blatt „Gruppengrößen“ genügt.`);
  for (const c of C.cu) {
    const r = ref('cu', c, `${c.so} · ${c.mk}`), id = [c.so, c.mk, c.zug].map(key).join('|');
    if (!ordnung.has(key(c.so))) add('E', CHECK + 'Studienordnung unbekannt', r, 'Studienordnung', `„${c.so || '(leer)'}“ steht nicht im Blatt Studienordnungen – die Zeile wird nicht gezählt.`);
    if (!modul.has(key(c.mk))) add('E', CHECK + 'Modul unbekannt', r, 'Modulkennung', `„${c.mk || '(leer)'}“ steht nicht im Blatt Module – die Zeile wird nicht gezählt.`);
    else if (!form.has(key(c.mk))) add('W', CHECK + 'Modul ohne Lehrform', r, 'Modulkennung', `Für „${c.mk}“ steht keine Zeile im Blatt Lehrformen – es zählt mit 0 LVS.`);
    if (zug.has(id)) add('W', CHECK + 'Eintrag doppelt', r, 'Modulkennung', `„${c.mk}“ steht mehrfach im Curriculum von ${c.so} – alle Zeilen werden gezählt.`); zug.add(id);
    if (c.anteilErr) add('E', CHECK + 'Zahl unlesbar', r, 'Anteil', 'Anteil muss zwischen 0 und 100 % liegen – die Zeile wird nicht gezählt.');
    else if (!c.wahl && c.fs == null) add('E', CHECK + 'Fachsemester fehlt', r, 'Fachsemester', 'Fachsemester fehlt oder ist keine ganze Zahl – die Zeile wird nicht gezählt.');
  }
  const wahl = C.cu.filter(c => c.wahl && !rechenbar(c) && !c.anteilErr);
  if (wahl.length) add('I', CHECK + 'Wahlpflicht ohne Anteil', ref('cu'), 'Anteil', `${wahl.length} Wahlpflichtzeilen haben noch keinen Anteil oder kein Fachsemester und zählen nicht mit.`);
  for (const v of C.vb) {
    const r = ref('vb', v, v.sg);
    if (!B.sg.some(s => s.kz && key(s.kz) === key(v.sg))) add('E', CHECK + 'Studiengang unbekannt', r, 'Studiengang', `„${v.sg || '(leer)'}“ steht nicht im Blatt Studiengänge.`);
    v.fs.forEach((f, i) => { if (f.err) add('E', CHECK + 'Zahl unlesbar', r, `FS ${i + 1}`, 'Anteil muss zwischen 0 und 100 % liegen – gerechnet wird mit 100 %.'); });
  }
  for (const l of C.le) {
    const r = ref('le', l, [l.artRaw, l.semRaw].filter(Boolean).join(' · '));
    if (l.sem == null) add('E', CHECK + 'Semester nicht lesbar', r, 'Semester', `„${l.semRaw || '(leer)'}“ ist kein gültiges Semester – die Zeile wird nicht gezählt.`);
    if (!l.art) add('E', CHECK + 'Art unbekannt', r, 'Art', `„${l.artRaw || '(leer)'}“ ist weder Lehrauftrag noch Export – die Zeile wird nicht gezählt.`);
    if (l.lvs == null) add('E', CHECK + 'Zahl unlesbar', r, 'LVS', 'LVS fehlen oder sind keine Zahl größer als 0 – die Zeile wird nicht gezählt.');
  }
  const {luecken} = curriculumImJahr(B, ws);
  if (luecken.length) add('W', CHECK + 'Ältere Jahrgänge fehlen', ref('au'), 'Semester', `Für das Studienjahr ${studienjahrName(ws)} fehlen in der Aufnahme ältere Jahrgänge von ${luecken.join(', ')} – der Bedarf ihrer höheren Fachsemester (${semLabel(ws)} und ${semLabel(ws + 1)}) ist zu niedrig.`);
}
