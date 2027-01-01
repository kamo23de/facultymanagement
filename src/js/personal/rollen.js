// Rollen mit ihrer üblichen Freistellung (optionales Blatt „Rollen“ der Personaldatei): Umfang, Grund und Quote nach § 9 für das Blatt „Ermäßigungen“
import {parseDate, parseNum, r2} from '../kern/util.js';
import {normH} from '../kern/vertrag.js';
import {fmtD} from './util.js';
import {PS} from './state.js';
import {grundKey} from './lvvo.js';
import {str} from './parse.js';

/** Blatt „Rollen“: eine Zeile je Rolle und Gültigkeitszeitraum. Ändert sich der Umfang, kommt eine neue Zeile dazu. */
export const ROLLEN_FIELDS = [
  ['rolle', 'Rolle', ['rolle', 'rollenkürzel']],
  ['bez', 'Bezeichnung', ['bezeichnung', 'rollenname', 'name']],
  ['grund', 'Grund', ['grund']],
  ['lvs', 'LVS', ['lvs', 'sws', 'umfang', 'freistellung']],
  ['ref', 'Rechtsgrundlage', ['rechtsgrundlage']],
  ['p9', 'zählt zur Quote § 9', ['zähltzurquote', 'quote']],
  ['ab', 'gültig ab', ['gültigab', 'gueltigab', 'von', 'ab']],
  ['bis', 'gültig bis', ['gültigbis', 'gueltigbis', 'bis']],
  ['text', 'Bemerkung', ['bemerkung', 'beschreibung']],
];
/** Vergleichsschlüssel einer Rolle: Groß-/Kleinschreibung und Satzzeichen egal */
const rollenKey = v => normH(v);

export function leseRollen(blatt) {
  const aus = [];
  if (!blatt) return aus;
  for (let i = blatt.headerRow + 1; i < blatt.rows.length; i++) {
    const row = blatt.rows[i]; if (!row || row.every(c => str(c) === '')) continue;
    const cell = k => blatt.map[k] != null ? row[blatt.map[k]] : null;
    const lvs = parseNum(cell('lvs')), ab = parseDate(cell('ab')), bis = parseDate(cell('bis')), kz = str(cell('rolle')), bez = str(cell('bez')), p9Raw = str(cell('p9'));
    const grundRaw = str(cell('grund')) || bez || kz;
    aus.push({row: i + 1, kz, bez: bez || kz, key: rollenKey(kz), bezKey: rollenKey(bez), grundRaw, grund: grundKey(grundRaw), lvs: lvs.v == null ? null : r2(lvs.v), lvsErr: lvs.err, ref: str(cell('ref')),
      p9Raw, p9: /^(ja|j|x|1|true|wahr)$/i.test(p9Raw) ? true : /^(nein|n|0|false|falsch)$/i.test(p9Raw) ? false : null, ab: ab.v, abErr: ab.err, bis: bis.v, bisErr: bis.err});
  }
  return aus;
}
/** Alle Zeilen einer Rolle nach Gültigkeit; gesucht wird das Kürzel, sonst die Bezeichnung */
export function rollenZeilen(raw, rollen = PS.rollen || []) {
  const k = rollenKey(raw); if (!k) return [];
  const treffer = rollen.filter(z => z.key === k);
  return (treffer.length ? treffer : rollen.filter(z => z.bezKey === k)).sort((a, b) => (a.ab ?? -Infinity) - (b.ab ?? -Infinity) || a.row - b.row);
}
/** Am Tag D gültige Zeile einer Rolle (bei Überschneidung die jüngste); ohne Tag die erste Zeile; null = keine */
export const rolleAm = (zeilen, D) => {
  const ok = zeilen.filter(z => !z.abErr && !z.bisErr);
  return (D == null ? ok[0] : ok.filter(z => (z.ab == null || z.ab <= D) && (z.bis == null || z.bis >= D)).pop()) || null;
};

