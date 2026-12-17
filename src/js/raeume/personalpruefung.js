// Personalliste im Abgleich mit der Raumtabelle und der Flächenliste
import {datumText} from '../kern/util.js';
import {leseVertraege, vertragSpalte} from '../kern/vertrag.js';
import {einheitKey, vollName} from '../kern/personal.js';
import {ohneRaum} from './forecast.js';

const T_LISTE = 'Personalliste';
const T_ABGL = 'Abgleich Personal';

/** Einheiten der Personalliste, soweit sie die Raumnutzung betreffen. Alles andere an der Liste prüft der Bereich Personal (personal/checks.js). */
function pruefeListe(raw, raeume, add) {
  const B = raw.blaetter.pl, l = leseVertraege(B).filter(r => !r.excluded && r.name), felder = ['oe', 'labor'].filter(f => f in B.map);
  const bereichFl = new Map(raeume.filter(r => r.org.laborbereich).map(r => [einheitKey(r.org.laborbereich), r.org.laborbereich]));
  const schreibweise = {labor: new Map(), oe: new Map()}, fremdeBereiche = new Set();
  for (const r of l) {
    const melde = (sev, msg) => add(sev, T_LISTE, 'pl', r.row, '', msg), leer = felder.filter(f => !r[f]);
    if (leer.length) melde('W', `${vollName({nachname: r.name, vorname: r.vorname})}: Angabe fehlt: ${leer.map(vertragSpalte).join(', ')}. Die Raumnutzung lässt sich dort nicht zuordnen.`);
    for (const [f, m] of Object.entries(schreibweise)) {
      const w = r[f], k = einheitKey(w), alt = m.get(k);
      if (!w) continue;
      if (alt == null) m.set(k, w); else if (alt !== w) melde('W', `${vertragSpalte(f)} „${w}“ ist anderswo „${alt}“ geschrieben und wird getrennt gezählt.`);
      if (f === 'labor' && alt == null && bereichFl.size) {
        const fl = bereichFl.get(k);
        if (!fl) fremdeBereiche.add(w); else if (fl !== w) melde('W', `Laborbereich „${w}“ heißt in der Flächenliste „${fl}“.`);
      }
    }
  }
  if (fremdeBereiche.size) add('I', T_LISTE, 'pl', null, '', `${fremdeBereiche.size} Laborbereiche der Personalliste kommen in der Flächenliste nicht vor: ${[...fremdeBereiche].join(', ')}`);
}

/** Personalliste und Raumtabelle gegeneinander prüfen; abgl = Ergebnis von verknuepfe */
export function pruefePersonal(raw, raeume, personal, abgl, heute, add) {
  pruefeListe(raw, raeume, add);
  const B = raw.blaetter;
  if (!B.pe) return;
  const pe = (sev, x, msg) => add(sev, T_ABGL, 'pe', x.p.zeilen[0], x.r.label, msg, 'person');
  for (const x of abgl.fehlt) pe('W', x, `${vollName(x.p)} steht nicht in der Personalliste. Organisationseinheit und Dauer der Raumnutzung sind unbekannt.`);
  for (const x of abgl.mehrdeutig) pe('W', x, `${vollName(x.p)} passt zu mehreren Einträgen der Personalliste (Zeilen ${x.namen.flatMap(n => n.vertraege.map(v => v.row)).join(', ')}) und wird keinem zugeordnet.`);
  for (const x of abgl.aehnlich) pe('W', x, `Name weicht ab: „${vollName(x.p)}“ hier, „${vollName(x.pl)}“ in der Personalliste, Zeile ${x.pl.vertraege[0].row}. Beide werden als dieselbe Person behandelt.`);
  for (const x of abgl.genau) if (vollName(x.p) !== vollName(x.pl)) pe('I', x, `Andere Schreibweise: „${vollName(x.p)}“ hier, „${vollName(x.pl)}“ in der Personalliste, Zeile ${x.pl.vertraege[0].row}.`);
  for (const r of raeume) {
    for (const p of r.personen) {
      const q = p.pl;
      if (!q) continue;
      if (q.bis != null && q.bis < heute) pe('W', {p, r}, `${vollName(p)} belegt den Raum, die Beschäftigung endete am ${datumText(q.bis)} (${q.grund}).`);
      else if (!q.aktiv && q.beginn > heute) pe('I', {p, r}, `${vollName(p)} ist dem Raum zugeordnet, die Beschäftigung beginnt erst am ${datumText(q.beginn)}.`);
      else if (q.ruhtBis != null) pe('I', {p, r}, `${vollName(p)}: Beschäftigung ruht bis ${datumText(q.ruhtBis)}. Der Arbeitsplatz zählt weiter als belegt.`);
    }
    const bereiche = [...new Set(r.personen.map(p => p.pl?.laborbereich).filter(Boolean))], soll = r.org.laborbereich;
    if (new Set(bereiche.map(einheitKey)).size > 1) add('I', T_ABGL, 'pe', r.personen[0].zeilen[0], r.label, `Personen aus mehreren Laborbereichen nutzen den Raum: ${bereiche.join(', ')}. Die Fläche wird aufgeteilt.`);
    if (soll && bereiche.length && !bereiche.some(b => einheitKey(b) === einheitKey(soll))) add('W', T_ABGL, 'pe', r.personen[0].zeilen[0], r.label, `Laut Flächenliste gehört der Raum zu „${soll}“, genutzt wird er von: ${bereiche.join(', ')}.`, 'laborbereich');
  }
  for (const p of ohneRaum(personal, heute)) add(p.aktiv ? 'W' : 'I', T_ABGL, 'pl', p.vertraege[0].row, '', p.aktiv ? `${vollName(p)} (${p.kreis || 'ohne Mitarbeiterkreis'}) hat keinen Raum.` : `${vollName(p)} beginnt am ${datumText(p.beginn)} und hat noch keinen Raum.`, 'person');
}

/** Zeilen für die Übersicht „Abgleich zwischen den Blättern“ */
export function personalPaare(raw, raeume, personal, abgl, heute) {
  const {pe, pl, fb, fl} = raw.blaetter, out = [];
  if (!pl) return out;
  const orgBlatt = [fb, fl].find(b => b && 'laborbereich' in b.map);
  if (pe) {
    const n = k => abgl[k].length, aktiv = personal.filter(p => p.aktiv), mit = aktiv.filter(p => p.raeume.length).length;
    out.push({id: 'person', a: pe.blatt, b: pl.blatt, verglichen: n('genau') + n('aehnlich') + n('fehlt'), gleich: n('genau'), abweichend: n('aehnlich') + n('fehlt'), offen: n('mehrdeutig')});
    out.push({id: 'person', a: pl.blatt, b: pe.blatt, verglichen: aktiv.length, gleich: mit, abweichend: aktiv.length - mit, offen: 0});
  }
  if (pe && orgBlatt) {
    const l = raeume.filter(r => r.org.laborbereich || r.personen.some(p => p.pl?.laborbereich)), beide = l.filter(r => r.org.laborbereich && r.personen.some(p => p.pl?.laborbereich));
    const gleich = beide.filter(r => r.personen.some(p => p.pl?.laborbereich && einheitKey(p.pl.laborbereich) === einheitKey(r.org.laborbereich))).length;
    out.push({id: 'laborbereich', a: pl.blatt, b: orgBlatt.blatt, verglichen: beide.length, gleich, abweichend: beide.length - gleich, offen: l.length - beide.length});
  }
  return out;
}
