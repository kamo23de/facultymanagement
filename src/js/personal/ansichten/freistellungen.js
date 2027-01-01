// Ansicht Freistellungen: Ermäßigungen der Lehrverpflichtung (Blatt „Ermäßigungen“) nach Grund und je Person mit Zeitraum
import {$, $$, esc, nf0, r2} from '../../kern/util.js';
import {inContract} from '../../kern/vertrag.js';
import {fmtD, nf1, semEnd, semIdx, semLabel, semStart} from '../util.js';
import {PS} from '../state.js';
import {lvvoFassung} from '../lvvo.js';
import {clusterOf} from '../parse.js';
import {clusterKurzHtml, used} from '../model.js';
import {einheitenAuswahl} from './einheitenauswahl.js';
import {showPerson} from './person.js';
import {lvvo, lvvoStats} from '../teaching.js';

/** Alle gültigen Einträge des Blatts „Ermäßigungen“ zu den Personen der Liste mit ihrem Stand am Tag D.
 *  stand: 'laeuft' (zählt am Stichtag), 'geplant', 'beendet' oder 'ohne' (Zeitraum läuft, die Person hat am Stichtag aber keine
 *  wirksame Regellehrverpflichtung). lvs: Umfang am Stichtag, sonst bei vollem vertraglichem Umfang. */
export function freistellungen(list, D) {
  const aus = [];
  for (const e of PS.reductions || []) {
    if (!e.pk || e.lvsErr || e.pctErr || e.vonErr || e.bisErr || (e.lvs == null && e.pct == null)) continue;
    const rs = list.filter(r => !r.plan && r.pk === e.pk); if (!rs.length) continue;
    const r = rs.find(x => inContract(x, D)) || rs[0], x = lvvo(r, D), am = x.erm.find(m => m.e === e), wirksam = am && x.anteil > 0;
    const stand = e.von != null && e.von > D ? 'geplant' : e.bis != null && e.bis < D ? 'beendet' : wirksam ? 'laeuft' : 'ohne';
    aus.push({r, e, stand, lvs: wirksam ? am.lvs : e.lvs ?? r2(e.pct / 100 * lvvo(r, D, {nominal: true}).basis)});
  }
  return aus;
}
const STAND = {laeuft: ['läuft', ''], geplant: ['geplant', 'sev-I'], beendet: ['beendet', ''], ohne: ['ohne Wirkung', 'sev-W']};

