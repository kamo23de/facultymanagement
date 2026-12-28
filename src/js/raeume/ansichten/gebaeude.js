// Ansicht „Gebäude & Flächen“: Flächen nach Nutzungsart, Räume je Etage, Raumliste
import {$, $$, datumText, esc, nf0, nf2, pct, qm, sumBy} from '../../kern/util.js';
import {S} from '../../kern/state.js';
import {inContract} from '../../kern/vertrag.js';
import {zeigt} from '../../kern/ebenen.js';
import {sortiere, tabelleHtml} from '../../kern/liste.js';
import {gezeigteEbenen, pebenen, raumEinheiten, wortFuer} from '../../kern/personal.js';
import {ebenenWort} from '../../kern/typ.js';
import {etageName, NUTZUNG, nutzungById} from '../raum.js';
import {dinGruppe} from '../bilanz.js';
import {kennzahlen, nachGebaeude, raumRang} from '../model.js';
import {closeOE} from '../../personal/ansichten/oe-fenster.js';
import {showPerson} from '../../personal/ansichten/person.js';

const farbe = id => `var(${nutzungById(id).color})`;
/** Balken mit Flächenanteilen je Nutzungsart; breite = Anteil am größten Gebäude */
export function balken(liste, breite) {
  const ges = sumBy(liste, r => r.flaeche);
  return `<div class="stapel" style="width:${breite}%">` + NUTZUNG.map(n => {
    const l = liste.filter(r => r.nutzung === n.id), f = sumBy(l, r => r.flaeche);
    return f ? `<i style="flex:${f} 1 0;background:${farbe(n.id)}" data-tip="${esc(`${n.name}\n${qm(f)} (${pct(f, ges)} %)\n${l.length} Räume`)}"></i>` : '';
  }).join('') + '</div>';
}

export const nutzungLegende = liste => NUTZUNG.filter(n => liste.some(r => r.nutzung === n.id)).map(n => `<span><i style="background:${farbe(n.id)}"></i>${n.name}</span>`).join('');

