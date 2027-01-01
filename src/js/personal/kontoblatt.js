// Blatt „Zeitkonto“ der Personaldatei (optional): festgestellte Semester der LVVO-Zeitkonten lesen, prüfen und das fortgeschriebene Blatt erzeugen
import {parseDate, parseNum, r2} from '../kern/util.js';
import {pnrKey} from '../kern/vertrag.js';
import {fmtD, parseSemester, semEnd, semLabel, semStart} from './util.js';
import {PS} from './state.js';
import {lvvoFassung} from './lvvo.js';
import {str} from './parse.js';
import {usedBase} from './model.js';
import {lvvo, lvvoGruppe, zeitkonto} from './teaching.js';

/** Blatt „Zeitkonto“: eine Zeile je Person und Semester */
export const KONTO_FIELDS = [
  ['pnr', 'Personalnummer', ['personalnummer', 'persnr', 'personalnr', 'pnr']],
  ['name', 'Name', ['name']],
  ['sem', 'Semester', ['semester', 'sem']],
  ['anfang', 'Anfangsstand', ['anfangsstand', 'kontoanfang', 'anfang']],
  ['regel', 'Regellehrverpflichtung', ['regellehrverpflichtung']],
  ['erm', 'Ermäßigung', ['ermässigung', 'ermaessigung']],
  ['soll', 'Soll', ['soll']],
  ['ist', 'Ist', ['ist', 'gehalten']],
  ['saldo', 'Saldo', ['saldo']],
  ['verfallen', 'verfallen', ['verfallen']],
  ['ende', 'Endstand', ['endstand', 'kontoende', 'kontostand']],
  ['status', 'Status', ['status']],
  ['am', 'festgestellt am', ['festgestelltam']],
];
const KONTO_ZAHLEN = ['anfang', 'regel', 'erm', 'soll', 'ist', 'saldo', 'verfallen', 'ende'];
const istFest = v => /^festgestellt/i.test(str(v));

/** Zeilen des Blatts. fest: Semester ist festgestellt (ohne Status genügt das Datum); ok: Der festgestellte Stand ist brauchbar.
 *  Vorläufige Zeilen haben keine Wirkung, diese Semester rechnet die App selbst. */
export function leseKontoblatt(blatt) {
  const aus = [], belegt = new Set();
  if (!blatt) return aus;
  for (let i = blatt.headerRow + 1; i < blatt.rows.length; i++) {
    const row = blatt.rows[i]; if (!row) continue;
    const cell = k => blatt.map[k] != null ? row[blatt.map[k]] : null;
    if (!['pnr', 'name', 'sem', 'status', 'am'].some(k => str(cell(k)))) continue;   // leere Zeilen, auch solche mit Formeln ohne Person
    const am = parseDate(cell('am')), statusRaw = str(cell('status')), semRaw = str(cell('sem'));
    const z = {row: i + 1, pnr: str(cell('pnr')).replace(/\.0+$/, ''), pk: pnrKey(cell('pnr')), name: str(cell('name')), semRaw, sem: parseSemester(semRaw), statusRaw,
      fest: statusRaw ? istFest(statusRaw) : am.v != null, am: am.v ?? null, amErr: am.err, fehler: []};
    for (const k of KONTO_ZAHLEN) { const p = parseNum(cell(k)); z[k] = p.v == null ? null : r2(p.v); if (p.err) z.fehler.push(k); }
    z.ok = z.fest && !!z.pk && z.sem != null && z.ende != null && !z.fehler.length;
    const key = z.pk + '|' + z.sem;
    if (z.ok && belegt.has(key)) { z.doppelt = true; z.ok = false; }
    if (z.ok) belegt.add(key);
    aus.push(z);
  }
  return aus;
}
/** Zellen mit Formel im Endstand festgestellter Zeilen: Excel rechnet sie neu, der Stand wäre dann nicht fest */
export function kontoFormeln(ws, map) {
  if (map.status == null) return [];
  const {s, e} = XLSX.utils.decode_range(ws['!ref']), zelle = (r, k) => XLSX.utils.encode_cell({r, c: map[k] + s.c});
  return Array.from({length: e.r - s.r + 1}, (_, i) => s.r + i).filter(r => istFest(ws[zelle(r, 'status')]?.v) && ws[zelle(r, 'ende')]?.f).map(r => zelle(r, 'ende'));
}
/** Festgestellte Semester einer Person: Semester → Zeile */
export const festeSemester = r => new Map((PS.konten || []).filter(z => z.ok && z.pk === r.pk).map(z => [z.sem, z]));
/** Personen und Semester mit Lehre oder festgestelltem Zeitkonto */
export const erfassteSemester = () => [...(PS.teaching || []), ...(PS.konten || [])].filter(t => t.ok).map(t => ({pk: t.pk, sem: t.sem}));

