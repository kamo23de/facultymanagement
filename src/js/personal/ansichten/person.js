// Personen-Detailfenster
import {$, $$, esc} from '../../kern/util.js';
import {S} from '../../kern/state.js';
import {inRestPeriod, isResting, istAlt, restShare} from '../../kern/vertrag.js';
import {funktionen} from '../../kern/labor.js';
import {zeigt} from '../../kern/ebenen.js';
import {bereichVon} from '../../kern/bereiche.js';
import {ebenenWort, funktionText, typWort} from '../../kern/typ.js';
import {aenderungen} from '../../raeume/plan.js';
import {fmtD, nf1, semIdx, semLabel} from '../util.js';
import {PS} from '../state.js';
import {clusterOf, kreisColor, kreisOf} from '../parse.js';
import {clusterKurzHtml, effDep, effVz, isPartlyResting, leitungText, restVz, used} from '../model.js';
import {contractStatus, restJahre} from './detail.js';
import {editPlanItem} from '../plan/form.js';
import {modFor, nachFor, planDesc, planFind} from '../plan/scenario.js';
import {setPlSub} from '../plan/view.js';
import {ermName} from '../rollen.js';
import {GS, gsClear} from '../search.js';
import {lvvo, zeitkonto} from '../teaching.js';
import {showTab} from '../../main.js';

