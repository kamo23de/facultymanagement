// Teil der Ansicht „Organisation“: Nutzung der Räume nach den Einheiten der Personen (Personalliste)
import {$, datumText, esc, nf0, pct, qm, sumBy} from '../../kern/util.js';
import {S} from '../../kern/state.js';
import {tabelleHtml} from '../../kern/liste.js';
import {pebenen, platzNutzung, vollName} from '../../kern/personal.js';
import {raumRang} from '../model.js';
import {freiwerdend} from '../forecast.js';
import {fensterLink} from '../../personal/ansichten/oe-fenster.js';

const REST = {ohneDaten: 'Person nicht in der Personalliste', ungenannt: 'belegt, Person nicht genannt', frei: 'freie Arbeitsplätze', leer: 'Räume ohne Personen und Arbeitsplätze'};
const einheitVon = (x, ebene) => x.art === 'person' ? x.pl[ebene] || 'ohne Angabe' : REST[x.art];
/** Raum, den sich die Fakultät mit anderen teilt: Als Raumfläche zählt nur ihr Anteil */
/** Link auf das Personenfenster einer Einheit: Laborbereich über alle Cluster (Klick: main.js) oder Cluster */
const nuLink = (ebene, name, html = esc(name)) => ebene === 'cluster' ? fensterLink('cluster', name, name, S.heute, html, 'Personen des Clusters anzeigen')
  : `<a href="#" data-nulab="${esc(name)}" title="Personen des Laborbereichs anzeigen">${html}</a>`;
const NU_LINK = {laborbereich: 'Personen des Laborbereichs', cluster: 'Personen des Clusters'};
const istGeteilt = r => r.flaecheGanz && r.flaeche && r.flaecheGanz - r.flaeche > 0.05;