/** Werte eines festgestellten Semesters. Fehlt außer dem Endstand eine Angabe, wird sie passend dazu ergänzt. */
export function festeWerte(z, {soll: sollNeu, ist: istNeu, regel}) {
  const soll = z.soll ?? sollNeu, ist = z.ist ?? (z.saldo != null ? r2(soll + z.saldo) : istNeu), saldo = r2(ist - soll), verfallen = z.verfallen ?? 0;
  return {fest: z, regelLvs: z.regel ?? regel, soll, ist, saldo, verfallen, ende: z.ende, anfang: z.anfang ?? r2(z.ende + verfallen - saldo)};
}

/** Prüfregeln für das Blatt „Zeitkonto“; add wie in checks.js, byPnr: Personalnummer → Person */
export function pruefeKontoblatt(add, byPnr, nf) {
  const sn = PS.raw.konto.sn, ungenutzt = 'Der festgestellte Stand wird nicht verwendet, die App rechnet dieses Semester selbst.', anders = (a, b) => a != null && b != null && Math.abs(a - b) > 0.005;
  if (PS.raw.konto.formeln.length) add('W', 'Zeitkonto: Formel im festgestellten Stand', {row: null, pnr: '', name: '', vorname: '', sheet: sn}, 'Endstand',
    `${PS.raw.konto.formeln.length} festgestellte Semester enthalten im Endstand eine Formel: ${PS.raw.konto.formeln.slice(0, 8).join(', ')}${PS.raw.konto.formeln.length > 8 ? ' …' : ''}. Excel rechnet sie bei jeder Änderung neu. Damit der Stand fest bleibt, bitte als Werte einfügen oder das Blatt aus dem Reiter LVVO-Zeitkonten übernehmen.`);
  for (const z of PS.konten) {
    const p = byPnr.get(z.pk), ref = {row: z.row, pnr: z.pnr, pk: z.pk, name: p ? p.name : z.name, vorname: p ? p.vorname : '', sheet: sn};
    if (z.statusRaw && !z.fest && !/^(vorläufig|vorlaeufig|offen|geplant|laufend)/i.test(z.statusRaw)) add('W', 'Zeitkonto: Status nicht erkannt', ref, 'Status', `„${z.statusRaw}“ ist weder „festgestellt“ noch „vorläufig“. Die Zeile zählt als vorläufig, die App rechnet das Semester selbst.`);
    if (!z.fest) continue;
    if (!z.pk) { add('E', 'Zeitkonto: Pflichtfeld leer', ref, 'Personalnummer', `Personalnummer fehlt. ${ungenutzt}`); continue; }
    if (z.sem == null) { add('E', 'Zeitkonto: Semester nicht erkannt', ref, 'Semester', `„${z.semRaw || '(leer)'}“ ist keine Semesterangabe (erwartet z. B. „WS 2026/27“). ${ungenutzt}`); continue; }
    if (!p) { add('W', 'Zeitkonto: Person nicht gefunden', ref, 'Personalnummer', `Personalnummer ${z.pnr} kommt im Personalblatt nicht vor. Die Zeile bleibt beim Fortschreiben erhalten, erscheint aber in keiner Ansicht.`); continue; }
    const sl = semLabel(z.sem);
    for (const k of z.fehler) { const f = KONTO_FIELDS.find(q => q[0] === k)[1]; add('E', 'Zeitkonto: Zahl nicht lesbar', ref, f, `${sl}: ${f} ist keine Zahl. ${ungenutzt}`); }
    if (z.ende == null && !z.fehler.includes('ende')) add('E', 'Zeitkonto: Endstand fehlt', ref, 'Endstand', `${sl} ist festgestellt, hat aber keinen Endstand. ${ungenutzt}`);
    if (z.doppelt) add('E', 'Zeitkonto: Semester doppelt', ref, 'Semester', `${sl} ist für diese Person schon weiter oben festgestellt. Es zählt die erste Zeile.`);
    if (z.amErr) add('W', 'Zeitkonto: Datum nicht lesbar', ref, 'festgestellt am', '„festgestellt am“ ist kein gültiges Datum. Auf die Rechnung hat das keinen Einfluss.');
    if (!z.ok) continue;
    if (lvvoFassung(semStart(z.sem)).gruppen[lvvoGruppe(p).key].art !== 'regel') { add('W', 'Zeitkonto: Person ohne Konto', ref, 'Personalnummer', 'Ein Zeitkonto führen nur Professuren und LfbA (§ 11 Abs. 3). Die Zeile wird nicht verwendet.'); continue; }
    if (semEnd(z.sem) >= PS.today) add('W', 'Zeitkonto: Semester noch nicht abgeschlossen', ref, 'Status', `${sl} endet erst am ${fmtD(semEnd(z.sem))}, ist aber schon festgestellt.`);
    const saldo = z.soll != null && z.ist != null ? r2(z.ist - z.soll) : z.saldo;
    if (anders(z.saldo, saldo) || z.anfang != null && saldo != null && anders(z.ende, r2(z.anfang + saldo - (z.verfallen ?? 0))))
      add('W', 'Zeitkonto: Rechnung geht nicht auf', ref, 'Endstand', `${sl}: Anfangsstand + Ist − Soll − verfallen ergibt nicht den Endstand ${nf(z.ende)} LVS. Es zählt der festgestellte Endstand.`);
    const k = zeitkonto(p), i = k.semester.findIndex(e => e.sem === z.sem), e = k.semester[i], vor = k.semester[i - 1];
    if (vor && anders(z.anfang, r2(vor.ende + e.uebertrag))) add('W', 'Zeitkonto: Anfangsstand passt nicht', ref, 'Anfangsstand', `${sl}: Anfangsstand ${nf(z.anfang)} LVS, das Vorsemester endet mit ${nf(vor.ende)} LVS${vor.fest ? '' : ' (von der App gerechnet)'}. Es zählt der festgestellte Stand.`);
    const abw = [anders(z.soll, e.gerechnet.soll) && `Soll ${nf(z.soll)} statt ${nf(e.gerechnet.soll)} LVS`, e.zeilen.length && anders(z.ist, e.gerechnet.ist) && `Ist ${nf(z.ist)} statt ${nf(e.gerechnet.ist)} LVS`].filter(Boolean);
    if (abw.length) add('W', 'Zeitkonto: Angaben später geändert', ref, 'Soll/Ist', `${sl} ist festgestellt, nach den heutigen Blättern ergäbe sich etwas anderes: festgestellt sind ${abw.join(', ')}. Es bleibt beim festgestellten Stand.`);
  }
  // Ein Übertrag nach einem festgestellten Semester käme zum übernommenen Endstand noch dazu
  for (const p of byPnr.values()) {
    const k = festeSemester(p).size ? zeitkonto(p) : null;
    k?.semester.forEach((e, i) => { if (e.uebertrag && !e.fest && k.semester.slice(0, i).some(v => v.fest)) add('W', 'Zeitkonto: Übertrag nach Feststellung', p, 'Lehre', `${semLabel(e.sem)}: Der Übertrag von ${nf(e.uebertrag)} LVS kommt zum festgestellten Endstand hinzu. Ist er darin schon enthalten, bitte die Zeile im Blatt „Lehre“ löschen.`); });
  }
}