export function showPerson(rowNo) {
  const r = PS.recs.find(x => x.row === rowNo) || (rowNo < 0 ? planFind(rowNo) : null); if (!r) return;
  if (r.plan) { closePerson(); setPlSub('tl'); showTab('forecast'); editPlanItem(r.plan.id); return; }
  $('#pdOverlay').dataset.row = r.row;
  const mitLehre = PS.showWip || bereichVon(S.tab).wip;   // Lehrverpflichtung und Zeitkonto sind noch in Arbeit
  const T = PS.today, st = contractStatus(r), rest = restJahre(r);
  const iss = PS.issues.filter(i => i.sheet === 'Personal' && i.row === r.row);
  const others = r.pnr ? used().filter(x => x.pnr === r.pnr && x.row !== r.row) : [];
  const sevLbl = {E: '⛔ Fehler', W: '⚠ Warnung', I: 'ℹ Hinweis'};
  const dl = rows => '<dl class="pd">' + rows.filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${v === '' || v == null ? '<span class="note">–</span>' : v}</dd>`).join('') + '</dl>';
  // Spalten der Excel-Datei, die keinem Feld zugeordnet sind
  const P = PS.raw.pers, mapped = new Set(Object.values(PS.colMap));
  const extra = (P.rows[P.headerRow] || []).map((h, i) => [h, i]).filter(([h, i]) => !mapped.has(i) && !istAlt(h) && h != null && String(h).trim() !== '' && r.rawRow[i] != null && String(r.rawRow[i]).trim() !== '');
  const mitLeitung = (art, name) => { const l = leitungText(art, name); return esc(name) + (l ? `<br><span class="note">${esc(l)}</span>` : ''); };
  const semOf = d => d != null ? ` <span class="note">(${semLabel(semIdx(d))})</span>` : '';
  $('#pdTitle').innerHTML = `${esc([r.vorname, r.name].filter(Boolean).join(' ') || '(ohne Namen)')} <span class="note">· Pers.-Nr. ${esc(r.pnr || '–')}</span>`;
  $('#pdBody').innerHTML =
    `<div class="pd-grid">
      <section><h3>Zuordnung</h3>${dl([
        ['Mitarbeiterkreis', `<span class="sw" style="background:${kreisColor(kreisOf(r))}"></span>${esc(kreisOf(r))}`],
        ['Gruppe (Auswertung)', esc(PS.catMap[kreisOf(r)])],
        ['Cluster', esc(clusterOf(r))],
        zeigt('labor') && [r.labor ? typWort('labor', r.labor).name : ebenenWort('labor').name, mitLeitung('bereiche', r.labor)],
        zeigt('elab') && r.elab && [typWort('elab', r.elab).name, mitLeitung('labore', r.elab)],
        ...funktionen(PS.raw.einheiten, r.pk).filter(({art}) => zeigt(art === 'labore' ? 'elab' : 'labor')).map(({art, e}) => ['Funktion', esc(funktionText(art, e.label))]),
        zeigt('oe') && ['SAP-OE', esc(r.oe)],
        zeigt('prof') && r.prof && ['Professur', esc(r.prof)],
        S.raeume.length && ['Raum', raumHtml(r)],
      ])}</section>
      <section><h3>Vertrag</h3>${dl([
        ['Status', st.t],
        ['Vertragsart', esc(r.vart)],
        ['Tarifgruppe', esc(r.tarif)],
        ['Beginn', r.beginn == null ? '' : fmtD(r.beginn)],
        ['Vertragsende', r.vertragsende == null ? (r.fixedTerm ? '' : 'unbefristet') : fmtD(r.vertragsende) + semOf(r.vertragsende) + (r.befr === false ? ' <span class="note">(bei unbefristetem Vertrag – als Ruhestand gewertet)</span>' : '')],
        ['Ruhestand (voraussichtlich)', r.ruhestand == null ? '' : fmtD(r.ruhestand) + semOf(r.ruhestand)],
        ['Maßgebliches Ausscheiden', r.ende == null ? '<span class="note">offen</span>' : `<b>${fmtD(r.ende)}</b> <span class="note">(${r.endType})</span>`],
        ['Vertretung für', !r.vertretungFuer ? '' : r.vertretene ? `<a href="#" data-row="${r.vertretene.row}">${esc([r.vertretene.vorname, r.vertretene.name].filter(Boolean).join(' '))}</a> <span class="note">(${esc(r.vertretungFuer)})</span>` : `${esc(r.vertretungFuer)} <span class="sev-E">(nicht gefunden)</span>`],
        ['Vertreten durch', (r.vertreter || []).map(x => `<a href="#" data-row="${x.row}">${esc([x.vorname, x.name].filter(Boolean).join(' '))}</a> <span class="note">(${fmtD(x.beginn)} – ${x.ende == null ? 'offen' : fmtD(x.ende)})</span>`).join('<br>')],
        ['Ruheanteil', r.ruht == null && r.ruheVz == null ? '' : r.ruheVz == null ? 'ganze Stelle' : `${nf1.format(r.ruheVz)} VZÄ` + (r.vz > 0 ? ` <span class="note">(${nf1.format(restShare(r) * 100)} % der Stelle)</span>` : '')],
        ['Ruht bis', r.ruht == null ? '' : `${fmtD(r.ruht)}` + (isResting(r, T) ? ' <span class="note">– derzeit ruhend, nicht als Stelle gezählt</span>' : isPartlyResting(r, T) ? ` <span class="note">– derzeit teilweise ruhend, gezählt werden ${nf1.format(effVz(r, T))} VZÄ</span>` : r.ruht < T ? ' <span class="note">(beendet)</span>' : '')],
        ['Restlaufzeit', rest == null ? '' : `${nf1.format(rest)} Jahre`],
        ['kw-Vermerk', r.kw ? '<span class="pill" style="border-color:var(--s2)">kw – Stelle entfällt nach Vertragsende</span>' : 'nein'],
      ])}</section>
      <section><h3>Umfang</h3>${dl([
        ['Arbeitsanteil', r.arb == null ? '' : nf1.format(r.arb) + ' %'],
        ['VZÄ', r.vz == null ? '' : nf1.format(r.vz) + (r.vzDerived ? ' <span class="note">(aus ArbAnteil abgeleitet)</span>' : '')],
        ['Wirksame VZÄ heute', inRestPeriod(r, T) ? `<b>${nf1.format(effVz(r, T))}</b> <span class="note">(${nf1.format(restVz(r, T))} VZÄ ruhen)</span>` : ''],
        ['Lehrdeputat', r.deputat == null ? '' : `${nf1.format(r.deputat)} SWS je Semester` + (inRestPeriod(r, T) && r.deputat > 0 ? ` <span class="note">– wirksam heute ${nf1.format(effDep(r, T))} SWS</span>` : '') + (r.deputat === 0 ? ' <span class="note">(nur unterstützend in der Lehre)</span>' : '')],
        mitLehre && ['Lehrverpflichtung (LVVO)', (() => { const x = lvvo(r, T); if (x.gruppe.art === 'keine') return x.quelle === 'Spalte' ? 'keine (Spalte „LVVO-Gruppe“)' : '';
          const er = x.erm.map(e => `${esc(ermName(e.e, x.F, 'Grund unbekannt'))} ${nf1.format(e.lvs)}${e.e.text ? ` (${esc(e.e.text)})` : ''}`).join(', ');
          return `${esc(x.gruppe.label)}: ${x.gruppe.art === 'regel' ? `<b>${nf1.format(x.soll)} LVS</b> je Semester (${x.gruppe.lvs} LVS × ${nf1.format(x.anteil)} VZÄ` + (x.ermSum ? ` − Ermäßigungen ${nf1.format(x.ermSum)}: ${er}` : '') + ')'
            : `höchstens ${nf1.format(x.basis)} LVS (${x.gruppe.lvs} LVS × ${nf1.format(x.anteil)} VZÄ)`} <span class="note">${x.gruppe.ref}${x.quelle === 'Spalte' ? ', Gruppe aus Spalte „LVVO-Gruppe“' : ''}${x.annahme ? ' – ' + esc(x.annahme) : ''}</span>`; })()],
      ])}</section>
      <section><h3>Herkunft</h3>${dl([
        ['Tabellenblatt', esc(P.sn)],
        ['Excel-Zeile', String(r.row)],
        ...extra.map(([h, i]) => [esc(h), esc(r.rawRow[i])]),
      ])}</section>
    </div>` +
    planHtml(r) +
    (mitLehre ? kontoHtml(r) : '') +
    (iss.length ? `<section><h3>Befunde der Datenprüfung</h3><table>${iss.map(i => `<tr><td><span class="pill sev-${i.sev}">${sevLbl[i.sev]}</span></td><td>${esc(i.field)}</td><td>${esc(i.msg)}</td></tr>`).join('')}</table></section>` : '') +
    (others.length ? `<section><h3>Weitere Verträge mit derselben Personalnummer</h3><table><tr><th>Zeile</th><th>Name</th><th>Mitarbeiterkreis</th><th>Cluster</th><th class="n">VZÄ</th><th>Beginn</th><th>Ausscheiden</th><th>Status</th></tr>${others.map(o => `<tr class="click" data-row="${o.row}"><td>${o.row}</td><td>${esc([o.name, o.vorname].filter(Boolean).join(', '))}</td><td>${esc(kreisOf(o))}</td><td>${clusterKurzHtml(clusterOf(o))}</td><td class="n">${o.vz == null ? '–' : nf1.format(o.vz)}</td><td>${fmtD(o.beginn)}</td><td>${o.ende == null ? 'unbefristet' : fmtD(o.ende)}</td><td>${contractStatus(o).t}</td></tr>`).join('')}</table></section>` : '');
  $$('#pdBody [data-row]').forEach(el => el.onclick = e => { e.preventDefault(); showPerson(+el.dataset.row); });
  $$('#pdBody [data-plan-edit]').forEach(el => el.onclick = () => { closePerson(); setPlSub('tl'); showTab('forecast'); editPlanItem(+el.dataset.planEdit); });
  $('#pdOverlay').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  $('#pdClose').focus();
}
/* Raum der Person laut Raumtabelle. Die Verbindung kommt aus dem Namensabgleich mit der Personalliste (kern/personal.js);
   die Planung zeigt einen geplanten Umzug dazu. Ein Klick auf den Raum öffnet das Raumfenster. */
function raumHtml(r) {
  const pl = (S.personal || []).find(p => p.vertraege.some(v => v.row === r.row));
  const raum = key => S.raeume.find(x => x.key === key), link = x => `<a href="#" data-raum="${esc(x.key)}">${esc(x.label)}</a>`;
  const zeile = x => `${link(x)}${x.name ? ` <span class="note">${esc(x.name)}</span>` : ''}` + (x.soll != null ? `<br><span class="note">${x.belegt} von ${x.soll} Arbeitsplätzen belegt${x.personen.length > 1 ? `, mit ${x.personen.length === 2 ? 'einer weiteren Person' : `${x.personen.length - 1} weiteren Personen`}` : ''}</span>` : '');
  const ist = pl ? pl.raeume.map(raum).filter(Boolean) : [];
  if (!ist.length) {
    const unklar = (S.abgleichP?.mehrdeutig || []).filter(m => m.namen?.includes(pl));
    return unklar.length ? `<span class="note">nicht eindeutig: Der Name passt in der Raumtabelle zu ${unklar.map(m => `${esc([m.p.nachname, m.p.vorname].filter(Boolean).join(', '))} in ${link(m.r)}`).join(', ')}</span>`
      : '<span class="note">kein Raum in der Raumtabelle eingetragen</span>';
  }
  const ziele = new Set(aenderungen().filter(z => z.pl === pl && z.nach !== z.von).map(z => z.nach));
  return ist.map(zeile).join('<br>') + [...ziele].map(k => `<br><span class="pill plan-pill">Planung</span> ${k == null ? 'Auszug ohne neuen Raum' : `Umzug nach ${raum(k) ? link(raum(k)) : esc(k)}`}`).join('');
}

export function closePerson() {
  $('#pdOverlay').classList.add('hidden'); document.body.style.overflow = ''; $('#pdBody').innerHTML = '';
  if (GS.fromSearch) { GS.fromSearch = false; gsClear(); }   // aus der Suche geöffnet: Suchfeld beim Schließen leeren
}

/* Planmaßnahmen zu diesem Vertrag (Vertragsende geändert, Nachbesetzung) – die Angaben oben bleiben die Ist-Daten */
function planHtml(r) {
  const list = [modFor(r), ...nachFor(r)].filter(Boolean);
  if (!list.length) return '';
  return `<section><h3>Planung${PS.applyPlan ? '' : ' <span class="note">(derzeit nicht eingerechnet)</span>'}</h3><table>` +
    list.map(it => `<tr><td><span class="pill plan-pill">${it.type === 'ende' ? 'Vertragsende' : 'Nachbesetzung'}</span></td><td>${esc(planDesc(it))}</td><td><button data-plan-edit="${it.id}">Bearbeiten …</button></td></tr>`).join('') +
    '</table><p class="note">Die Angaben oben zeigen die Ist-Daten aus der Tabelle.</p></section>';
}

/* Zeitkonto der Person über alle Semester mit Lehre oder festgestelltem Stand (§ 11) */
function kontoHtml(r) {
  const k = zeitkonto(r); if (!k) return '';
  const n = v => nf1.format(v), sg = v => v == null ? '<span class="note">–</span>' : `<span class="${v < 0 ? 'down' : 'up'}">${v < 0 ? '−' : v > 0 ? '+' : ''}${n(Math.abs(v))}</span>`;
  const regel = k.semester.some(e => e.ende != null);
  const lv = e => e.zeilen.map(t => `${esc(t.titel || t.artRaw || '–')} <span class="note">${esc(t.artRaw)}${t.sws != null ? ', ' + n(t.sws) + ' SWS' : ''}${t.anteil !== 1 ? ', ' + n(t.anteil * 100) + ' %' : ''}${t.anzahl !== 1 ? ', ' + n(t.anzahl) + '×' : ''} → ${n(t.lvs)}</span>`).join('<br>');
  return `<section><h3>Gehaltene Lehre und Zeitkonto</h3><table><tr><th>Semester</th><th class="n">Soll</th><th class="n">Gehalten</th><th class="n">Saldo</th>${regel ? '<th class="n">Konto Ende</th>' : ''}<th>Lehrveranstaltungen (LVS)</th></tr>` +
    k.semester.map(e => `<tr><td>${semLabel(e.sem)}${e.fest ? `<div class="note">festgestellt${e.fest.am != null ? ' am ' + fmtD(e.fest.am) : ''}</div>` : ''}</td><td class="n">${n(e.soll)}</td><td class="n">${n(e.ist)}</td><td class="n">${sg(e.saldo)}</td>` +
      (regel ? `<td class="n">${sg(e.ende)}${e.verfallen ? `<div class="note">${n(e.verfallen)} verfallen</div>` : ''}${e.fehlbetragZuHoch ? '<div class="pill sev-W">Fehlbetrag zu hoch</div>' : ''}</td>` : '') +
      `<td>${e.ohneEintrag ? '<span class="pill sev-W">keine Lehre eingetragen</span>' : lv(e)}</td></tr>`).join('') + '</table>' +
    (regel ? `<p class="note">Zeitkonto nach § 11 Abs. 3: Guthaben über dem Zweifachen der Regellehrverpflichtung verfällt am Semesterende.</p>` : '<p class="note">Ohne Regellehrverpflichtung wird kein Zeitkonto geführt; Soll = festgelegtes Deputat.</p>') + '</section>';
}
