// Ansicht „Planung“: links Personen, rechts Räume mit Arbeitsplätzen, darunter die Änderungen; dazu der Druckbericht
import {$, datumText, esc, isoText, nf0, nf2, sumBy} from '../../kern/util.js';
import {S} from '../../kern/state.js';
import {zeigt} from '../../kern/ebenen.js';
import {sortAttr, sortiere, tabelleHtml} from '../../kern/liste.js';
import {einheitenText} from '../../kern/personal.js';
import {ebenenWort} from '../../kern/typ.js';
import {nutzungById} from '../raum.js';
import {raumRang} from '../model.js';
import {aenderungen, betroffen, istWeg, planBelegung, planStellen, zuordnungen} from '../plan.js';
import {kreisZelle, oeLink, OHNE_PROF, passtProf} from './forecast.js';
import {renderPlanBadge} from '../../personal/plan/scenario.js';

const name = p => [p.nachname, p.vorname].filter(Boolean).join(', ');
const label = key => key == null ? 'ohne Raum' : S.raeume.find(r => r.key === key)?.label || key;
const rangVon = key => raumRang(S.raeume.find(r => r.key === key));
const PERSONEN = [{id: 'name', t: 'Person', w: name}, {id: 'raum', t: 'Raum', w: z => rangVon(z.nach)}];
const passt = (q, ...t) => !q || t.join(' ').toLowerCase().includes(q.trim().toLowerCase());
/* Filter „Cluster“, „Laborbereich“, „Labor“ und „Professur“ (nur mit Personalliste): passende Personen und neu angelegte Personen ohne Angaben;
   Räume, die passende Personen heute oder geplant nutzen; Räume ganz ohne Personen nur ohne Filter */
const passtPl = (P, pl) => (!P.cl || pl.cluster === P.cl) && (!P.lab || pl.laborbereich === P.lab) && (!P.elab || pl.elab === P.elab) && passtProf(P.prof, pl.professur);
const imFilter = (P, z) => (!P.cl && !P.lab && !P.elab && !P.prof) || (z.pl ? passtPl(P, z.pl) : !!z.neu);
const raumImFilter = (P, b) => (!P.cl && !P.lab && !P.elab && !P.prof) || [...b.personen, ...b.raum.personen].some(z => z.pl && passtPl(P, z.pl));

