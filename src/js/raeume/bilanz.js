// Flächenbilanz: wertet jede Zeile des Blatts IuI_Flaechen aus (Rechtsverhältnis, Nutzung, DIN 277), auch die anderer Einheiten
import {sumBy, text, zahl} from '../kern/util.js';
import {parseRaum} from './raum.js';

/** Gliederung nach DIN 277. ziffer = erste Stelle der DIN 277-1 ID */
export const DIN277 = [
  {id: 'NUF 1', ziffer: '1', name: 'Wohnen und Aufenthalt', text: 'Aufenthalts-, Pausen- und Gemeinschaftsräume, Teeküchen, Speiseräume'},
  {id: 'NUF 2', ziffer: '2', name: 'Büroarbeit', text: 'Büros, Besprechungsräume, Kopierräume'},
  {id: 'NUF 3', ziffer: '3', name: 'Produktion, Hand- und Maschinenarbeit, Experimente', text: 'Labore, Werkstätten, Versuchs- und Prüfstände'},
  {id: 'NUF 4', ziffer: '4', name: 'Lagern, Verteilen und Verkaufen', text: 'Lager, Archive, Annahme- und Ausgaberäume'},
  {id: 'NUF 5', ziffer: '5', name: 'Bildung, Unterricht und Kultur', text: 'Hörsäle, Seminar- und Übungsräume, PC-Pools, Bibliotheken'},
  {id: 'NUF 6', ziffer: '6', name: 'Heilen und Pflegen', text: 'Erste-Hilfe- und Behandlungsräume'},
  {id: 'NUF 7', ziffer: '7', name: 'Sonstige Nutzungen', text: 'Garderoben, Abstellräume, Garagen und Stellflächen'},
  {id: 'SF', ziffer: '7', name: 'Sanitärflächen', text: 'Toiletten, Dusch-, Wickel- und Putzräume. Keine eigene Gruppe der Norm: Nach DIN 277 gehören sie zu NUF 7, die Hochschule weist sie getrennt aus'},
  {id: 'TF', ziffer: '8', name: 'Technikfläche', text: 'Räume für Heizung, Lüftung, Strom und andere Anlagen, die das Gebäude versorgen'},
  {id: 'VF', ziffer: '9', name: 'Verkehrsfläche', text: 'Flure, Treppen, Aufzüge, Eingangshallen'}
];
export const dinGruppe = v => DIN277.find(d => d.id === text(v).toUpperCase());
export const istNuf = id => /^(NUF|SF)/.test(id);

/** Flächen der eigenen Fakultät an der Org.-Zuordnung erkennen */
export const istIuI = v => /\bIuI\b|Ingenieurwissenschaften und Informatik/i.test(text(v));
export const FORSCHUNG = 'Forschung (drittmittelfinanziert)';
export const RECHT = ['Eigentum', 'Anmietung'];
export const NUTZFORM = ['Eigennutzung', FORSCHUNG, 'Vermietung'];
const OFFEN = 'ohne Angabe';

/** Zeilen des Blatts mit einheitlichen Feldern. Geteilte Räume haben je Nutzer eine Zeile mit ihrem Anteil. */
export function bilanzZeilen(raw) {
  return (raw.blaetter.fb?.zeilen || []).map(z => {
    const p = parseRaum(z.raum), f = zahl(z.flaeche), din = text(z.din).toUpperCase();
    return {zeile: z.zeile, key: p?.key ?? null, raum: p?.label ?? text(z.raum), rang: p ? [p.geb, p.etage, p.key] : [text(z.geb), 0, text(z.raum)], geb: text(z.geb) || p?.geb || OFFEN, lieg: text(z.lieg) || OFFEN,
      bez: text(z.bez), din: din || OFFEN, recht: text(z.recht) || OFFEN, org: text(z.orgzu) || OFFEN, nutzer: text(z.nutzer),
      // Drittmittelforschung ist in der Liste ein Merkmal der Eigennutzung; für eine aufgehende Summe wird sie getrennt geführt
      form: /^ja$/i.test(text(z.forschung)) ? FORSCHUNG : text(z.nutzart) || OFFEN, flaeche: f > 0 ? f : 0};
  });
}
export const passtBilanz = (z, w) => ['org', 'geb', 'recht', 'form'].every(f => !w[f] || z[f] === w[f]);
const raumZahl = l => new Set(l.map(z => z.raum)).size;

/** Vorkommende Werte eines Merkmals: bekannte in fester Reihenfolge, weitere alphabetisch */
export function merkmalWerte(liste, feld, zuerst = []) {
  const da = new Set(liste.map(z => z[feld]));
  return [...zuerst.filter(v => da.has(v)), ...[...da].filter(v => !zuerst.includes(v)).sort((a, b) => a.localeCompare(b, 'de'))];
}
/** Summenzeile: Räume, Fläche, Fläche je Rechtsverhältnis und je Nutzung */
export function bilanzSumme(liste) {
  const je = feld => { const o = {}; for (const z of liste) o[z[feld]] = (o[z[feld]] || 0) + z.flaeche; return o; };
  return {raeume: raumZahl(liste), flaeche: sumBy(liste, z => z.flaeche), recht: je('recht'), form: je('form')};
}
export const bilanzNach = (liste, feld, werte = merkmalWerte(liste, feld)) => werte.map(v => ({wert: v, ...bilanzSumme(liste.filter(z => z[feld] === v))}));
