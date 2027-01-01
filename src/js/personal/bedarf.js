// Lehrbedarf nach CNW: Studiengänge, Studienordnungen und Aufnahme im Verlauf (Tabelle „Lehrbedarf“).
// Bedarf je Studienjahr = Summe aus Aufnahme × CNW der Studienordnung, nach der der Jahrgang studiert.
import {nf2, parseNum, r2, text} from '../kern/util.js';
import {setzeEinheiten} from '../kern/labor.js';
import {BEDARF_BLAETTER} from '../kern/bedarf.js';
import {parseSemester, semIdx, semLabel, sumR} from './util.js';
import {PS} from './state.js';
import {abschlussArt} from './parse.js';
import {baueCurriculum} from './curriculum.js';

export const key = v => text(v).toLowerCase();
/** Wintersemester, mit dem das Studienjahr eines Semesters beginnt */
export const studienjahrVon = sem => sem % 2 ? sem : sem - 1;
export const studienjahrName = ws => { const j = (ws - 1) / 2; return `${j}/${String((j + 1) % 100).padStart(2, '0')}`; };

/** Gelesene Blätter (kern/parse.js, raw.bedarf) in Datensätze übersetzen; null, wenn keines der Blätter geladen ist */
export function baueBedarf(roh, einheiten) {
  if (!roh || !Object.keys(roh.blaetter).length) return null;
  const zeilen = art => roh.blaetter[art]?.zeilen || [], sem = v => text(v) ? parseSemester(v) : null;
  const sg = zeilen('sg').map(z => ({row: z.row, kz: text(z.kz), name: text(z.name), artRaw: text(z.art), art: abschlussArt(text(z.art)), cluster: text(z.cluster)}));
  setzeEinheiten(sg, einheiten);   // Cluster: Abkürzung → voller Name wie in der Personalliste
  const so = zeilen('so').map(z => { const c = parseNum(z.cnw);
    return {row: z.row, kz: text(z.kz), sg: text(z.sg), name: text(z.name), ab: sem(z.ab), abErr: !!text(z.ab) && sem(z.ab) == null, bis: sem(z.bis), bisErr: !!text(z.bis) && sem(z.bis) == null,
      cnw: c.v > 0 ? c.v : null, cnwRaw: c.v ?? null, cnwErr: !!c.err}; });
  const zahl = v => { const n = parseNum(v); return n.err || n.v != null && (n.v < 0 || !Number.isInteger(n.v)) ? {v: null, err: true} : {v: n.v, err: false}; };
  const au = zeilen('au').map(z => { const pl = zahl(z.pl), anf = zahl(z.anf), n = zahl(z.n);
    return {row: z.row, semRaw: text(z.sem), sem: sem(z.sem), sg: text(z.sg), so: text(z.so), pl: pl.v, plErr: pl.err, anf: anf.v, anfErr: anf.err, n: n.v, nErr: n.err}; });
  return {...roh, sg, so, au, cur: baueCurriculum(roh, einheiten)};
}

const ordnungen = (B, sg) => B.so.filter(o => key(o.sg) === key(sg));
/** Studienordnungen eines Studiengangs, die in einem Semester aufnehmen, die jüngste zuerst */
export const gueltigeOrdnungen = (B, sg, sem) => ordnungen(B, sg).filter(o => !o.abErr && !o.bisErr && (o.ab == null || o.ab <= sem) && (o.bis == null || sem <= o.bis)).sort((a, b) => (b.ab ?? 0) - (a.ab ?? 0));
/** Studienordnung eines Jahrgangs: die eingetragene, sonst die im Startsemester gültige (bei mehreren die jüngste); null = keine */
const ordnungZu = (B, a, sem) => a.so ? ordnungen(B, a.sg).find(o => key(o.kz) === key(a.so)) || null : gueltigeOrdnungen(B, a.sg, sem)[0] || null;

/** Studienjahre von der ersten bis zur letzten Aufnahme, mindestens bis zum Jahr des Tags D */
export function aufnahmejahre(B, D) {
  const jahre = B.au.filter(a => a.sem != null && (a.pl != null || a.anf != null)).map(a => studienjahrVon(a.sem)), heute = studienjahrVon(semIdx(D));
  const von = Math.min(heute, ...jahre), bis = Math.max(heute, ...jahre);
  return Array.from({length: (bis - von) / 2 + 1}, (_, i) => von + 2 * i);
}

