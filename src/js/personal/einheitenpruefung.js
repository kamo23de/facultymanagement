// Datenprüfung: Cluster, Laborbereiche und Labore (Blätter der Personaldatei) und ihre Zuordnung zu den Personen
import {pnrKey} from '../kern/vertrag.js';
import {EINHEITEN_BLATT, EINHEITEN_SPALTEN, einheitKey, findeEinheit} from '../kern/labor.js';
import {zeigt} from '../kern/ebenen.js';
import {ebenenWort, leitungsWort, typNamen, typVon, typWort} from '../kern/typ.js';
import {fmtD, lev} from './util.js';
import {PS} from './state.js';
import {nameMatches} from './parse.js';

const ART = {bereiche: 'Laborbereich', labore: 'Labor', cluster: 'Cluster'}, FELD_KZ = {bereiche: 'laborKz', labore: 'elabKz', cluster: 'clusterKz'};
const nm = r => [r.vorname, r.name].filter(Boolean).join(' ') || 'Person';
const gruppiere = (l, key) => { const m = new Map(); for (const x of l) { const k = key(x); if (k) (m.get(k) || m.set(k, []).get(k)).push(x); } return m; };
const haeufigste = l => { const m = gruppiere(l, x => x); return [...m].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'de')).map(([w, x]) => [w, x.length]); };
/** Eintrag mit Kürzel und Name für die Meldungen */
const mitKz = e => e.kz && e.name ? `${e.kz} (${e.name})` : e.label;