export function renderPlan() {
  const P = S.plan, tag = Math.max(P.tag ?? S.heute, S.heute), spaeter = tag > S.heute, bel = [...planBelegung(tag).values()], ch = aenderungen(), st = planStellen(), zu = zuordnungen().filter(z => !istWeg(z, tag));
  $('#plTag').value = isoText(tag); $('#plTag').min = isoText(S.heute);
  $('#plHeute').disabled = !spaeter;
  $('#plStandInfo').textContent = S.personal ? spaeter ? `Belegung am ${datumText(tag)}: Beendete Verträge sind ausgezogen, geplante Stellen bis dahin eingezogen.` : 'Belegung heute. Mit einem späteren Datum zählen Vertragsenden und geplante Stellen mit.' : '';
  for (const [f, e] of [['lab', 'labor'], ['elab', 'elab'], ['prof', 'prof']]) if (!zeigt(e)) P[f] = '';
  const gebs = [...new Set(bel.map(b => b.raum.geb))];
  if (P.geb && !gebs.includes(P.geb)) P.geb = '';
  // Cluster, Laborbereiche, Labore und Professuren nur mit mindestens einem Raum in der Raumliste (Gebäude,
  // „nur mit freien Plätzen“) – sonst bliebe sie leer
  const raumBasis = bel.filter(b => (!P.geb || b.raum.geb === P.geb) && (!P.nurFrei || b.frei > 0 || b.zu || b.ab));
  const mitRaum = F => raumBasis.some(b => raumImFilter({cl: '', lab: '', elab: '', prof: '', ...F}, b));
  const cls = [...new Set(zu.map(z => z.pl?.cluster).filter(Boolean))].filter(cl => mitRaum({cl})).sort((a, b) => a.localeCompare(b, 'de'));
  if (P.cl && !cls.includes(P.cl)) P.cl = '';
  $('#plClCtl').classList.toggle('hidden', !zu.some(z => z.pl?.cluster));
  $('#plCl').innerHTML = '<option value="">Alle Cluster</option>' + cls.map(c => `<option${c === P.cl ? ' selected' : ''}>${esc(c)}</option>`).join('');
  // Laborbereiche des gewählten Clusters
  const labs = [...new Set(zu.filter(z => zeigt('labor') && z.pl?.laborbereich && (!P.cl || z.pl.cluster === P.cl)).map(z => z.pl.laborbereich))]
    .filter(lab => mitRaum({cl: P.cl, lab})).sort((a, b) => a.localeCompare(b, 'de'));
  if (P.lab && !labs.includes(P.lab)) P.lab = '';
  $('#plLabCtl').classList.toggle('hidden', !zeigt('labor') || !zu.some(z => z.pl?.laborbereich));
  $('#plLab').innerHTML = `<option value="">Alle ${ebenenWort('labor').mehrzahl}</option>` + labs.map(c => `<option${c === P.lab ? ' selected' : ''}>${esc(c)}</option>`).join('');
  // Labore des gewählten Clusters und Laborbereichs, nur, wenn die Personalliste sie nennt
  const imBereich = pl => (!P.cl || pl.cluster === P.cl) && (!P.lab || pl.laborbereich === P.lab);
  const elabs = [...new Set(zu.filter(z => zeigt('elab') && z.pl?.elab && imBereich(z.pl)).map(z => z.pl.elab))]
    .filter(elab => mitRaum({cl: P.cl, lab: P.lab, elab})).sort((a, b) => a.localeCompare(b, 'de'));
  if (P.elab && !elabs.includes(P.elab)) P.elab = '';
  $('#plElabCtl').classList.toggle('hidden', !zeigt('elab') || !zu.some(z => z.pl?.elab));
  $('#plElab').innerHTML = `<option value="">Alle ${ebenenWort('elab').mehrzahl}</option>` + elabs.map(c => `<option${c === P.elab ? ' selected' : ''}>${esc(c)}</option>`).join('');
  // Professuren nur, wenn die Personalliste sie nennt; angeboten werden die der darüber gewählten Einheiten
  const mitProf = zeigt('prof') && zu.some(z => z.pl?.professur);
  const profs = [...new Set(zu.filter(z => mitProf && z.pl?.professur && imBereich(z.pl) && (!P.elab || z.pl.elab === P.elab)).map(z => z.pl.professur))]
    .filter(prof => mitRaum({cl: P.cl, lab: P.lab, elab: P.elab, prof})).sort((a, b) => a.localeCompare(b, 'de'));
  if (mitRaum({cl: P.cl, lab: P.lab, elab: P.elab, prof: OHNE_PROF})) profs.push(OHNE_PROF);
  if (P.prof && (!mitProf || !profs.includes(P.prof))) P.prof = '';
  $('#plProfCtl').classList.toggle('hidden', !mitProf);
  $('#plProf').innerHTML = '<option value="">Alle Professuren</option>' + profs.map(c => `<option${c === P.prof ? ' selected' : ''}>${esc(c)}</option>`).join('');
  if (P.wahl && !zu.some(z => z.id === P.wahl)) P.wahl = null;
  $('#plKpis').innerHTML = [['Änderungen', ch.length, ''], ['freie Arbeitsplätze geplant', sumBy(bel, b => b.frei), `bisher ${nf0.format(sumBy(bel, b => b.raum.frei))}`],
    ['überzählig belegt geplant', sumBy(bel, b => b.ueber), `bisher ${nf0.format(sumBy(bel, b => b.raum.ueber))}`], ['Personen ohne Raum', zu.filter(z => z.nach == null).length, '']]
    .map(([l, v, d]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${nf0.format(v)}</div><div class="d">${d}</div></div>`).join('');

  // Personen: ohne Raum zuerst
  const pl = sortiere('personen', PERSONEN, zu.filter(z => imFilter(P, z) && passt(P.person, name(z), label(z.nach), zeigt('oe') ? z.oe : '')).sort((a, b) => (a.nach != null) - (b.nach != null) || name(a).localeCompare(name(b), 'de')));
  $('#plPersKopf').innerHTML = PERSONEN.map(c => `<span ${sortAttr('personen', c.id)} role="button" title="Nach ${c.t} sortieren">${c.t}</span>`).join('');
  const box = $('#plPersonen'), oben = box.scrollTop;
  box.innerHTML = pl.length ? pl.map(z => `<button class="plp${z.id === P.wahl ? ' on' : ''}" draggable="true" data-plp="${esc(z.id)}" aria-pressed="${z.id === P.wahl}"><span>${esc(name(z))}${z.stelle ? ` <small>ab ${datumText(z.ab)}</small>` : ''}</span><span class="${z.nach == null ? 'sev-W' : 'note'}">${esc(label(z.nach))}${!z.stelle && z.nach !== z.von || z.stelle?.raum !== undefined ? ' ●' : ''}</span></button>`).join('') : '<p class="note">Keine Person gefunden.</p>';
  box.scrollTop = oben;

  const w = zu.find(z => z.id === P.wahl);
  $('#plWahl').innerHTML = w ? `<b>${esc(name(w))}</b> (${esc(label(w.nach))}) ist gewählt${w.stelle ? `, Beginn ${datumText(w.ab)}` : ''}. Klicke rechts auf einen freien Platz. ` +
    (w.nach != null ? `<button data-plraus="${esc(w.id)}">Aus dem Raum nehmen</button> ` : '') + '<button data-plp="">Auswahl aufheben</button>'
    : 'Person anklicken und dann einen freien Platz wählen, oder die Person in einen Raum ziehen.';

  $('#plGeb').innerHTML = '<option value="">Alle Gebäude</option>' + gebs.map(g => `<option${g === P.geb ? ' selected' : ''}>${esc(g)}</option>`).join('');
  const rl = bel.filter(b => (!P.geb || b.raum.geb === P.geb) && raumImFilter(P, b) && (!P.nurFrei || b.frei > 0 || b.zu || b.ab) && passt(P.raum, b.raum.label, b.raum.key, b.raum.name, einheitenText(b.raum), ...b.personen.map(name)));
  $('#plAnzahl').textContent = `${nf0.format(rl.length)} Räume`;
  $('#plRaeume').innerHTML = rl.length ? rl.map(b => {
    const r = b.raum, unbekannt = Math.max(0, b.belegt - b.personen.length);
    return `<div class="plraum${b.ueber ? ' ueber' : ''}" data-plraum="${esc(r.key)}"><div class="plkopf"><b>${esc(r.label)}</b><span>${b.belegt} von ${r.soll}</span></div>` +
      `<div class="note">${esc(r.name || nutzungById(r.nutzung).name)}${r.flaeche == null ? '' : ', ' + nf2.format(r.flaeche) + ' m²'}</div><div class="plaetze">` +
      b.personen.map(p => `<button class="platz${p.nach !== p.von ? ' neu' : ''}${p.id === P.wahl ? ' on' : ''}" draggable="true" data-plp="${esc(p.id)}">${esc(name(p))}</button>`).join('') +
      '<span class="platz unb">belegt, Person nicht genannt</span>'.repeat(unbekannt) +
      `<button class="platz leer" data-plziel="${esc(r.key)}"${w ? '' : ' disabled'}>frei</button>`.repeat(b.frei) +
      (b.frei || !w ? '' : `<button class="platz leer" data-plziel="${esc(r.key)}">zusätzlich (überbelegt)</button>`) +
      `</div>${b.ueber ? `<div class="sev-W">⚠ ${b.ueber} über dem Soll</div>` : ''}</div>`;
  }).join('') : '<p class="note">Kein Raum passt zur Auswahl.</p>';

  $('#plListe').innerHTML = ch.length ? tabelle(ch, true) : '<p class="note">Noch keine Änderungen geplant.</p>';
  $('#plStellenKarte').classList.toggle('hidden', !st.length);
  $('#plStellen').innerHTML = st.length ? stellenTabelle(st, true) : '';
  ['#plExcel', '#plPdf'].forEach(s => { $(s).disabled = !ch.length && !st.length; });
  $('#plReset').disabled = !ch.length && !st.some(z => z.stelle.raum !== undefined);
  renderPlanBadge();
  $('#plBericht').innerHTML = `<h1>Raumplanung Fakultät IuI</h1><p>Geplante Änderungen, Stand ${new Date().toLocaleDateString('de-DE')}<br>Grundlage: ${esc(S.raw.dateien.join(', '))}${S.demo ? ' (fiktive Demodaten)' : ''}</p>` +
    `<h2>Änderungen (${ch.length})</h2>${tabelle(ch, false)}${st.length ? `<h2>Geplante Stellen (${st.length})</h2>${stellenTabelle(st, false)}` : ''}<h2>Betroffene Räume</h2><table><thead><tr><th>Raum</th><th class="n">Soll</th><th class="n">belegt bisher</th><th class="n">belegt geplant</th><th class="n">frei geplant</th><th>Personen geplant</th></tr></thead><tbody>` +
    betroffen().map(b => `<tr><td class="nw">${esc(b.raum.label)}</td><td class="n">${b.raum.soll}</td><td class="n">${b.raum.belegt}</td><td class="n">${b.belegt}${b.ueber ? ` (${b.ueber} über Soll)` : ''}</td><td class="n">${b.frei}</td><td>${esc(b.personen.map(name).join('; '))}</td></tr>`).join('') + '</tbody></table>';
}
const tabelle = (ch, mitKnopf) => tabelleHtml('aenderungen', [
  {id: 'art', t: 'Art', w: z => z.art}, {id: 'name', t: 'Person', w: name}, ...(zeigt('oe') ? [{id: 'oe', t: 'SAP-OE', w: z => z.oe, ...(mitKnopf ? {z: oeLink} : {})}] : []),
  {id: 'von', t: 'von', nw: true, w: z => rangVon(z.von), z: z => z.von == null ? '–' : esc(label(z.von))}, {id: 'nach', t: 'nach', nw: true, w: z => rangVon(z.nach), z: z => esc(label(z.nach))},
  ...(mitKnopf ? [{id: 'weg', t: '', n: true, z: z => `<button data-plundo="${esc(z.id)}">Zurücknehmen</button>`}] : [])
], ch);
const stellenTabelle = (st, mitKnopf) => tabelleHtml('planstellen', [
  {id: 'name', t: 'Stelle', w: name}, {id: 'kreis', t: 'Mitarbeiterkreis', w: z => z.pl.kreis, ...(mitKnopf ? {z: z => kreisZelle(z.pl)} : {})}, ...(zeigt('oe') ? [{id: 'oe', t: 'SAP-OE', w: z => z.oe, ...(mitKnopf ? {z: oeLink} : {})}] : []),
  {id: 'ab', t: 'Beginn', nw: true, w: z => z.ab, z: z => datumText(z.ab)}, {id: 'bis', t: 'Ende', nw: true, w: z => z.pl.bis ?? Infinity, z: z => z.pl.bis == null ? 'unbefristet' : datumText(z.pl.bis)},
  {id: 'raum', t: 'Raum', nw: true, w: z => rangVon(z.nach), z: z => z.nach == null ? '<span class="sev-W">ohne Raum</span>' : esc(label(z.nach))},
  ...(mitKnopf ? [{id: 'weg', t: '', n: true, z: z => `<button data-plp="${esc(z.id)}">Raum wählen</button>${z.stelle.raum !== undefined ? ` <button data-plundo="${esc(z.id)}">Zurücksetzen</button>` : ''}`}] : [])
], st);
