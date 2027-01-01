// Ansicht Datenprüfung
import {$, $$, esc, nf0} from '../../kern/util.js';
import {EINHEITEN_BLATT, EINHEITEN_SPALTEN} from '../../kern/labor.js';
import {ausgeblendeteEbenen} from '../../kern/ebenen.js';
import {PS} from '../state.js';
import {ERM_FIELDS, FIELDS, LEHRE_FIELDS, OPTIONAL_COLS} from '../parse.js';
import {usedBase} from '../model.js';
import {KONTO_FIELDS} from '../kontoblatt.js';
import {ROLLEN_FIELDS} from '../rollen.js';

export function renderPCheck() {
  const I = PS.issues, n = s => I.filter(i => i.sev === s).length;
  const rowsWithErr = new Set(I.filter(i => i.sev === 'E' && i.row && i.sheet === 'Personal').map(i => i.row)).size;
  $('#checkKpis').innerHTML = [
    ['Datensätze Personal', nf0.format(PS.recs.length), `${nf0.format(usedBase().length)} ausgewertet`],
    ['Studiengänge', nf0.format(PS.students.length), `${nf0.format(PS.students.reduce((a, s) => a + (s.n || 0), 0))} Studierende`],
    ['⛔ Fehler', nf0.format(n('E')), `in ${rowsWithErr} Personalzeilen`],
    ['⚠ Warnungen', nf0.format(n('W')), 'bitte prüfen'],
    ['ℹ Hinweise', nf0.format(n('I')), 'informativ'],
  ].map(([l, v, d]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="d">${d}</div></div>`).join('');
  const P = PS.raw.pers;
  $('#colInfo').innerHTML = `Personalblatt: <b>${esc(P.sn)}</b> (Überschriften in Zeile ${P.headerRow + 1}) · Studierendenblatt: <b>${PS.raw.stud ? esc(PS.raw.stud.sn) : '— nicht gefunden'}</b>` +
    (PS.missingCols.filter(c => !OPTIONAL_COLS.includes(c) && !ausgeblendeteEbenen().some(e => e.name === c)).length ? ` · <span class="sev-E">Nicht gefundene Spalten: ${PS.missingCols.filter(c => !OPTIONAL_COLS.includes(c) && !ausgeblendeteEbenen().some(e => e.name === c)).map(esc).join(', ')}</span>` : ` · alle ${FIELDS.length - PS.missingCols.length} Spalten erkannt`) +
    PS.missingCols.filter(c => OPTIONAL_COLS.includes(c)).map(c => ` · ohne Spalte „${c}“ (optional)`).join('') +
    Object.entries(PS.raw.einheiten || {}).map(([art, t]) => `<br>${EINHEITEN_BLATT[art]}: <b>${esc(t.blatt)}</b> (${t.liste.length} Einträge; erkannt: ${EINHEITEN_SPALTEN[art].filter(f => f[0] in t.map).map(f => esc(f[1])).join(', ')})`).join('') +
    [['rollen', 'Rollen', ROLLEN_FIELDS], ['erm', 'Ermäßigungen', ERM_FIELDS], ['lehre', 'Lehre', LEHRE_FIELDS], ['konto', 'Zeitkonto', KONTO_FIELDS]].map(([k, lbl, fields]) => { const t = PS.raw[k];
      return t ? `<br>${lbl}: <b>${esc(t.sn)}</b> (Überschriften in Zeile ${t.headerRow + 1}; erkannt: ${fields.filter(f => f[0] in t.map).map(f => esc(f[1])).join(', ')})` : ''; }).join('');
  // Zusammenfassung je Prüfung
  const groups = {};
  I.forEach(i => { const k = i.sev + '\u0000' + i.check; groups[k] = groups[k] || {sev: i.sev, check: i.check, n: 0}; groups[k].n++; });
  const sevLbl = {E: '⛔ Fehler', W: '⚠ Warnung', I: 'ℹ Hinweis'};
  const gs = Object.values(groups);
  $('#issueSummary').innerHTML = gs.length ? '<tr><th>Schwere</th><th>Prüfung</th><th class="n">Befunde</th></tr>' + gs.map(g =>
    `<tr class="click sumrow ${PS.checkFilter === g.check ? 'sel' : ''}" data-check="${esc(g.check)}"><td><span class="pill sev-${g.sev}">${sevLbl[g.sev]}</span></td><td>${esc(g.check)}</td><td class="n">${g.n}</td></tr>`).join('')
    : '<tr><td>✅ Keine Auffälligkeiten gefunden.</td></tr>';
  $$('#issueSummary tr[data-check]').forEach(tr => tr.onclick = () => { PS.checkFilter = PS.checkFilter === tr.dataset.check ? null : tr.dataset.check; renderPCheck(); });
  const F = I.filter(i => (PS.sevFilter === 'all' || i.sev === PS.sevFilter) && (!PS.checkFilter || i.check === PS.checkFilter));
  $('#issueFilterLbl').textContent = `(${F.length}${PS.checkFilter ? ' · ' + PS.checkFilter : ''})`;
  $('#clearIssueFilter').classList.toggle('hidden', !PS.checkFilter);
  $('#issueTable').innerHTML = '<tr><th>Schwere</th><th>Blatt</th><th class="n">Zeile</th><th>Pers.-Nr.</th><th>Person / Studiengang</th><th>Feld</th><th>Befund</th></tr>' +
    F.slice(0, 2000).map(i => `<tr><td><span class="pill sev-${i.sev}">${sevLbl[i.sev]}</span></td><td>${i.row ? esc(i.sheet) : ''}</td><td class="n">${i.row ?? ''}</td><td>${esc(i.pnr)}</td><td>${esc(i.person)}</td><td>${esc(i.field)}</td><td>${esc(i.msg)}</td></tr>`).join('');
}
