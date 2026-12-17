// Blattabgleich: Stehen Angaben, die auf mehreren Blättern vorkommen, überall gleich da?
// Verglichen wird je Raum und Blattpaar. Das Ergebnis ist eine Übersicht je Paar und eine Liste der Abweichungen.
import {nf2, text, zahl} from '../kern/util.js';
import {ORG} from '../kern/org.js';
import {parseRaum} from './raum.js';
import {istIuI} from './bilanz.js';

const ARTEN = ['vl', 'pe', 'fp', 'fl', 'fb'];
/** Angaben in fester Reihenfolge; id verbindet Übersicht und Befunde der Datenprüfung */
export const ANGABEN = [['raum', 'Raum vorhanden'], ['org', 'Org.-Zuordnung'], ['bez', 'Raumbezeichnung'], ['typ', 'Raumtyp und DIN-Gruppe'], ['flaeche', 'Fläche'], ['din', 'DIN-277-Gruppe'],
  ...ORG.map(e => [e.id, e.name]), ['belegt', 'Belegte Arbeitsplätze'], ['person', 'Personen']].map(([id, name]) => ({id, name}));

// Welche DIN-Gruppen passen zum Raumtyp des Vorlesungsraumblatts? Die erste passende Regel gilt; andere Typen (Sonderräume) sind nicht vergleichbar.
const ERWARTET = [[/kombiraum/i, ['NUF 2', 'NUF 5']], [/hörsaal|seminar|pc-?\s?pool|lernlandschaft|sprachlabor/i, ['NUF 5']], [/besprechung/i, ['NUF 2']], [/labor|werkstatt/i, ['NUF 3', 'NUF 5']]];
const erwartet = typ => ERWARTET.find(([re]) => re.test(typ))?.[1];
const m2 = x => nf2.format(x) + ' m²';
const cent = x => Math.round(x * 100) / 100;

/** Ergebnis: {paare: [{id, a, b, verglichen, gleich, abweichend, offen}], befunde: [{id, sev, art, zeile, raum, msg}]}
 *  offen = Raum steht auf beiden Blättern, aber eine der Angaben ist leer oder nicht vergleichbar. */