/** Einträge eines der Blätter prüfen. Lücken sind Fehler, der Eintrag zählt trotzdem. */
function pruefeBlatt(art, blatt, bereiche, recs, add) {
  const T = PS.today, was = ART[art], ref = e => ({row: e.zeile, pnr: e.leitung || '', pk: e.pk, name: e.label, vorname: '', sheet: blatt.blatt});
  const kopf = {row: blatt.kopfzeile + 1, pnr: '', name: '', vorname: '', sheet: blatt.blatt}, leitungKopf = art === 'labore' ? 'Leitung' : 'Sprecher*in';
  for (const [feld, titel] of EINHEITEN_SPALTEN[art]) {
    if (feld in blatt.map || feld === 'typ' || feld === 'bereich' && !zeigt('labor')) continue;
    add(feld === 'stellv' ? 'I' : 'E', 'Spalte fehlt', kopf, titel, `Spalte „${titel}“ wurde im Blatt „${blatt.blatt}“ nicht gefunden.`);
  }
  if (!blatt.liste.length) add('E', `${was}: Blatt ist leer`, kopf, 'Blatt', `Das Blatt „${blatt.blatt}“ enthält keine Einträge.`);
  for (const e of blatt.liste) {
    for (const [feld, titel] of EINHEITEN_SPALTEN[art]) {
      if (e[feld] || !(feld in blatt.map) || feld === 'stellv' || feld === 'typ' || feld === 'bereich' && !zeigt('labor')) continue;
      add('E', `${was}: Angabe fehlt`, ref(e), titel, `${titel} fehlt bei „${e.label}“. Der Eintrag wird trotzdem berücksichtigt.` + (feld === 'kz' ? ' Personen lassen sich ihm nur mit dem vollen Namen zuordnen.' : ''));
    }
    if (art !== 'cluster' && 'typ' in blatt.map && !typVon(art, e.typ)) {
      if (e.typ) add('E', `${was}: Typ unbekannt`, ref(e), 'Typ', `Typ „${e.typ}“ von „${e.label}“ ist unbekannt. Möglich sind ${typNamen(art).join(', ')}. Bis dahin gilt „${typNamen(art)[0]}“.`);
      else add('I', `${was}: Typ fehlt`, ref(e), 'Typ', `Typ fehlt bei „${e.label}“. Es gilt „${typNamen(art)[0]}“.`);
    }
    if (e.leitung) {
      const leitung = leitungsWort(art, e.label);
      const l = recs.filter(r => r.pk === e.pk);
      if (!l.length) {
        const v = [...new Map(recs.filter(r => nameMatches(e.leitung, r)).map(r => [r.pk, r])).values()];
        add('E', `${was}: ${leitungKopf} nicht gefunden`, ref(e), 'Personalnummer', `Personalnummer „${e.leitung}“ (${leitung} von „${e.label}“) kommt im Personalblatt nicht vor.` + (v.length ? ` Der Name passt zu ${v.slice(0, 3).map(r => `${nm(r)} (Pers.-Nr. ${r.pnr})`).join(', ')}.` : ''));
      } else {
        const da = l.filter(r => r.ende == null || r.ende >= T), feld = FELD_KZ[art];
        if (!da.length) add('W', `${was}: ${leitungKopf} nicht mehr beschäftigt`, ref(e), 'Personalnummer', `${nm(l[0])} ist als ${leitung} von „${e.label}“ eingetragen, die Beschäftigung endete am ${fmtD(Math.max(...l.map(r => r.ende)))}.`);
        else if (da.some(r => r[feld]) && !da.some(r => findeEinheit(blatt, r[feld]) === e)) add('W', `${was}: ${leitungKopf} aus anderer Einheit`, ref(e), 'Personalnummer', `${nm(da[0])} ist ${leitung} von „${e.label}“, im Personalblatt aber „${da.find(r => r[feld])[feld.slice(0, -2)]}“ zugeordnet.`);
      }
    }
    if (e.stellv) {
      const t = [...new Map(recs.filter(r => r.pk && (r.pk === pnrKey(e.stellv) || nameMatches(e.stellv, r))).map(r => [r.pk, r])).values()];
      if (t.length !== 1) add('W', `${was}: Stellvertretung unklar`, ref(e), 'Stellvertretung', t.length ? `„${e.stellv}“ passt zu mehreren Personen: ${t.slice(0, 4).map(r => `${nm(r)} (Pers.-Nr. ${r.pnr})`).join(', ')}${t.length > 4 ? ' …' : ''}.` : `„${e.stellv}“ kommt im Personalblatt nicht vor.`);
    }
    if (art === 'labore' && zeigt('labor') && e.bereich && bereiche && !findeEinheit(bereiche, e.bereich)) add('E', 'Labor: Laborbereich unbekannt', ref(e), 'Laborbereich', `Laborbereich „${e.bereich}“ von „${e.label}“ steht nicht im Blatt „${bereiche.blatt}“.${aehnlich(bereiche, e.bereich)}`);
    const feld = FELD_KZ[art];
    if (feld.slice(0, -2) in PS.colMap && !recs.some(r => findeEinheit(blatt, r[feld]) === e)) add('I', `${was} ohne Personen`, ref(e), was, `„${e.label}“ ist keiner Person zugeordnet.`);
  }
  for (const [feld, titel] of [['kz', 'Abkürzung'], ['name', 'Name']]) for (const l of gruppiere(blatt.liste, e => einheitKey(e[feld])).values())
    if (l.length > 1) l.forEach(e => add('E', `${was}: ${titel} doppelt`, ref(e), titel, `${titel} „${e[feld]}“ steht mehrfach im Blatt (Zeilen ${l.map(x => x.zeile).join(', ')}).`));
}
/** Hinweis auf ein ähnliches Kürzel oder einen ähnlichen Namen */
function aehnlich(blatt, wert) {
  const l = blatt.liste.flatMap(e => [e.kz, e.name].filter(Boolean).map(w => ({e, d: lev(w, wert), max: Math.max(1, Math.floor(w.length / 4))}))).filter(x => x.d <= x.max).sort((a, b) => a.d - b.d);
  return l.length ? ` Gemeint ist vielleicht ${mitKz(l[0].e)}.` : '';
}