/** Aufnahme und Bedarf je Studiengang im Studienjahr ab Wintersemester ws.
 *  Es zählen die Anfänger, solange sie fehlen die Studienplätze. Hat ein Studiengang für das Jahr noch keine Zeile, gelten die Studienplätze
 *  seines letzten früheren Jahres weiter (fort = dieses Jahr), sofern dann noch eine Studienordnung aufnimmt.
 *  posten: je Zeile {sem, so, pl, anf, aufnahme, req}; req ist null, wenn Studienordnung oder CNW fehlt. */
export function bedarfImJahr(B, ws) {
  return B.sg.filter(s => s.kz).map(s => {
    const alle = B.au.filter(a => a.sem != null && key(a.sg) === key(s.kz)), mitZahl = alle.filter(a => a.pl != null || a.anf != null);
    const imJahr = j => mitZahl.filter(a => studienjahrVon(a.sem) === j);
    const jahr = imJahr(ws).length ? ws : Math.max(-Infinity, ...mitZahl.map(a => studienjahrVon(a.sem)).filter(j => j < ws)), fort = jahr === ws || !isFinite(jahr) ? null : jahr;
    const posten = imJahr(jahr).map(a => {
      const sem = a.sem + ws - jahr, so = fort == null ? ordnungZu(B, a, sem) : gueltigeOrdnungen(B, a.sg, sem).find(o => key(o.kz) === key(a.so)) || gueltigeOrdnungen(B, a.sg, sem)[0];
      const aufnahme = fort == null ? a.anf ?? a.pl : a.pl ?? a.anf;
      return {sem, so, pl: a.pl, anf: fort == null ? a.anf : null, aufnahme, req: so?.cnw ? r2(so.cnw * aufnahme) : null};
    }).filter(p => fort == null || p.so);
    const summe = f => posten.some(p => p[f] != null) ? posten.reduce((t, p) => t + (p[f] ?? 0), 0) : null;
    return {sg: s, posten, fort: posten.length ? fort : null, pl: summe('pl'), anf: summe('anf'), aufnahme: summe('aufnahme'),
      req: posten.length && posten.every(p => p.req != null) ? sumR(posten, p => p.req) : null, ohneWert: posten.some(p => p.req == null),
      geplant: posten.some(p => p.anf == null)};
  });
}
/** Zuletzt eingetragene Zahl der Eingeschriebenen bis zum Semester sem; mehrere Zeilen eines Semesters (je Ordnung) zählen zusammen */
export function eingeschriebene(B, sg, sem) {
  const z = B.au.filter(a => key(a.sg) === key(sg) && a.n != null && a.sem != null && a.sem <= sem);
  if (!z.length) return null;
  const letztes = Math.max(...z.map(a => a.sem));
  return z.filter(a => a.sem === letztes).reduce((t, a) => t + a.n, 0);
}
/** Zeilen für die Ansicht Kapazität am Tag D, in der Form des Blatts „Studierende“ (cnw: nur, wenn im Jahr ein einziger Wert gilt) */
export function bedarfAm(B, D) {
  return bedarfImJahr(B, studienjahrVon(semIdx(D))).map(z => {
    const cnw = [...new Set(z.posten.map(p => p.so?.cnw ?? null))];
    return {kz: z.sg.kz, sg: z.sg.name || z.sg.kz, art: z.sg.art, artRaw: z.sg.artRaw, cluster: z.sg.cluster, cnw: cnw.length === 1 ? cnw[0] : null, pl: z.aufnahme, plaetze: z.pl, anf: z.anf, fort: z.fort,
      req: z.posten.length ? z.req : 0, ordnungen: [...new Set(z.posten.map(p => p.so?.kz || 'ohne Ordnung'))], n: eingeschriebene(B, z.sg.kz, semIdx(D)), posten: z.posten};
  });
}