/** Eintrag des Blatts „Ermäßigungen“ aus seiner Rolle ergänzen. Es gilt die Rolle am Tag „von“, auch wenn sie sich später ändert.
 *  Ein eigener Wert der Zeile (abweichende LVS, sonst LVS oder Prozent, Grund) geht vor; 0 in „LVS“ zählt dabei als leer, weil eine Formel ohne Treffer 0 liefert. */
export function ergaenzeRolle(e) {
  if (!e.rolleRaw) return e;
  const zeilen = rollenZeilen(e.rolleRaw), z = rolleAm(zeilen, e.von), grundZeile = z || zeilen[0];
  e.rollenZeilen = zeilen; e.rolle = z; e.rolleName = grundZeile?.bez || e.rolleRaw;
  if (e.lvs === 0 && !e.abweichend) e.lvs = null;
  if (e.lvs == null && e.pct == null && !e.lvsErr && !e.pctErr && z && !z.lvsErr && z.lvs != null) { e.lvs = z.lvs; e.ausRolle = true; }
  if (!e.grundRaw) { e.grundRaw = grundZeile?.grundRaw || e.rolleRaw; e.grund = grundZeile ? grundZeile.grund : grundKey(e.rolleRaw); }
  // Rechtsgrundlage und Quote der Rolle gelten, solange die Zeile keinen anderen Grund nennt
  if (grundZeile && e.grund === grundZeile.grund) { e.p9 = grundZeile.p9; e.ref = grundZeile.ref; }
  return e;
}
/** Zählt ein Eintrag zur Ermäßigungsquote nach § 9? Die Angabe im Blatt „Rollen“ geht vor, sonst entscheidet der Grund. */
export const zaehltP9 = (e, F) => e.p9 ?? !!F.gruende.find(g => g.key === e.grund)?.p9;
/** Kurzer Name eines Eintrags für Listen: Rolle, sonst Grund */
export const ermName = (e, F, unbekannt = 'unbekannt') => e.rolleName || F.gruende.find(g => g.key === e.grund)?.kurz || e.grundRaw || unbekannt;

