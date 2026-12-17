// Ansicht „Planung“: links Personen, rechts Räume mit Arbeitsplätzen, darunter die Änderungen; dazu der Druckbericht
import {$, esc, nf0, nf2, sumBy} from '../../kern/util.js';
import {S} from '../../kern/state.js';
import {orgText} from '../../kern/org.js';
import {sortAttr, sortiere, tabelleHtml} from '../../kern/liste.js';
import {nutzungById} from '../raum.js';
import {raumRang} from '../model.js';
import {aenderungen, betroffen, planBelegung, zuordnungen} from '../plan.js';

const name = p => [p.nachname, p.vorname].filter(Boolean).join(', ');
const label = key => key == null ? 'ohne Raum' : S.raeume.find(r => r.key === key)?.label || key;
const rangVon = key => raumRang(S.raeume.find(r => r.key === key));
const PERSONEN = [{id: 'name', t: 'Person', w: name}, {id: 'raum', t: 'Raum', w: z => rangVon(z.nach)}];
const passt = (q, ...t) => !q || t.join(' ').toLowerCase().includes(q.trim().toLowerCase());

export function renderPlan() {
  const P = S.plan, bel = [...planBelegung().values()], ch = aenderungen(), zu = zuordnungen();
  if (P.wahl && !zu.some(z => z.id === P.wahl)) P.wahl = null;
  $('#plKpis').innerHTML = [['Änderungen', ch.length, ''], ['freie Arbeitsplätze geplant', sumBy(bel, b => b.frei), `bisher ${nf0.format(sumBy(bel, b => b.raum.frei))}`],
    ['überzählig belegt geplant', sumBy(bel, b => b.ueber), `bisher ${nf0.format(sumBy(bel, b => b.raum.ueber))}`], ['Personen ohne Raum', zu.filter(z => z.nach == null).length, '']]
    .map(([l, v, d]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${nf0.format(v)}</div><div class="d">${d}</div></div>`).join('');

  // Personen: ohne Raum zuerst
  const pl = sortiere('personen', PERSONEN, zu.filter(z => passt(P.person, name(z), label(z.nach), z.oe)).sort((a, b) => (a.nach != null) - (b.nach != null) || name(a).localeCompare(name(b), 'de')));
  $('#plPersKopf').innerHTML = PERSONEN.map(c => `<span ${sortAttr('personen', c.id)} role="button" title="Nach ${c.t} sortieren">${c.t}</span>`).join('');
  const box = $('#plPersonen'), oben = box.scrollTop;
  box.innerHTML = pl.length ? pl.map(z => `<button class="plp${z.id === P.wahl ? ' on' : ''}" draggable="true" data-plp="${esc(z.id)}" aria-pressed="${z.id === P.wahl}"><span>${esc(name(z))}</span><span class="${z.nach == null ? 'sev-W' : 'note'}">${esc(label(z.nach))}${z.nach !== z.von ? ' ●' : ''}</span></button>`).join('') : '<p class="note">Keine Person gefunden.</p>';
  box.scrollTop = oben;

  const w = zu.find(z => z.id === P.wahl);
  $('#plWahl').innerHTML = w ? `<b>${esc(name(w))}</b> (${esc(label(w.nach))}) ist gewählt. Klicke rechts auf einen freien Platz. ` +
    (w.nach != null ? `<button data-plraus="${esc(w.id)}">Aus dem Raum nehmen</button> ` : '') + '<button data-plp="">Auswahl aufheben</button>'
    : 'Person anklicken und dann einen freien Platz wählen, oder die Person in einen Raum ziehen.';

  const gebs = [...new Set(bel.map(b => b.raum.geb))];
  if (P.geb && !gebs.includes(P.geb)) P.geb = '';
  $('#plGeb').innerHTML = '<option value="">Alle Gebäude</option>' + gebs.map(g => `<option${g === P.geb ? ' selected' : ''}>${esc(g)}</option>`).join('');
  const rl = bel.filter(b => (!P.geb || b.raum.geb === P.geb) && (!P.nurFrei || b.frei > 0 || b.zu || b.ab) && passt(P.raum, b.raum.label, b.raum.key, b.raum.name, orgText(b.raum), ...b.personen.map(name)));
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
  ['#plExcel', '#plPdf', '#plReset'].forEach(s => { $(s).disabled = !ch.length; });
  $('#plBericht').innerHTML = `<h1>Raumplanung Fakultät IuI</h1><p>Geplante Änderungen, Stand ${new Date().toLocaleDateString('de-DE')}<br>Grundlage: ${esc(S.raw.dateien.join(', '))}${S.demo ? ' (fiktive Demodaten)' : ''}</p>` +
    `<h2>Änderungen (${ch.length})</h2>${tabelle(ch, false)}<h2>Betroffene Räume</h2><table><thead><tr><th>Raum</th><th class="n">Soll</th><th class="n">belegt bisher</th><th class="n">belegt geplant</th><th class="n">frei geplant</th><th>Personen geplant</th></tr></thead><tbody>` +
    betroffen().map(b => `<tr><td class="nw">${esc(b.raum.label)}</td><td class="n">${b.raum.soll}</td><td class="n">${b.raum.belegt}</td><td class="n">${b.belegt}${b.ueber ? ` (${b.ueber} über Soll)` : ''}</td><td class="n">${b.frei}</td><td>${esc(b.personen.map(name).join('; '))}</td></tr>`).join('') + '</tbody></table>';
}
const tabelle = (ch, mitKnopf) => tabelleHtml('aenderungen', [
  {id: 'art', t: 'Art', w: z => z.art}, {id: 'name', t: 'Person', w: name}, {id: 'oe', t: 'Org-Einheit', w: z => z.oe},
  {id: 'von', t: 'von', nw: true, w: z => rangVon(z.von), z: z => z.von == null ? '–' : esc(label(z.von))}, {id: 'nach', t: 'nach', nw: true, w: z => rangVon(z.nach), z: z => esc(label(z.nach))},
  ...(mitKnopf ? [{id: 'weg', t: '', n: true, z: z => `<button data-plundo="${esc(z.id)}">Zurücknehmen</button>`}] : [])
], ch);
