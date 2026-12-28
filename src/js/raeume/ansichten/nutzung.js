// Teil der Ansicht „Organisation“: Nutzung der Räume nach den Einheiten der Personen (Personalliste)
import {$, datumText, esc, nf0, pct, qm, sumBy} from '../../kern/util.js';
import {S} from '../../kern/state.js';
import {zeigt} from '../../kern/ebenen.js';
import {tabelleHtml} from '../../kern/liste.js';
import {pebenen, pfadNote, platzNutzung, vollName, wortFuer} from '../../kern/personal.js';
import {gruppenName} from '../../kern/typ.js';
import {raumRang} from '../model.js';
import {freiwerdend} from '../forecast.js';

const REST = {ohneDaten: 'Person nicht in der Personalliste', ungenannt: 'belegt, Person nicht genannt', frei: 'freie Arbeitsplätze', leer: 'Räume ohne Personen und Arbeitsplätze'};
const einheitVon = (x, ebene) => x.art === 'person' ? x.pl[ebene] || 'ohne Angabe' : REST[x.art];
/** Raum, den sich die Fakultät mit anderen teilt: Als Raumfläche zählt nur ihr Anteil */
const istGeteilt = r => r.flaecheGanz && r.flaeche && r.flaecheGanz - r.flaeche > 0.05;
const personenZahl = l => new Set(l.filter(x => x.p).map(x => x.pl?.id || vollName(x.p))).size;
const raeumeZahl = l => new Set(l.map(x => x.r.key)).size;
/** Einheiten der gezeigten Ebene nach genutzter Fläche, für die Balken in der Tabelle und das Fenster */
let GROSS = [];