/** Jede Person braucht einen Laborbereich und ein Labor; beide müssen in den Blättern stehen und zusammenpassen */
function pruefePersonen({bereiche, labore}, recs, add) {
  const T = PS.today, mitLab = zeigt('labor'), mitElab = zeigt('elab');
  for (const r of recs) {
    const laeuft = r.ende == null || r.ende >= T, lab = findeEinheit(labore, r.elabKz), ber = findeEinheit(bereiche, r.laborKz);
    const heimat = lab?.bereich ? findeEinheit(bereiche, lab.bereich) : null;
    if (mitLab && laeuft && !r.laborKz && 'labor' in PS.colMap) add('E', 'Laborbereich fehlt', r, 'Laborbereich', `Die Person ist ${ebenenWort('labor').keinem} zugeordnet.` + (heimat && mitElab ? ` Zu „${lab.label}“ gehört ${mitKz(heimat)}.` : ''));
    if (mitElab && laeuft && !r.elabKz && 'elab' in PS.colMap) add('E', 'Labor fehlt', r, 'Labor', `Die Person ist ${ebenenWort('elab').keinem} zugeordnet.`);
    if (mitLab && r.laborKz && bereiche && !ber) add('E', 'Laborbereich unbekannt', r, 'Laborbereich', `„${r.laborKz}“ steht nicht im Blatt „${bereiche.blatt}“.${aehnlich(bereiche, r.laborKz)}`);
    if (mitElab && r.elabKz && labore && !lab) add('E', 'Labor unbekannt', r, 'Labor', `„${r.elabKz}“ steht nicht im Blatt „${labore.blatt}“.${aehnlich(labore, r.elabKz)}`);
    if (mitLab && mitElab && heimat && ber && heimat !== ber) add('E', 'Labor passt nicht zum Laborbereich', r, 'Labor', `„${lab.label}“ (${typWort('elab', lab.label).name}) gehört zu ${mitKz(heimat)}, eingetragen ist ${mitKz(ber)}.`);
  }
}

/** Blatt „Cluster“ und die Angaben im Personalblatt und im Blatt der Studierenden */
function pruefeClusterblatt({cluster}, recs, add) {
  pruefeBlatt('cluster', cluster, null, recs, add);
  const fremd = r => r.clusterKz && !findeEinheit(cluster, r.clusterKz), text = r => `„${r.clusterKz}“ steht nicht im Blatt „${cluster.blatt}“.${aehnlich(cluster, r.clusterKz)}`;
  recs.filter(fremd).forEach(r => add('E', 'Cluster unbekannt', r, 'Cluster', text(r)));
  PS.students.filter(fremd).forEach(s => add('E', 'Cluster unbekannt', {row: s.row, pnr: '', name: s.sg, vorname: '', sg: s.sg}, 'Cluster', text(s)));
}

/** Ein Labor gehört zu genau einem Cluster. Die Blätter nennen ihn nicht, deshalb gilt der häufigste Cluster seiner Personen als richtig;
 *  bei Gleichstand wird jede Person gemeldet. Ein Cluster darf dagegen Labore aus mehreren Laborbereichen haben. */
function pruefeCluster({labore}, recs, add) {
  const da = recs.filter(r => r.elabKz && r.cluster && (r.ende == null || r.ende >= PS.today));
  for (const l of gruppiere(da, r => { const e = findeEinheit(labore, r.elabKz); return e ? 'z' + e.zeile : einheitKey(r.elabKz); }).values()) {
    const cl = haeufigste(l.map(r => r.cluster));
    if (cl.length < 2) continue;
    const ziel = cl[0][1] > cl[1][1] ? cl[0][0] : null, zahlen = cl.map(([c, n]) => `${c} (${n})`).join(', ');
    for (const r of l) if (r.cluster !== ziel) add('E', 'Labor in mehreren Clustern', r, 'Cluster', `Ein ${typWort('elab', r.elab).name} gehört zu genau einem Cluster, die Personen von „${r.elab}“ verteilen sich aber auf ${cl.length}: ${zahlen}. Eingetragen ist hier „${r.cluster}“.`);
  }
}

/** Laborbereich gegen die frühere Spalte „Laborbereich_alt“: Der alte Name muss zum neuen Kürzel passen. Steht er nicht mehr im Blatt
 *  „Laborbereiche“ (umbenannt), gilt das häufigste Kürzel seiner Personen als richtig. Dazu je altem Namen ein Hinweis mit den Anzahlen. */
