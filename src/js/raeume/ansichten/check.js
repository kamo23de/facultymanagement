// Ansicht „Datenprüfung“: eingelesene Blätter und Analysebericht
import {$, esc, nf0, qm, toCsv} from '../../kern/util.js';
import {S} from '../../kern/state.js';
import {BLAETTER} from '../../kern/parse.js';
import {sortiere, tabelleHtml} from '../../kern/liste.js';
import {parseRaum} from '../raum.js';
import {kennzahlen, raumRang} from '../model.js';
import {ANGABEN} from '../abgleich.js';
import {SEV} from '../checks.js';

const SPALTEN = [
  {id: 'art', t: 'Art', w: i => Object.keys(SEV).indexOf(i.sev), z: i => `<span class="pill sev-${i.sev}">${SEV[i.sev]}</span>`},
  {id: 'thema', t: 'Thema', w: i => i.thema}, {id: 'blatt', t: 'Blatt', w: i => i.blatt}, {id: 'zeile', t: 'Zeile', n: true, w: i => i.zeile},
  {id: 'raum', t: 'Raum', nw: true, w: i => raumRang(parseRaum(i.raum)) || (i.raum ? [i.raum] : null), z: i => esc(i.raum)}, {id: 'msg', t: 'Befund', w: i => i.msg}
];
const anzahl = (s, l = S.issues) => l.filter(i => i.sev === s).length;
export function renderCheck() {
  const k = kennzahlen(S.raeume), B = S.raw.blaetter;
  $('#ckKpis').innerHTML = [[nf0.format(anzahl('E')), 'Fehler'], [nf0.format(anzahl('W')), 'Warnungen'], [nf0.format(anzahl('I')), 'Hinweise'],
    [nf0.format(k.raeume), 'Räume erkannt'], [qm(k.flaeche), k.ohneFlaeche ? `Fläche (${nf0.format(k.ohneFlaeche)} Räume ohne Angabe)` : 'Fläche']]
    .map(([v, l]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div></div>`).join('');
  $('#ckSheets').innerHTML = tabelleHtml('blaetter', [
    {id: 'name', t: 'Erwartetes Blatt', w: ([, d]) => d.name}, {id: 'inhalt', t: 'Inhalt', w: ([, d]) => d.inhalt},
    {id: 'ort', t: 'Gefunden in', w: ([art]) => B[art] ? `${B[art].datei} › ${B[art].blatt}` : null, z: ([art, d]) => B[art] ? esc(`${B[art].datei} › ${B[art].blatt}`) : d.optional ? 'nicht vorhanden (optional)' : '<b>fehlt</b>'},
    {id: 'zeilen', t: 'Datenzeilen', n: true, w: ([art]) => B[art] ? B[art].zeilen.length : null, z: ([art]) => B[art] ? nf0.format(B[art].zeilen.length) : '–'}
  ], Object.entries(BLAETTER));
  const angabe = id => ANGABEN.find(a => a.id === id).name;
  $('#ckAbgl').innerHTML = !S.abgleich.length ? '<p class="note">Es ist nur ein Blatt geladen, es gibt nichts zu vergleichen.</p>' : tabelleHtml('abgleich', [
    {id: 'was', t: 'Angabe', w: p => ANGABEN.findIndex(a => a.id === p.id), z: p => `<b>${angabe(p.id)}</b>`}, {id: 'a', t: 'Blatt', w: p => p.a}, {id: 'b', t: 'verglichen mit', w: p => p.b},
    {id: 'n', t: 'verglichen', n: true, w: p => p.verglichen}, {id: 'gleich', t: 'stimmt überein', n: true, w: p => p.gleich},
    {id: 'abw', t: 'weicht ab', n: true, w: p => p.abweichend, z: p => p.abweichend ? `<span class="pill sev-W">${nf0.format(p.abweichend)}</span>` : '0'},
    {id: 'offen', t: 'nicht vergleichbar', n: true, w: p => p.offen}
  ], S.abgleich, {zeile: p => `class="click${p.id === S.abgl ? ' wahl' : ''}" data-abgl="${p.id}" tabindex="0"`});
  const auswahlListe = S.issues.filter(i => !S.abgl || i.abgl === S.abgl);
  $('#ckAbglWahl').innerHTML = S.abgl ? `Nur Befunde zu „${angabe(S.abgl)}“ <button data-abgl="">Alle Befunde zeigen</button>` : '';
  $('#ckFilter').innerHTML = [['all', 'Alle', auswahlListe.length], ...Object.entries(SEV).map(([s, n]) => [s, n, anzahl(s, auswahlListe)])]
    .map(([v, n, c]) => `<button data-sev="${v}" class="${S.sev === v ? 'on' : ''}">${n} (${nf0.format(c)})</button>`).join('');
  const l = auswahlListe.filter(i => S.sev === 'all' || i.sev === S.sev);
  $('#ckList').innerHTML = !l.length ? '<p class="note">Keine Befunde.</p>'
    : tabelleHtml('befunde', SPALTEN, l);
}
export const checkCsv = () => toCsv([['Art', 'Thema', 'Blatt', 'Zeile', 'Raum', 'Befund'], ...sortiere('befunde', SPALTEN, S.issues).map(i => [SEV[i.sev], i.thema, i.blatt, i.zeile, i.raum, i.msg])]);