/** Fortgeschriebenes Blatt „Zeitkonto“ als Zeilen, nur Werte: festgestellte Semester unverändert, alle übrigen gerechnet und vorläufig.
 *  Immer alle Personen, auch festgestellte Zeilen ohne Person im Personalblatt, damit das Blatt das alte ersetzen kann. */
export function kontoblattZeilen() {
  const gesehen = new Set(), zeilen = [], aus = (pnr, name, sem, w, status, am) => zeilen.push({name, sem, z: [pnr, name, semLabel(sem), w.anfang, w.regel, w.erm, w.soll, w.ist, w.saldo, w.verfallen, w.ende, status, am == null ? null : fmtD(am)]});
  const ausFest = (z, name) => aus(z.pnr, name, z.sem, z, 'festgestellt', z.am);
  for (const r of usedBase()) {
    if (gesehen.has(r.pk)) continue;
    const k = zeitkonto(r); if (k?.konto == null) continue;
    gesehen.add(r.pk);
    const name = [r.name, r.vorname].filter(Boolean).join(', ');
    for (const e of k.semester) {
      if (e.fest) ausFest({...e.fest, regel: e.regelLvs, soll: e.soll, ist: e.ist, saldo: e.saldo, verfallen: e.verfallen, anfang: e.anfang}, name);
      else aus(r.pnr, name, e.sem, {...e, regel: e.regelLvs, erm: lvvo(r, semStart(e.sem)).ermSum}, 'vorläufig', null);
    }
  }
  for (const z of PS.konten || []) if (z.ok && !gesehen.has(z.pk)) ausFest(z, z.name);
  zeilen.sort((a, b) => a.name.localeCompare(b.name, 'de') || String(a.z[0]).localeCompare(String(b.z[0])) || a.sem - b.sem);
  return [KONTO_FIELDS.map(f => f[1]), ...zeilen.map(x => x.z)];
}
/** Fortgeschriebenes Blatt als Excel-Datei */
export function kontoblattDatei() {
  const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(kontoblattZeilen());
  ws['!cols'] = KONTO_FIELDS.map(f => ({wch: f[0] === 'name' ? 26 : Math.max(11, f[1].length + 2)}));
  XLSX.utils.book_append_sheet(wb, ws, 'Zeitkonto');
  return new Uint8Array(XLSX.write(wb, {type: 'array', bookType: 'xlsx', compression: true}));
}