export function renderNutzung() {
  const N = S.nutz, ebenen = pebenen(S.personal);
  if (!ebenen.some(e => e.id === N.ebene)) Object.assign(N, {ebene: (ebenen[1] || ebenen[0]).id, wahl: ''});   // abgewählt oder ohne Angaben in der Personalliste
  const ebene = ebenen.find(e => e.id === N.ebene), plaetze = platzNutzung(S.raeume), ereignis = freiwerdend(S.raeume, S.heute).filter(e => e.ab <= S.fc.ziel);
  $('#nuSeg').innerHTML = ebenen.map(e => `<button data-nuebene="${e.id}" class="${e.id === N.ebene ? 'on' : ''}">${e.mehrzahl}</button>`).join('');
  // Labor eingeschaltet und in der Personaldatei vorgesehen, aber bei keiner Person lesbar: Grund nennen statt die Ebene stillschweigend wegzulassen
  const pl = S.raw?.blaetter.pl, ohneLabor = zeigt('elab') && !ebenen.some(e => e.id === 'elab') && !!pl && ('elab' in pl.map || !!pl.einheiten?.labore);
  $('#nuOhneLabor').classList.toggle('hidden', !ohneLabor);
  // Räume ohne Personen und Arbeitsplätze haben keine Einheit. Sie stehen als eigene Zeile da, damit die Summe den ganzen Bestand ergibt
  const belegt = new Set(plaetze.map(x => x.r)), rest = S.raeume.filter(r => !belegt.has(r)).map(r => ({r, p: null, pl: null, art: 'leer', flaeche: r.flaeche || 0}));
  const m = new Map();
  for (const x of [...plaetze, ...rest]) { const k = einheitVon(x, N.ebene); (m.get(k) || m.set(k, []).get(k)).push(x); }
  const drueber = ebenen.slice(0, ebenen.indexOf(ebene)), pfad = l => pfadNote(drueber.map(e => new Set(l.map(x => x.pl?.[e.id]).filter(Boolean))));
  const istRest = k => Object.values(REST).includes(k);
  const gs = [...m].map(([name, l]) => ({name, l, rest: istRest(name), personen: personenZahl(l), raeume: raeumeZahl(l), plaetze: l.filter(x => x.art !== 'leer').length, flaeche: sumBy(l, x => x.flaeche),
    frei: istRest(name) ? null : ereignis.filter(e => (e.pl[N.ebene] || 'ohne Angabe') === name).length})).sort((a, b) => a.rest - b.rest || a.name.localeCompare(b.name, 'de'));
  if (N.wahl && !m.has(N.wahl)) N.wahl = '';
  const mit = plaetze.filter(x => x.art === 'person'), gesamt = sumBy(plaetze, x => x.flaeche);
  $('#nuKpis').innerHTML = [[ebene.mehrzahl, gs.filter(g => !g.rest).length, ''], ['Räume mit Einheit', new Set(mit.map(x => x.r.key)).size, `von ${nf0.format(S.raeume.length)} Räumen`], ['Personen mit Raum und Einheit', new Set(mit.map(x => x.pl.id)).size, `von ${nf0.format(S.personal.length)} in der Personalliste`],
    ['Personen nur in der Raumtabelle', S.abgleichP.fehlt.length + S.abgleichP.mehrdeutig.length, 'ohne Einheit und Vertragsdauer']].map(([l, v, d]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${nf0.format(v)}</div><div class="d">${d}</div></div>`).join('') +
    `<div class="kpi"><div class="l">Fläche mit zugeordneter Einheit</div><div class="v">${qm(sumBy(mit, x => x.flaeche))}</div><div class="d">${pct(sumBy(mit, x => x.flaeche), gesamt)} % der Fläche mit Arbeitsplätzen oder Personen</div></div>`;
  GROSS = gs.filter(g => !g.rest && g.flaeche).sort((a, b) => b.flaeche - a.flaeche);
  // Kompakter Balken je Einheit (Sammelzeilen ohne Balken); ein Klick darauf zeigt alle Balken vergrößert
  const balken = g => GROSS.includes(g) ? `<button class="flbalken" data-nugross="${esc(g.name)}" title="Grafik vergrößern" aria-label="Genutzte Fläche ${esc(g.name)}: Grafik vergrößern"><i style="width:${g.flaeche / GROSS[0].flaeche * 100}%"></i></button>` : '';
  // Summe: Räume und Personen, die in mehreren Zeilen vorkommen, zählen einmal
  const alle = [...plaetze, ...rest];
  $('#nuTable').innerHTML = tabelleHtml('nutzung-' + N.ebene, [{id: 'name', t: ebene.name, w: g => g.name, z: g => `<a href="#"${g.rest ? ' class="note"' : ''} data-nuwahl="${esc(g.name)}" title="Räume und Personen unten anzeigen">${esc(g.name)}</a>${pfad(g.l)}`},
    {id: 'personen', t: 'Personen', n: true, w: g => g.personen, z: g => g.personen ? nf0.format(g.personen) : '–'}, {id: 'raeume', t: 'Räume', n: true, w: g => g.raeume, z: g => nf0.format(g.raeume)}, {id: 'plaetze', t: 'Plätze', n: true, w: g => g.plaetze, z: g => g.plaetze ? nf0.format(g.plaetze) : '–'},
    {id: 'flaeche', t: 'Genutzte Fläche', n: true, w: g => g.flaeche, z: g => `<div class="flzelle">${balken(g)}<span>${qm(g.flaeche)}</span></div>`},
    {id: 'frei', t: `frei bis ${datumText(S.fc.ziel)}`, n: true, w: g => g.frei, z: g => g.frei ?? '–'}], gs, {zeile: g => `class="click${g.name === N.wahl ? ' wahl' : ''}" data-nuwahl="${esc(g.name)}"`,
    fuss: `<tr class="tot"><td>Summe</td>${[nf0.format(personenZahl(alle)), nf0.format(raeumeZahl(alle)), nf0.format(plaetze.length), qm(sumBy(alle, x => x.flaeche)), nf0.format(sumBy(gs, g => g.frei))].map(x => `<td class="n">${x}</td>`).join('')}</tr>`});
  $('#nuListeCard').classList.toggle('hidden', !N.wahl);
  if (!N.wahl) return;
  $('#nuTitel').textContent = ['laborbereich', 'elab'].includes(N.ebene) && !istRest(N.wahl) ? gruppenName(N.ebene, N.wahl) : N.wahl;
  // Dazu die nächstfeinere Ebene und immer das Labor; mehr Spalten passen nicht nebeneinander
  $('#nuListe').innerHTML = tabelleHtml('nutzungListe', [{id: 'raum', t: 'Raum', nw: true, w: x => raumRang(x.r), z: x => `<b>${esc(x.r.label)}</b>`}, {id: 'bez', t: 'Bezeichnung', w: x => x.r.name}, {id: 'person', t: 'Person', w: x => x.p ? vollName(x.p) : null},
    {id: 'kreis', t: 'Mitarbeiterkreis', w: x => x.pl?.kreis},
    ...ebenen.filter((e, i) => e.id !== N.ebene && (e.id === 'elab' || i === ebenen.indexOf(ebene) + 1) && m.get(N.wahl).some(x => x.pl?.[e.id])).map(e => ({id: e.id, t: wortFuer(e, m.get(N.wahl).map(x => x.pl?.[e.id])), w: x => x.pl?.[e.id]})),
    {id: 'bis', t: 'Nutzung bis', nw: true, w: x => x.pl?.bis, z: x => x.pl ? datumText(x.pl.bis) : '–'}, {id: 'flaeche', t: 'Fläche (Anteil)', n: true, w: x => x.flaeche || null, z: x => x.flaeche ? qm(x.flaeche) : '–'},
    {id: 'gesamt', t: 'Gesamtfläche Raum', n: true, w: x => x.r.flaeche, z: x => x.r.flaeche == null ? '–' : qm(x.r.flaeche) + (istGeteilt(x.r) ? `<br><span class="note">Anteil an ${qm(x.r.flaecheGanz)}</span>` : '')},
    {id: 'soll', t: 'Arbeitsplätze vorhanden', n: true, w: x => x.r.soll, z: x => x.r.soll ?? '–'}, {id: 'genutzt', t: 'Arbeitsplätze genutzt', n: true, w: x => x.genutzt, z: x => x.genutzt ?? '–'}],
  m.get(N.wahl), {zeile: x => `class="click" data-raum="${esc(x.r.key)}" tabindex="0"`});
}

/** Fenster „Genutzte Fläche je Einheit“: alle Balken vergrößert, die angeklickte Einheit hervorgehoben */
export function zeigeNutzungGross(name) {
  $('#nuGrossTitel').textContent = `Genutzte Fläche je Einheit: ${pebenen(S.personal).find(e => e.id === S.nutz.ebene).mehrzahl}`;
  $('#nuBars').innerHTML = GROSS.map(g => `<div class="bz breit click${g.name === name ? ' wahl' : ''}" data-nuzeige="${esc(g.name)}" tabindex="0" title="${esc(`${g.personen} Personen, ${g.raeume} Räume`)}"><b>${esc(g.name)}</b><div class="bahn"><div class="stapel" style="width:${g.flaeche / GROSS[0].flaeche * 100}%"><i style="flex:1;background:var(--s1)"></i></div></div><span>${qm(g.flaeche)}</span></div>`).join('');
  $('#nuDlg').showModal();
}