/** Datenprüfung der drei Blätter; add wie in checks.js, clusterDa = Cluster des Personalblatts */
export function pruefeBedarf(B, add, clusterDa) {
  const ref = (art, z, name = '') => ({row: z?.row ?? null, pnr: '', name, vorname: '', sheet: B.blaetter[art]?.blatt || BEDARF_BLAETTER[art].name});
  const CHECK = 'Lehrbedarf: ';
  for (const [art, def] of Object.entries(BEDARF_BLAETTER)) {
    const b = B.blaetter[art];
    if (!b && def.zusatz) continue;
    if (!b) { add('E', CHECK + 'Blatt fehlt', null, 'Blatt', `Blatt „${def.name}“ wurde nicht gefunden – der Bedarf nach CNW ist nicht berechenbar. Nötige Spalten: ${def.felder.filter(f => def.pflicht.includes(f[0]) || def.eins.includes(f[0])).map(f => `„${f[1]}“`).join(', ')}.`); continue; }
    const fehlt = def.felder.filter(([f]) => !(f in b.map) && !(def.frei || ['bem', 'name', 'rsz', 'n', 'so', 'bis']).includes(f));
    if (fehlt.length) add('W', CHECK + 'Spalte fehlt', ref(art), fehlt.map(f => f[1]).join(', '), `Im Blatt „${b.blatt}“ fehlen die Spalten ${fehlt.map(f => `„${f[1]}“`).join(', ')}.`);
    if (!b.zeilen.length) add('W', CHECK + 'Blatt leer', ref(art), 'Blatt', `Das Blatt „${b.blatt}“ enthält keine Datenzeilen.`);
    for (const f of b.fehlerwerte) add('E', CHECK + 'Formel ohne Ergebnis', ref(art), f.zelle, `Blatt „${b.blatt}“, Zelle ${f.zelle}: ${f.wert} – die Zelle zählt als leer.`);
    if (b.ausgeblendet.length) add('I', CHECK + 'Spalten ausgeblendet', ref(art), '', `Ausgeblendete Spalten im Blatt „${b.blatt}“ werden ignoriert: ${b.ausgeblendet.join(', ')}.`);
  }
  for (const d of B.doppelt) add('W', CHECK + 'Blatt doppelt', null, 'Blatt', `Blatt „${d.blatt}“ (${d.datei}) ist ein zweites Blatt der Art „${BEDARF_BLAETTER[d.art].name}“ und wird ignoriert.`);
  if (B.weitere.length) add('I', CHECK + 'Blätter nicht ausgewertet', null, 'Blatt', `Diese Blätter werden für die Rechnung nicht gebraucht: ${B.weitere.join(', ')}.`);

  const gesehen = {}, doppelt = (art, k) => { const m = gesehen[art] ??= new Map(), z = m.get(k.id); if (z) return z; m.set(k.id, k.row); return null; };
  const bekannt = k => B.sg.some(s => s.kz && key(s.kz) === key(k)), hatSg = !!B.blaetter.sg, hatSo = !!B.blaetter.so;
  for (const s of B.sg) {
    const r = ref('sg', s, s.name || s.kz);
    if (!s.kz) { add('E', CHECK + 'Pflichtfeld leer', r, 'Kürzel', 'Kürzel fehlt – der Studiengang wird nicht gezählt.'); continue; }
    const z = doppelt('sg', {id: key(s.kz), row: s.row}); if (z) add('E', CHECK + 'Eintrag doppelt', r, 'Kürzel', `Kürzel „${s.kz}“ steht auch in Zeile ${z} – der Bedarf wird doppelt gezählt.`);
    if (!s.cluster) add('E', CHECK + 'Pflichtfeld leer', r, 'Cluster', 'Cluster fehlt – der Bedarf wird keinem Cluster zugeordnet.');
    else if (!clusterDa.has(s.cluster)) add('W', CHECK + 'Cluster ohne Personal', r, 'Cluster', `Cluster „${s.cluster}“ kommt im Personalblatt nicht vor – seinem Bedarf steht kein Lehrangebot gegenüber.`);
    if (!s.art || s.art === 'Sonstige') add('W', CHECK + 'Abschluss unklar', r, 'Abschluss', s.artRaw ? `Abschluss „${s.artRaw}“ nicht als Bachelor oder Master erkannt.` : 'Abschluss (Bachelor/Master) fehlt.');
    if (hatSo && !ordnungen(B, s.kz).length) add('E', CHECK + 'Studiengang ohne Ordnung', r, 'Studienordnung', `Für „${s.kz}“ steht keine Ordnung im Blatt Studienordnungen – der Bedarf ist nicht berechenbar.`);
  }
  for (const o of B.so) {
    const r = ref('so', o, o.kz || o.name);
    if (!o.kz) add('W', CHECK + 'Pflichtfeld leer', r, 'Studienordnung', 'Kürzel der Studienordnung fehlt – sie kann in der Aufnahme nicht genannt werden.');
    else { const z = doppelt('so', {id: key(o.kz), row: o.row}); if (z) add('E', CHECK + 'Eintrag doppelt', r, 'Studienordnung', `„${o.kz}“ steht auch in Zeile ${z}.`); }
    if (hatSg && !bekannt(o.sg)) add('E', CHECK + 'Studiengang unbekannt', r, 'Studiengang', `„${o.sg || '(leer)'}“ steht nicht im Blatt Studiengänge.`);
    if (o.abErr) add('E', CHECK + 'Semester nicht lesbar', r, 'Aufnahme ab', 'Kein gültiges Semester (erwartet z. B. „WS 2026/27“) – die Ordnung wird nicht verwendet.');
    if (o.bisErr) add('E', CHECK + 'Semester nicht lesbar', r, 'Aufnahme bis', 'Kein gültiges Semester (erwartet z. B. „SS 2027“) – die Ordnung wird nicht verwendet.');
    if (o.ab != null && o.bis != null && o.bis < o.ab) add('E', CHECK + 'Zeitraum verkehrt', r, 'Aufnahme bis', `Aufnahme endet ${semLabel(o.bis)}, beginnt aber erst ${semLabel(o.ab)}.`);
    if (o.cnw == null) add('E', CHECK + 'CNW fehlt/unlesbar', r, 'CNW', o.cnwRaw != null ? `CNW ${nf2.format(o.cnwRaw)} muss größer als 0 sein.` : 'CNW fehlt oder ist keine Zahl – der Bedarf ist nicht berechenbar.');
    else if (o.cnw > 15) add('W', CHECK + 'CNW unplausibel', r, 'CNW', `CNW ${nf2.format(o.cnw)} ist ungewöhnlich hoch.`);
  }
  for (const a of B.au) {
    const r = ref('au', a, [a.sg, a.semRaw].filter(Boolean).join(' · '));
    if (a.sem == null) add('E', CHECK + 'Semester nicht lesbar', r, 'Semester', `„${a.semRaw || '(leer)'}“ ist kein gültiges Semester (erwartet z. B. „WS 2026/27“) – die Zeile wird nicht gezählt.`);
    if (hatSg && !bekannt(a.sg)) { add('E', CHECK + 'Studiengang unbekannt', r, 'Studiengang', `„${a.sg || '(leer)'}“ steht nicht im Blatt Studiengänge – die Zeile wird nicht gezählt.`); continue; }
    for (const [f, n] of [['pl', 'Studienplätze'], ['anf', 'Anfänger'], ['n', 'Eingeschriebene']]) if (a[f + 'Err']) add('E', CHECK + 'Zahl unlesbar', r, n, `${n} ist keine nichtnegative ganze Zahl – der Wert zählt als leer.`);
    if (a.pl == null && a.anf == null && !a.plErr && !a.anfErr && a.n == null) add('W', CHECK + 'Aufnahme ohne Zahl', r, 'Studienplätze', 'Weder Studienplätze noch Anfänger angegeben – die Zeile wird nicht gezählt.');
    if (a.sem == null) continue;
    const z = doppelt('au', {id: [a.sem, key(a.sg), key(a.so)].join('|'), row: a.row}); if (z) add('E', CHECK + 'Eintrag doppelt', r, 'Semester', `${a.sg} steht für ${semLabel(a.sem)} auch in Zeile ${z} – beide Zeilen werden gezählt.`);
    if (!hatSo || a.pl == null && a.anf == null) continue;
    if (a.so) {
      if (!ordnungZu(B, a, a.sem)) add('E', CHECK + 'Studienordnung unbekannt', r, 'Studienordnung', `„${a.so}“ steht nicht als Ordnung von ${a.sg} im Blatt Studienordnungen – der Bedarf ist nicht berechenbar.`);
      else if (!gueltigeOrdnungen(B, a.sg, a.sem).some(o => key(o.kz) === key(a.so))) add('W', CHECK + 'Studienordnung nimmt nicht auf', r, 'Studienordnung', `„${a.so}“ nimmt laut Blatt Studienordnungen in ${semLabel(a.sem)} nicht auf. Gerechnet wird trotzdem mit ihr.`);
    } else {
      const g = gueltigeOrdnungen(B, a.sg, a.sem);
      if (!g.length && ordnungen(B, a.sg).length) add('E', CHECK + 'Keine gültige Studienordnung', r, 'Studienordnung', `Für ${a.sg} nimmt in ${semLabel(a.sem)} keine Studienordnung auf – der Bedarf ist nicht berechenbar. Bitte „Aufnahme ab“ und „Aufnahme bis“ prüfen.`);
      if (g.length > 1) add('W', CHECK + 'Mehrere Studienordnungen', r, 'Studienordnung', `In ${semLabel(a.sem)} nehmen ${g.map(o => o.kz).join(' und ')} auf – gerechnet wird mit ${g[0].kz}. Bitte die Spalte „Studienordnung“ ausfüllen.`);
    }
  }
}
export const bedarfDatei = () => PS.bedarf ? [...new Set(Object.values(PS.bedarf.blaetter).map(b => b.datei))].join(' + ') : '';