export function gleicheAb(raw, raeume) {
  const B = raw.blaetter, paare = [], befunde = [], da = ARTEN.filter(a => B[a]), label = new Map(raeume.map(r => [r.key, r.label]));
  const blatt = a => B[a].blatt;
  // Je Blatt und Raum die Zeilen; gewertet wird wie im Raummodell die erste, in IuI_Flaechen die der Fakultät
  const zeilenJe = Object.fromEntries(da.map(a => {
    const m = new Map();
    for (const z of B[a].zeilen) { const k = parseRaum(z.raum)?.key; if (k) (m.get(k) || m.set(k, []).get(k)).push(z); }
    return [a, m];
  }));
  const eigene = l => { const e = l.filter(z => istIuI(z.orgzu)); return e.length ? e : l; };
  const erste = (a, k) => { const l = zeilenJe[a].get(k); return l && (a === 'fb' ? eigene(l)[0] : l[0]); };
  const hat = (a, feld) => !!B[a] && feld in B[a].map;
  /** Ein Blattpaar vergleichen. wa/wb: Wert je Raum ('' oder null = leer); gleich(x, y) → true, false oder null (nicht vergleichbar) */
  function paar(id, a, b, wa, wb, gleich, melde) {
    const p = {id, a: blatt(a), b: blatt(b), verglichen: 0, gleich: 0, abweichend: 0, offen: 0};
    for (const k of zeilenJe[a].keys()) {
      if (!zeilenJe[b].has(k)) continue;
      const x = wa(k), y = wb(k), leerX = x == null || x === '', leerY = y == null || y === '';
      if (leerX && leerY) continue;   // auf beiden Blättern leer: nichts zu vergleichen
      const g = leerX || leerY ? null : gleich(x, y);
      if (g == null) { p.offen++; continue; }
      p.verglichen++;
      if (g) p.gleich++; else { p.abweichend++; melde?.(k, x, y); }
    }
    paare.push(p);
  }
  const befund = (id, sev, art, k, msg) => befunde.push({id, sev, art, zeile: erste(art, k).zeile, raum: label.get(k) || erste(art, k).raum, msg});

  // Raum vorhanden: Räume der Fakultät müssen auch im Flächenblatt und Räume mit Personen auch bei den Arbeitsplätzen stehen (Befunde: checks.js)
  for (const [a, b] of [['vl', 'fb'], ['pe', 'fb'], ['fp', 'fb'], ['fl', 'fb'], ['pe', 'fp']]) if (B[a] && B[b]) {
    const ks = [...zeilenJe[a].keys()], n = ks.filter(k => zeilenJe[b].has(k)).length;
    paare.push({id: 'raum', a: blatt(a), b: blatt(b), verglichen: ks.length, gleich: n, abweichend: ks.length - n, offen: 0});
  }
  // Org.-Zuordnung: gehört der Raum auf beiden Blättern (auch) zur Fakultät? (Befunde: checks.js)
  const orgFeld = {pe: 'oe', fp: 'org', fl: 'orgzu'};
  for (const [a, f] of Object.entries(orgFeld)) if (B.fb && hat(a, f))
    paar('org', a, 'fb', k => text(erste(a, k)[f]), k => zeilenJe.fb.get(k).map(z => text(z.orgzu)).join(' + '), (x, y) => istIuI(x) === istIuI(y));

  // Texte, die wörtlich übereinstimmen sollen: je Raum ein Befund mit allen Blättern
  function texte(id, name, arten, wert) {
    const l = arten.filter(a => B[a]), abw = new Set();
    l.forEach((a, i) => l.slice(i + 1).forEach(b => paar(id, a, b, k => wert(a, k), k => wert(b, k), (x, y) => x === y, k => abw.add(k))));
    for (const k of abw) {
      const werte = l.filter(a => zeilenJe[a].has(k) && wert(a, k)).map(a => `„${wert(a, k)}“ (${blatt(a)}, Zeile ${erste(a, k).zeile})`);
      befund(id, 'W', l.find(a => zeilenJe[a].has(k)), k, `${name} weicht ab: ${werte.join(' – ')}`);
    }
  }
  texte('bez', 'Raumbezeichnung', ['pe', 'fp', 'fl', 'fb'].filter(a => hat(a, 'bez')), (a, k) => text(erste(a, k).bez));
  texte('din', 'DIN-277-Gruppe', ['fl', 'fb'].filter(a => hat(a, 'din')), (a, k) => text(erste(a, k).din));
  for (const e of ORG) texte(e.id, e.name, ['fl', 'fb'].filter(a => hat(a, e.id)), (a, k) => text(erste(a, k)[e.id]));

  // Raumtyp der Vorlesungsräume gegen die DIN-Gruppe
  const fl = B.fb ? 'fb' : 'fl';
  if (B.vl && hat(fl, 'din')) paar('typ', 'vl', fl, k => text(erste('vl', k).typ), k => text(erste(fl, k).din).toUpperCase(), (x, y) => erwartet(x)?.includes(y) ?? null, (k, x, y) =>
    befund('typ', 'W', 'vl', k, `Raumtyp „${x}“ passt nicht zu „${text(erste(fl, k).bez)}“ (${y}) im Blatt „${blatt(fl)}“, Zeile ${erste(fl, k).zeile}.` + (/^(VF|TF|SF)$/.test(y) ? ' Vermutlich stimmt die Raumnummer nicht überein.' : '')));

  // Flächen auf den Zentimeter (0,01 m²); bis 1 m² Unterschied nur ein Hinweis. 0 gilt als nicht angegeben.
  const pos = v => { const n = zahl(v); return n > 0 ? cent(n) : null; };
  const summe = l => pos(l.reduce((t, z) => t + (pos(z.flaeche) || 0), 0));
  const flaechen = (a, b, wa, wb, was) => paar('flaeche', a, b, wa, wb, (x, y) => Math.abs(x - y) < 0.015, (k, x, y) => {
    const r = raeume.find(q => q.key === k), nimmt = r && r.flaecheFl == null ? a : b;
    befund('flaeche', Math.abs(x - y) > 1 ? 'W' : 'I', a, k, `Fläche weicht ab: ${m2(x)} hier${nimmt === a ? ' (verwendet)' : ''}, ${m2(y)}${was} im Blatt „${blatt(b)}“, Zeile ${erste(b, k).zeile}${nimmt === b ? ' (verwendet)' : ''}. Unterschied ${m2(Math.abs(cent(x - y)))}.`);
  });
  const ganz = k => pos(erste('fb', k).summe) ?? summe(zeilenJe.fb.get(k));
  if (hat('vl', 'flaeche') && B.fb) flaechen('vl', 'fb', k => pos(erste('vl', k).flaeche), ganz, '');
  else if (hat('vl', 'flaeche') && B.fl) flaechen('vl', 'fl', k => pos(erste('vl', k).flaeche), k => pos(erste('fl', k).flaeche), '');
  if (B.fl && B.fb) flaechen('fl', 'fb', k => pos(erste('fl', k).flaeche), k => summe(eigene(zeilenJe.fb.get(k))), ' (Anteil der Fakultät)');

  // Belegung gegen die Zahl der Personen; ohne Eintrag im Personalblatt sind es 0 Personen (Befunde: checks.js)
  if (B.pe && hat('fp', 'belegt')) {
    const p = {id: 'belegt', a: blatt('fp'), b: blatt('pe'), verglichen: 0, gleich: 0, abweichend: 0, offen: 0};
    for (const k of zeilenJe.fp.keys()) {
      const n = zahl(erste('fp', k).belegt);
      if (n == null || isNaN(n)) { p.offen++; continue; }
      p.verglichen++;
      if (n === (raeume.find(r => r.key === k)?.personen.length ?? 0)) p.gleich++; else p.abweichend++;
    }
    paare.push(p);
  }
  const rang = id => ANGABEN.findIndex(x => x.id === id);
  return {paare: paare.sort((a, b) => rang(a.id) - rang(b.id)), befunde};
}