function pruefeUebertragung({bereiche}, recs, add) {
  for (const l of gruppiere(recs.filter(r => r.laborAlt), r => einheitKey(r.laborAlt)).values()) {
    const alt = l[0].laborAlt, neu = haeufigste(l.map(r => r.laborKz)), direkt = findeEinheit(bereiche, alt);
    const ziel = direkt || findeEinheit(bereiche, neu[0]?.[0]);
    add('I', 'Übertragung Laborbereich: Übersicht', null, 'Laborbereich_alt', `„${alt}“ → ${neu.map(([k, n]) => `${k} (${n})`).join(', ') || 'keine Angabe'}` + (direkt ? '' : '. Der alte Name steht nicht im Blatt der Laborbereiche; bitte die Zuordnung prüfen') + '.');
    if (!ziel) continue;
    for (const r of l) {
      const ist = findeEinheit(bereiche, r.laborKz);
      if (ist && ist !== ziel) add('E', 'Laborbereich weicht von Laborbereich_alt ab', r, 'Laborbereich', `Bisher „${r.laborAlt}“, jetzt ${mitKz(ist)}. Erwartet ist ${mitKz(ziel)}.`);
      else if (!r.laborKz && r.ende != null && r.ende < PS.today) add('W', 'Laborbereich nicht übertragen', r, 'Laborbereich', `Bisher „${r.laborAlt}“, jetzt ohne Angabe. Der Vertrag ist ausgelaufen.`);
    }
  }
}

/** Alle Prüfungen zu Clustern, Laborbereichen und Laboren. Dateien ohne die neuen Blätter und ohne Spalte „Labor“ bleiben unberührt. */
export function pruefeEinheiten(recs, add) {
  const E = PS.raw.einheiten || {}, {bereiche, labore} = E;
  if (E.cluster) pruefeClusterblatt(E, recs, add);
  if (!bereiche && !labore && !('elab' in PS.colMap)) return;
  const mitLab = zeigt('labor'), mitElab = zeigt('elab');   // abgewählte Ebenen werden nicht geprüft
  for (const art of ['bereiche', 'labore'].filter(a => a === 'bereiche' ? mitLab : mitElab)) {
    if (E[art]) pruefeBlatt(art, E[art], bereiche, recs, add);
    else add('E', 'Blatt fehlt', null, 'Blatt', `Blatt „${EINHEITEN_BLATT[art]}“ wurde nicht gefunden. Die Kürzel lassen sich nicht in Namen auflösen.`);
  }
  if (mitElab && labore && !('elab' in PS.colMap)) add('E', 'Spalte fehlt', null, 'Labor', 'Spalte „Labore“ wurde im Personalblatt nicht gefunden. Die Personen lassen sich keinem Labor zuordnen.');
  pruefePersonen(E, recs, add);
  if (mitLab && bereiche && 'labor' in PS.colMap) {
    if ('laborAlt' in PS.colMap) pruefeUebertragung(E, recs, add);
    else add('I', 'Übertragung Laborbereich: nicht geprüft', null, 'Laborbereich_alt', 'Ohne Spalte „Laborbereich_alt“ lässt sich nicht prüfen, ob die Laborbereiche richtig übertragen wurden.');
  }
  if (mitElab && 'elab' in PS.colMap && 'cluster' in PS.colMap) pruefeCluster(E, recs, add);
  if (mitElab && zeigt('oe') && 'elab' in PS.colMap) for (const [oe, l] of gruppiere(recs.filter(r => r.elabKz && (r.ende == null || r.ende >= PS.today)), r => r.oe)) {
    const labs = haeufigste(l.map(r => r.elab));
    if (labs.length > 1) add('I', 'SAP-OE in mehreren Laboren', null, 'Labor', `Personen der SAP-OE „${oe}“ gehören zu ${labs.length} Laboren: ${labs.map(([n, z]) => `${n} (${z})`).join(', ')}.`);
  }
}