export function renderNutzung() {
  const N = S.nutz, ebenen = pebenen(S.personal);
  if (!ebenen.some(e => e.id === N.ebene)) Object.assign(N, {ebene: 'laborbereich', wahl: ''});   // Professur ohne Angaben in der Personalliste
  const ebene = ebenen.find(e => e.id === N.ebene), plaetze = platzNutzung(S.raeume), ereignis = freiwerdend(S.raeume, S.heute).filter(e => e.ab <= S.fc.ziel);
  $('#nuSeg').innerHTML = ebenen.map(e => `<button data-nuebene="${e.id}" class="${e.id === N.ebene ? 'on' : ''}">${e.mehrzahl}</button>`).join('');
  // Räume ohne Personen und Arbeitsplätze haben keine Einheit. Sie stehen als eigene Zeile da, damit die Summe den ganzen Bestand ergibt
  const belegt = new Set(plaetze.map(x => x.r)), rest = S.raeume.filter(r => !belegt.has(r)).map(r => ({r, p: null, pl: null, art: 'leer', flaeche: r.flaeche || 0}));
  const m = new Map();
  for (const x of [...plaetze, ...rest]) { const k = einheitVon(x, N.ebene); (m.get(k) || m.set(k, []).get(k)).push(x); }
  const istRest = k => Object.values(REST).includes(k);
  const gs = [...m].map(([name, l]) => ({name, l, rest: istRest(name), personen: new Set(l.filter(x => x.p).map(x => x.pl?.id || vollName(x.p))).size, raeume: new Set(l.map(x => x.r.key)).size, plaetze: l.filter(x => x.art !== 'leer').length, flaeche: sumBy(l, x => x.flaeche),
    frei: istRest(name) ? null : ereignis.filter(e => (e.pl[N.ebene] || 'ohne Angabe') === name).length})).sort((a, b) => a.rest - b.rest || a.name.localeCompare(b.name, 'de'));
  if (N.wahl && !m.has(N.wahl)) N.wahl = '';
  const mit = plaetze.filter(x => x.art === 'person'), gesamt = sumBy(plaetze, x => x.flaeche);
  $('#nuKpis').innerHTML = [[ebene.mehrzahl, gs.filter(g => !g.rest).length, ''], ['Räume mit Einheit', new Set(mit.map(x => x.r.key)).size, `von ${nf0.format(S.raeume.length)} Räumen`], ['Personen mit Raum und Einheit', new Set(mit.map(x => x.pl.id)).size, `von ${nf0.format(S.personal.length)} in der Personalliste`],
    ['Personen nur in der Raumtabelle', S.abgleichP.fehlt.length + S.abgleichP.mehrdeutig.length, 'ohne Einheit und Vertragsdauer']].map(([l, v, d]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${nf0.format(v)}</div><div class="d">${d}</div></div>`).join('') +
    `<div class="kpi"><div class="l">Fläche mit zugeordneter Einheit</div><div class="v">${qm(sumBy(mit, x => x.flaeche))}</div><div class="d">${pct(sumBy(mit, x => x.flaeche), gesamt)} % der Fläche mit Arbeitsplätzen oder Personen</div></div>`;
  const mitLink = name => N.ebene in NU_LINK && name !== 'ohne Angabe';
  const ziel = g => `data-nuwahl="${esc(g.name)}" tabindex="0"`, gross = gs.filter(g => !g.rest && g.flaeche).sort((a, b) => b.flaeche - a.flaeche), max = Math.max(1, ...gross.map(g => g.flaeche));
  $('#nuBars').innerHTML = gross.slice(0, 25).map(g => `<div class="bz breit click${g.name === N.wahl ? ' wahl' : ''}" ${ziel(g)}><b>${esc(g.name)}</b><div class="bahn"><div class="stapel" style="width:${g.flaeche / max * 100}%" data-tip="${esc(`${g.name}\n${qm(g.flaeche)}, ${g.personen} Personen, ${g.raeume} Räume`)}"><i style="flex:1;background:var(--s1)"></i></div></div><span>${qm(g.flaeche)}</span></div>`).join('') +
    (gross.length > 25 ? `<p class="note">Gezeigt sind die 25 größten von ${gross.length}. Die Tabelle enthält alle.</p>` : '');
  $('#nuTable').innerHTML = tabelleHtml('nutzung-' + N.ebene, [{id: 'name', t: ebene.name, w: g => g.name, z: g => g.rest ? `<span class="note">${esc(g.name)}</span>` : mitLink(g.name) ? nuLink(N.ebene, g.name) : esc(g.name)},
    {id: 'personen', t: 'Personen', n: true, w: g => g.personen, z: g => g.personen || '–'}, {id: 'raeume', t: 'Räume', n: true, w: g => g.raeume}, {id: 'plaetze', t: 'Plätze', n: true, w: g => g.plaetze, z: g => g.plaetze || '–'}, {id: 'flaeche', t: 'Fläche', n: true, w: g => g.flaeche, z: g => qm(g.flaeche)},
    {id: 'frei', t: `frei bis ${datumText(S.fc.ziel)}`, n: true, w: g => g.frei, z: g => g.frei ?? '–'}], gs, {zeile: g => `class="click${g.name === N.wahl ? ' wahl' : ''}" ${ziel(g)}`});
  $('#nuListeCard').classList.toggle('hidden', !N.wahl);
  if (!N.wahl) return;
  $('#nuTitel').innerHTML = esc(N.wahl) + (mitLink(N.wahl) ? ` <span class="note">${nuLink(N.ebene, N.wahl, NU_LINK[N.ebene])}</span>` : '');
  $('#nuListe').innerHTML = tabelleHtml('nutzungListe', [{id: 'raum', t: 'Raum', nw: true, w: x => raumRang(x.r), z: x => `<b>${esc(x.r.label)}</b>`}, {id: 'bez', t: 'Bezeichnung', w: x => x.r.name}, {id: 'person', t: 'Person', w: x => x.p ? vollName(x.p) : null},
    {id: 'kreis', t: 'Mitarbeiterkreis', w: x => x.pl?.kreis}, {id: 'bis', t: 'Nutzung bis', nw: true, w: x => x.pl?.bis, z: x => x.pl ? datumText(x.pl.bis) : '–'}, {id: 'flaeche', t: 'Fläche (Anteil)', n: true, w: x => x.flaeche || null, z: x => x.flaeche ? qm(x.flaeche) : '–'},
    {id: 'gesamt', t: 'Gesamtfläche Raum', n: true, w: x => x.r.flaeche, z: x => x.r.flaeche == null ? '–' : qm(x.r.flaeche) + (istGeteilt(x.r) ? `<br><span class="note">Anteil an ${qm(x.r.flaecheGanz)}</span>` : '')},
    {id: 'soll', t: 'Arbeitsplätze vorhanden', n: true, w: x => x.r.soll, z: x => x.r.soll ?? '–'}, {id: 'genutzt', t: 'Arbeitsplätze genutzt', n: true, w: x => x.genutzt, z: x => x.genutzt ?? '–'}],
  m.get(N.wahl), {zeile: x => `class="click" data-raum="${esc(x.r.key)}" tabindex="0"`});
}
