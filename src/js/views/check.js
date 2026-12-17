// Ansicht „Datenprüfung“: eingelesene Blätter und Analysebericht
import {$, esc, nf0, qm, toCsv} from '../util.js';
import {S} from '../state.js';
import {BLAETTER} from '../parse.js';
import {kennzahlen} from '../model.js';
import {SEV} from '../checks.js';

const anzahl = s => S.issues.filter(i => i.sev === s).length;
export function renderCheck() {
  const k = kennzahlen(S.raeume), B = S.raw.blaetter;
  $('#ckKpis').innerHTML = [[nf0.format(anzahl('E')), 'Fehler'], [nf0.format(anzahl('W')), 'Warnungen'], [nf0.format(anzahl('I')), 'Hinweise'],
    [nf0.format(k.raeume), 'Räume erkannt'], [qm(k.flaeche), k.ohneFlaeche ? `Fläche (${nf0.format(k.ohneFlaeche)} Räume ohne Angabe)` : 'Fläche']]
    .map(([v, l]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div></div>`).join('');
  $('#ckSheets').innerHTML = '<table><tr><th>Erwartetes Blatt</th><th>Inhalt</th><th>Gefunden in</th><th class="n">Datenzeilen</th></tr>' +
    Object.entries(BLAETTER).map(([art, d]) => `<tr><td>${esc(d.name)}</td><td>${esc(d.inhalt)}</td>` + (B[art]
      ? `<td>${esc(B[art].datei)} › ${esc(B[art].blatt)}</td><td class="n">${nf0.format(B[art].zeilen.length)}</td>`
      : `<td>${d.optional ? 'nicht vorhanden (optional)' : '<b>fehlt</b>'}</td><td class="n">–</td>`) + '</tr>').join('') + '</table>';
  $('#ckFilter').innerHTML = [['all', 'Alle', S.issues.length], ...Object.entries(SEV).map(([s, n]) => [s, n, anzahl(s)])]
    .map(([v, n, c]) => `<button data-sev="${v}" class="${S.sev === v ? 'on' : ''}">${n} (${nf0.format(c)})</button>`).join('');
  const l = S.issues.filter(i => S.sev === 'all' || i.sev === S.sev);
  $('#ckList').innerHTML = !l.length ? '<p class="note">Keine Befunde.</p>'
    : '<table><thead><tr><th>Art</th><th>Thema</th><th>Blatt</th><th class="n">Zeile</th><th>Raum</th><th>Befund</th></tr></thead><tbody>' +
    l.map(i => `<tr><td><span class="pill sev-${i.sev}">${SEV[i.sev]}</span></td><td>${esc(i.thema)}</td><td>${esc(i.blatt)}</td><td class="n">${i.zeile ?? ''}</td><td class="nw">${esc(i.raum)}</td><td>${esc(i.msg)}</td></tr>`).join('') + '</tbody></table>';
}
export const checkCsv = () => toCsv([['Art', 'Thema', 'Blatt', 'Zeile', 'Raum', 'Befund'], ...S.issues.map(i => [SEV[i.sev], i.thema, i.blatt, i.zeile, i.raum, i.msg])]);