export function renderGebaeude() {
  const gs = nachGebaeude(S.raeume);
  if (S.geb && !gs.some(g => g.geb === S.geb)) S.geb = '';
  $('#gbSel').innerHTML = '<option value="">Alle Gebäude</option>' + gs.map(g => `<option${g.geb === S.geb ? ' selected' : ''}>${esc(g.geb)}</option>`).join('');
  const liste = S.geb ? S.raeume.filter(r => r.geb === S.geb) : S.raeume, k = kennzahlen(liste);
  const pk = $('#gbPers'), np = S.geb ? gebPersonen(S.geb).length : 0;
  pk.classList.toggle('hidden', !np); pk.dataset.gebpers = S.geb; pk.textContent = `Personen im Gebäude (${nf0.format(np)})`;
  $('#gbKpis').innerHTML = [['Räume', nf0.format(k.raeume), ''], ['Fläche', k.ohneFlaeche === k.raeume ? '–' : qm(k.flaeche), k.ohneFlaeche ? `${nf0.format(k.ohneFlaeche)} Räume ohne Flächenangabe` : 'alle Räume mit Flächenangabe'],
    ['Büroarbeitsplätze', k.apRaeume ? nf0.format(k.soll) : '–', k.apRaeume ? `in ${nf0.format(k.apRaeume)} Räumen` : 'keine Angaben'], ['davon frei', k.apRaeume ? nf0.format(k.frei) : '–', k.ueber ? `${nf0.format(k.ueber)} überzählig belegt` : '']]
    .map(([l, v, d]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="d">${d}</div></div>`).join('');
  $('#gbHinweis').classList.toggle('hidden', !!S.geb);
  const vorh = NUTZUNG.filter(n => liste.some(r => r.nutzung === n.id));
  $('#gbLegend').innerHTML = nutzungLegende(liste);

  const max = Math.max(1, ...gs.map(g => g.flaeche));
  $('#gbBars').innerHTML = S.geb ? (k.flaeche ? balken(liste, 100) : '')
    : gs.filter(g => g.flaeche).map(g => `<div class="bz click" data-geb="${esc(g.geb)}" tabindex="0"><b>${esc(g.geb)}${gebPersLink(g.geb)}</b><div class="bahn">${balken(g.liste, g.flaeche / max * 100)}</div><span>${qm(g.flaeche)}</span></div>`).join('');
  if (!k.flaeche) $('#gbBars').innerHTML = '<p class="note">Für diese Auswahl sind keine Flächen hinterlegt.</p>';
  $('#gbNutz').innerHTML = tabelleHtml('nutzung', [
    {id: 'name', t: 'Nutzungsart', w: x => x.n.name, z: x => `<i class="sw" style="background:${farbe(x.n.id)}"></i>${x.n.name}`},
    {id: 'raeume', t: 'Räume', n: true, w: x => x.raeume, z: x => nf0.format(x.raeume)},
    {id: 'flaeche', t: 'Fläche', n: true, w: x => x.ohneFlaeche === x.raeume ? null : x.flaeche, z: x => x.ohneFlaeche === x.raeume ? '–' : qm(x.flaeche)},
    {id: 'anteil', t: 'Anteil', n: true, w: x => k.flaeche ? x.flaeche / k.flaeche : null, z: x => k.flaeche ? pct(x.flaeche, k.flaeche) + ' %' : '–'},
    {id: 'ohne', t: 'ohne Fläche', n: true, w: x => x.ohneFlaeche || null}
  ], vorh.map(n => ({n, ...kennzahlen(liste.filter(r => r.nutzung === n.id))})),
  {fuss: `<tr class="tot"><td>Summe</td><td class="n">${nf0.format(k.raeume)}</td><td class="n">${qm(k.flaeche)}</td><td class="n"></td><td class="n">${k.ohneFlaeche || ''}</td></tr>`});

  // Etagen: Kachelbreite wächst mit der Fläche
  $('#gbEtagenCard').classList.toggle('hidden', !S.geb);
  if (S.geb) {
    const etagen = [...new Set(liste.map(r => r.etage))].sort((a, b) => b - a);
    $('#gbEtagen').innerHTML = etagen.map(e => {
      const l = liste.filter(r => r.etage === e);
      return `<div class="etage"><div class="en"><b>${etageName(e)}</b><span>${qm(sumBy(l, r => r.flaeche))}</span></div><div class="kacheln">` + l.map(r =>
        `<button class="kachel${r.flaeche == null ? ' ohne' : ''}" data-raum="${esc(r.key)}" style="--f:${farbe(r.nutzung)};width:${Math.round(Math.min(260, Math.max(62, (r.flaeche || 0) * 1.6)))}px" data-tip="${esc(`${r.label}\n${r.name || 'ohne Bezeichnung'}\n${r.flaeche == null ? 'Fläche unbekannt' : nf2.format(r.flaeche) + ' m²'}${r.soll != null ? `\nArbeitsplätze: ${r.belegt} von ${r.soll} belegt` : ''}`)}">${esc(r.label.slice(3))}</button>`).join('') + '</div></div>';
    }).join('');
  }
  $('#gbList').innerHTML = raumTabelle('gebRaeume', liste);
}

const raumSpalten = () => [
  {id: 'raum', t: 'Raum', nw: true, w: raumRang, z: r => `<b>${esc(r.label)}</b>`},
  {id: 'etage', t: 'Etage', nw: true, w: r => r.etage, z: r => etageName(r.etage)},
  {id: 'name', t: 'Bezeichnung', w: r => r.name},
  {id: 'nutzung', t: 'Nutzungsart', w: r => nutzungById(r.nutzung).name, z: r => `<i class="sw" style="background:${farbe(r.nutzung)}"></i>${nutzungById(r.nutzung).name}`},
  ...(S.personal ? pebenen(S.personal).filter(e => e.id !== 'cluster').map(e => ({id: e.id, t: e.name, w: r => raumEinheiten(r, e.id).join(', ')})) : []),
  {id: 'flaeche', t: 'Fläche', n: true, w: r => r.flaeche, z: r => r.flaeche == null ? '–' : nf2.format(r.flaeche) + ' m²'},
  {id: 'plaetze', t: 'Sitzplätze', n: true, w: r => r.plaetze}, {id: 'soll', t: 'Arbeitsplätze', n: true, w: r => r.soll}, {id: 'belegt', t: 'belegt', n: true, w: r => r.belegt},
  // überbelegte Räume ordnen sich unterhalb von „0 frei“ ein
  {id: 'frei', t: 'frei', n: true, w: r => r.soll == null ? null : r.frei - r.ueber, z: r => `${r.frei ?? ''}${r.ueber ? ` <span class="pill sev-W">+${r.ueber} überbelegt</span>` : ''}`}
];
/** Raumliste; id trennt die Sortierung der einzelnen Ansichten */
export const raumTabelle = (id, liste) => tabelleHtml(id, raumSpalten(), liste, {zeile: r => `class="click" data-raum="${esc(r.key)}" tabindex="0"`});
export const sortiereRaeume = (id, liste) => sortiere(id, raumSpalten(), liste);

/** Personen eines Gebäudes laut Raumtabelle (Ist-Belegung), je Raum einmal, sortiert nach Name */
export const gebPersonen = geb => S.raeume.filter(r => r.geb === geb).flatMap(r => r.personen.map(p => ({p, r})))
  .sort((a, b) => a.p.nachname.localeCompare(b.p.nachname, 'de') || (a.p.vorname || '').localeCompare(b.p.vorname || '', 'de') || raumRang(a.r) - raumRang(b.r));
/** Link „Personen“ zu einem Gebäude (Klick: main.js) */
export const gebPersLink = geb => { const n = gebPersonen(geb).length;
  return n ? ` <a href="#" class="note" data-gebpers="${esc(geb)}" title="${nf0.format(n)} ${n === 1 ? 'Person' : 'Personen'} im Gebäude anzeigen">${nf0.format(n)}</a>` : ''; };
/** Vertrag, den das Personenfenster zeigt: der laufende, sonst der letzte */
const gebVertrag = pl => pl?.vertraege?.length ? (pl.vertraege.find(v => inContract(v, S.heute)) || pl.vertraege[pl.vertraege.length - 1]) : null;
/** Fenster „Personen im Gebäude“ (dasselbe Fenster wie für SAP-OE); ein Klick auf eine Person öffnet ihr Personenfenster */
export const zeigeGebPersonen = geb => ortFenster(`${esc(geb)} <span class="note">· Gebäude</span>`, gebPersonen(geb), true);
/** Dasselbe Fenster für einen Raum (aus dem Raumfenster, Knopf „Als Tabelle“) */
export function zeigeRaumPersonen(key) {
  const r = S.raeume.find(x => x.key === key); if (!r) return;
  ortFenster(`Raum ${esc(r.label)} <span class="note">· ${esc(r.name || nutzungById(r.nutzung).name)}</span>`, gebPersonen(r.geb).filter(x => x.r === r), false);
}
function ortFenster(titel, ps, mitRaum) {
  const raeume = new Set(ps.map(x => x.r.key)).size, ohne = ps.filter(x => !x.p.pl).length;
  const mitLab = zeigt('labor') && ps.some(x => x.p.pl?.laborbereich), mitElab = zeigt('elab') && ps.some(x => x.p.pl?.elab), mitOe = zeigt('oe');
  $('#oeTitle').innerHTML = titel;
  $('#oeSub').textContent = `${ps.length} ${ps.length === 1 ? 'Person' : 'Personen'} laut Raumtabelle${mitRaum ? ` in ${raeume} ${raeume === 1 ? 'Raum' : 'Räumen'}` : ''}` +
    (ohne ? ` · ${ohne} nicht in der Personalliste` : '');
  $('#oeBody').innerHTML = ps.length ? `<table class="kompakt"><tr><th>Name</th>${mitRaum ? '<th>Raum</th>' : ''}<th>Mitarbeiterkreis</th>${mitLab ? `<th>${ebenenWort('labor', ps.map(x => x.p.pl?.laborbereich)).name}</th>` : ''}${mitElab ? `<th>${ebenenWort('elab', ps.map(x => x.p.pl?.elab)).name}</th>` : ''}${mitOe ? '<th>SAP-OE</th>' : ''}<th>bis</th></tr>` +
    ps.map(({p, r}) => { const pl = p.pl, v = gebVertrag(pl);
      return `<tr${v ? ` class="click" data-gebrow="${v.row}" tabindex="0"` : ''}><td>${esc([p.nachname, p.vorname].filter(Boolean).join(', '))}${pl ? '' : ' <span class="pill sev-W">nicht in der Personalliste</span>'}</td>` +
        `${mitRaum ? `<td class="nw">${esc(r.label)}</td>` : ''}<td>${esc(pl?.kreis || '')}</td>${mitLab ? `<td>${esc(pl?.laborbereich || '')}</td>` : ''}${mitElab ? `<td>${esc(pl?.elab || '')}</td>` : ''}${mitOe ? `<td>${esc(pl?.oe || p.oe || '')}</td>` : ''}` +
        `<td>${!pl ? '' : pl.bis == null ? '<span class="note">unbefristet</span>' : datumText(pl.bis)}</td></tr>`; }).join('') + '</table>'
    : '<p class="note">Die Raumtabelle nennt hier keine Personen.</p>';
  $$('#oeBody [data-gebrow]').forEach(el => {
    const auf = () => { closeOE(); showPerson(+el.dataset.gebrow); };
    el.onclick = auf; el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); auf(); } };
  });
  $('#oeToList').classList.add('hidden');   // keine Detailansicht für Gebäude und Räume
  $('#oeOverlay').classList.remove('hidden'); document.body.style.overflow = 'hidden'; $('#oeClose').focus();
}

/** Raumfenster mit allen Angaben und den zugeordneten Personen */
export function zeigeRaum(key) {
  const r = S.raeume.find(x => x.key === key);
  if (!r) return;
  const z = [['Bezeichnung', r.name || '–'], ['Nutzungsart', nutzungById(r.nutzung).name], ['Etage', etageName(r.etage)], ['Fläche', r.flaeche == null ? 'nicht angegeben' : nf2.format(r.flaeche) + ' m²']];
  if (r.fb) {
    if (r.flaecheGanz && r.flaeche && r.flaecheGanz - r.flaeche > 0.05) z.push(['Ganzer Raum', nf2.format(r.flaecheGanz) + ' m², geteilt genutzt']);
    z.push(['Org.-Zuordnung', r.fb.orgs.join(', ')], ['Rechtsverhältnis', r.fb.recht || '–'], ['Nutzung', (r.fb.nutzart || '–') + (r.fb.forschung ? ', drittmittelfinanzierte Forschung' : '')]);
  }
  if (r.din) z.push(['DIN 277', [r.din, dinGruppe(r.din)?.name].filter(Boolean).join(', ')]);
  if (r.plaetze) z.push(['Sitzplätze', r.plaetze]);
  if (r.soll != null) z.push(['Arbeitsplätze', `${r.belegt} von ${r.soll} belegt` + (r.ueber ? `, ${r.ueber} überzählig` : `, ${r.frei} frei`)]);
  for (const e of gezeigteEbenen()) { const l = raumEinheiten(r, e.id); if (l.length) z.push([wortFuer(e, l), l.join(', ')]); }
  if (r.professurFl && zeigt('prof')) z.push(['Professur laut Flächenliste', r.professurFl.join(', ')]);
  $('#rdTitle').textContent = 'Raum ' + r.label;
  $('#rdBody').innerHTML = '<dl>' + z.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('') + '</dl>' + (r.din ? '<p><button data-din>DIN 277 erläutert</button></p>' : '') + '<h3>Zugeordnete Personen</h3>' +
    (r.personen.length ? '<ul>' + r.personen.map(p => { const v = gebVertrag(p.pl), n = esc([p.nachname, p.vorname].filter(Boolean).join(', '));
      return `<li>${v ? `<a href="#" data-raumpers="${v.row}" title="Personenfenster öffnen">${n}</a>` : n}${p.pl ? `<br><span class="note">${esc([p.pl.kreis, ...gezeigteEbenen().filter(e => e.id !== 'cluster').map(e => p.pl[e.id])].filter(Boolean).join(', '))}<br>Nutzung bis: ${p.pl.bis == null ? 'kein Ende bekannt' : datumText(p.pl.bis) + ` (${p.pl.grund})`}</span>` : S.personal ? '<br><span class="note">nicht in der Personalliste</span>' : ''}</li>`; }).join('') + '</ul>' +
      `<p><button data-raumtab="${esc(r.key)}" title="Dieselben Personen als kompakte Tabelle">Als Tabelle</button></p>` : '<p class="note">Keine Personen eingetragen.</p>');
  $('#raumDlg').showModal();
}