/** Prüfregeln für das Blatt „Rollen“; add wie in checks.js */
export function pruefeRollen(add, F, nf) {
  const gruppen = new Map();
  for (const z of PS.rollen || []) {
    const ref = {row: z.row, pnr: '', name: z.bez, vorname: '', sheet: 'Rollen'}, G = F.gruende.find(g => g.key === z.grund);
    if (!z.key) { add('E', 'Rolle: Pflichtfeld leer', ref, 'Rolle', 'Kürzel der Rolle fehlt.'); continue; }
    if (z.lvsErr) add('E', 'Rolle: Wert nicht lesbar', ref, 'LVS', 'LVS ist keine Zahl – die Rolle hat keinen Umfang.');
    if (z.lvs != null && z.lvs <= 0) add('E', 'Wert außerhalb des Bereichs', ref, 'LVS', `Freistellung ${nf(z.lvs)} LVS muss größer als 0 sein.`);
    for (const [k, f] of [['abErr', 'gültig ab'], ['bisErr', 'gültig bis']]) if (z[k]) add('E', 'Rolle: Wert nicht lesbar', ref, f, `„${f}“ ist kein gültiges Datum – die Zeile wird nicht verwendet.`);
    if (z.ab != null && z.bis != null && z.ab > z.bis) add('E', 'Rolle: gültig ab nach gültig bis', ref, 'gültig ab/bis', `Beginn ${fmtD(z.ab)} liegt nach dem Ende ${fmtD(z.bis)} – die Zeile gilt nie.`);
    if (!G) add('W', 'Rolle: Grund nicht erkannt', ref, 'Grund', `„${z.grundRaw}“ keinem bekannten Grund zugeordnet – Höchstgrenzen werden nicht geprüft.`);
    if (z.p9Raw && z.p9 == null) add('W', 'Rolle: Wert nicht lesbar', ref, 'zählt zur Quote § 9', `„${z.p9Raw}“ ist weder „ja“ noch „nein“ – es entscheidet der Grund.`);
    if (G && z.p9 != null && z.p9 !== !!G.p9) add('I', 'Rolle: Quote § 9 abweichend', ref, 'zählt zur Quote § 9', `Laut Tabelle „${z.p9Raw}“, nach dem Regelwerk der App für „${G.label}“ (${G.ref}) „${G.p9 ? 'ja' : 'nein'}“. Es gilt die Tabelle.`);
    if (!gruppen.has(z.key)) gruppen.set(z.key, []);
    gruppen.get(z.key).push(z);
  }
  for (const k of gruppen.keys()) {
    const l = rollenZeilen(k).filter(z => !z.abErr && !z.bisErr);
    l.forEach((z, i) => { const v = l[i - 1]; if (v && (v.bis == null || z.ab == null || z.ab <= v.bis)) add('W', 'Rolle: Zeiträume überschneiden sich', {row: z.row, pnr: '', name: z.bez, vorname: '', sheet: 'Rollen'}, 'gültig ab/bis', `Zeile ${v.row} gilt ${v.bis == null ? 'ohne Ende' : `bis ${fmtD(v.bis)}`}. Im gemeinsamen Zeitraum zählt die spätere Zeile.`); });
  }
}
/** Prüfregeln für die Rolle eines Eintrags im Blatt „Ermäßigungen“ */
export function pruefeRolleInErm(add, ref, e, nf) {
  if (!e.rolleRaw) return;
  if (!e.rollenZeilen.length) { add('W', 'Ermäßigung: Rolle nicht gefunden', ref, 'Rolle', `„${e.rolleRaw}“ steht nicht im Blatt „Rollen“ – es zählen nur die Angaben dieser Zeile.`); return; }
  const z = e.rolle, eigen = e.lvs != null && !e.ausRolle || e.pct != null;
  if (!z) { if (!e.vonErr) add(eigen ? 'W' : 'E', 'Ermäßigung: Rolle gilt nicht am Beginn', ref, 'Rolle', `Für „${e.rolleName}“ gibt es im Blatt „Rollen“ keine gültige Zeile${e.von == null ? '' : ` am ${fmtD(e.von)}`}.${eigen ? '' : ' Der Umfang fehlt.'}`); return; }
  if (!e.abweichend && !e.ausRolle && e.lvs != null && z.lvs != null && Math.abs(e.lvs - z.lvs) > 0.005) add('W', 'Ermäßigung: LVS weicht von der Rolle ab', ref, 'LVS', `${nf(e.lvs)} LVS eingetragen, „${e.rolleName}“ hat ${nf(z.lvs)} LVS. Es zählt der eingetragene Wert; ist er gewollt, gehört er in „abweichende LVS“.`);
  if (e.grund !== z.grund) add('W', 'Ermäßigung: Grund passt nicht zur Rolle', ref, 'Grund', `„${e.grundRaw}“ eingetragen, „${e.rolleName}“ hat den Grund „${z.grundRaw}“. Es zählt der eingetragene Grund.`);
  if (e.von == null && e.rollenZeilen.length > 1 && e.ausRolle) add('W', 'Ermäßigung: Beginn fehlt', ref, 'von', `Der Umfang von „${e.rolleName}“ hat sich geändert. Ohne „von“ zählt der erste Wert (${nf(z.lvs)} LVS).`);
  const neu = e.ausRolle && e.von != null && e.rollenZeilen.find(x => x.ab > e.von && (e.bis == null || x.ab <= e.bis) && x.lvs != null && x.lvs !== z.lvs);
  if (neu) add('I', 'Ermäßigung: Umfang der Rolle ändert sich', ref, 'Rolle', `„${e.rolleName}“ hat ab ${fmtD(neu.ab)} ${nf(neu.lvs)} LVS. Hier bleiben ${nf(e.lvs)} LVS vom Beginn der Freistellung; soll der neue Umfang gelten, bitte ab dann eine neue Zeile anlegen.`);
}