export function renderFreistellungen() {
  const cur = semIdx(PS.today), sel = $('#fsWhen'), prev = sel.value;
  sel.innerHTML = `<option value="today">heute (${fmtD(PS.today)})</option>` + Array.from({length: 20}, (_, j) => cur + 1 + j).map(i => `<option value="${i}">${semLabel(i)}</option>`).join('');
  sel.value = [...sel.options].some(o => o.value === prev) ? prev : 'today';
  const D = sel.value === 'today' ? PS.today : semStart(+sel.value), F = lvvoFassung(D), nf = v => nf1.format(v), lvs = v => nf(v) + ' LVS';
  const mitErm = new Set((PS.reductions || []).map(e => e.pk)), A = einheitenAuswahl('fs', r => mitErm.has(r.pk));
  $('#fsSub').textContent = `Stand ${fmtD(D)}${sel.value === 'today' ? '' : ' (' + semLabel(+sel.value) + ')'}${A.titel} · ${F.titel}, ${F.fassung}.`;
  $('#fsMissing').classList.toggle('hidden', !!PS.raw.erm);
  $('#fsMissing').innerHTML = PS.raw.erm ? '' : 'ℹ Kein Blatt <b>Ermäßigungen</b> gefunden, deshalb gibt es noch keine Freistellungen. Erwartete Spalten: Personalnummer, Grund, LVS oder Prozent, von, bis, optional Name und Beschreibung.';
  $('#fsDaten').classList.toggle('hidden', !PS.raw.erm);

  const list = used().filter(A.inAuswahl), st = lvvoStats(list.filter(r => inContract(r, D)), D), alle = freistellungen(list, D), lauf = alle.filter(z => z.stand === 'laeuft');
  const pctOfRegel = v => st.regel ? nf(r2(v / st.regel * 100)) + ' %' : '–';
  const endet = lauf.filter(z => z.e.bis != null && z.e.bis <= semEnd(semIdx(D))), geplant = alle.filter(z => z.stand === 'geplant').length;
  $('#fsKpis').innerHTML = [
    ['Personen mit Freistellung', nf0.format(new Set(lauf.map(z => z.r.pk)).size), `${nf0.format(lauf.length)} laufende ${lauf.length === 1 ? 'Freistellung' : 'Freistellungen'} am Stichtag`],
    ['Umfang', lvs(st.erm), `je Semester, ${pctOfRegel(st.erm)} der Regellehrverpflichtung`],
    ['Quote § 9', st.p9Quote == null ? '–' : nf(st.p9Quote) + ' %', st.p9Quote == null ? '' : `${st.p9Quote > st.p9Grenze ? '⚠ über' : '✓ innerhalb'} der Grenze ${nf(st.p9Grenze)} % (hochschulweit; hier nur Fakultät)`],
    ['Enden im Semester', nf0.format(endet.length), `bis ${fmtD(semEnd(semIdx(D)))}`],
    ['Geplant', nf0.format(geplant), 'beginnen nach dem Stichtag'],
  ].map(([l, v, d]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="d">${d}</div></div>`).join('');

  // ---- nach Grund ----
  const grRows = Object.entries(st.byGrund).sort((a, b) => b[1] - a[1]);
  const lbl = k => { const g = F.gruende.find(x => x.key === k); return g ? `${esc(g.label)} <span class="note">${g.ref}</span>` : 'Grund nicht erkannt'; };
  $('#fsGrund').innerHTML = !grRows.length ? '<p class="note">Am Stichtag sind keine Ermäßigungen eingetragen.</p>' :
    `<table><tr><th>Grund</th><th class="n">LVS</th><th class="n">Anteil an der Regellehrverpflichtung</th></tr>${grRows.map(([k, v]) => `<tr><td>${lbl(k)}</td><td class="n">${nf(v)}</td><td class="n">${pctOfRegel(v)}</td></tr>`).join('')}` +
    `<tr class="tot"><td>davon nach § 9</td><td class="n">${nf(st.ermP9)}</td><td class="n">${st.p9Quote == null ? '–' : nf(st.p9Quote) + ' %'} <span class="note">(Grenze ${nf(st.p9Grenze)} %)</span></td></tr>` +
    `<tr class="tot"><td>Ermäßigungen gesamt</td><td class="n">${nf(st.erm)}</td><td class="n">${pctOfRegel(st.erm)}</td></tr></table>` +
    `<p class="note">${F.p9.ref}: Ermäßigungen nach § 9 hochschulweit höchstens ${F.p9.quote} % der Regellehrverpflichtungen, bis ${F.p9.quoteErweitert} % in dem Maß, in dem WiMi Lehre nach § 5 Abs. 2 erbringen (Auslegung: ${F.p9.quote} % + Lehre der WiMi in % der Regellehrverpflichtungen).</p>`;

  // ---- je Person ----
  const beendet = alle.filter(z => z.stand === 'beendet').length, zeigeAlte = $('#fsAlte').checked;
  const rang = ['laeuft', 'ohne', 'geplant', 'beendet'];
  const zeilen = alle.filter(z => zeigeAlte || z.stand !== 'beendet').sort((a, b) => rang.indexOf(a.stand) - rang.indexOf(b.stand) || clusterOf(a.r).localeCompare(clusterOf(b.r), 'de') || a.r.name.localeCompare(b.r.name, 'de') || a.e.row - b.e.row);
  $('#fsListe').innerHTML = (!zeilen.length ? '<p class="note">In der Auswahl sind keine laufenden oder geplanten Freistellungen eingetragen.</p>' :
    `<table><tr><th>Name</th><th>Cluster</th><th>Grund</th><th>Beschreibung</th><th class="n">LVS</th><th>von</th><th>bis</th><th>Stand</th></tr>${zeilen.map(({r, e, lvs: v, stand}) => `<tr><td><a href="#" data-row="${r.row}">${esc([r.name, r.vorname].filter(Boolean).join(', '))}</a></td><td>${clusterKurzHtml(clusterOf(r))}</td>` +
      `<td title="${esc(e.grundRaw)}">${lbl(e.grund)}</td><td>${esc(e.text)}</td><td class="n">${nf(v)}${e.lvs == null ? ` <span class="note">(${nf(e.pct)} %)</span>` : ''}</td><td>${e.von == null ? '–' : fmtD(e.von)}</td><td>${e.bis == null ? 'offen' : fmtD(e.bis)}</td>` +
      `<td><span class="pill ${STAND[stand][1]}"${stand === 'ohne' ? ' title="Der Zeitraum läuft, die Person hat am Stichtag aber keine wirksame Regellehrverpflichtung."' : ''}>${STAND[stand][0]}</span></td></tr>`).join('')}</table>`) +
    (beendet && !zeigeAlte ? `<p class="note">${nf0.format(beendet)} beendete ${beendet === 1 ? 'Freistellung ist' : 'Freistellungen sind'} ausgeblendet.</p>` : '');
  $$('#fsListe a[data-row]').forEach(a => a.onclick = ev => { ev.preventDefault(); showPerson(+a.dataset.row); });
}
