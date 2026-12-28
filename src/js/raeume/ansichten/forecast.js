// Ansicht „Forecast“: frei werdende Arbeitsplätze und Räume bis zu einem Zieldatum
import {$, datumText, esc, isoText, nf0, qm, semesterBeginn, semesterEnde, semesterName, semesterNr, sumBy, toCsv} from '../../kern/util.js';
import {S} from '../../kern/state.js';
import {zeigt} from '../../kern/ebenen.js';
import {sortiere, tabelleHtml} from '../../kern/liste.js';
import {pebenen, vollName} from '../../kern/personal.js';
import {ebenenWort, typWort} from '../../kern/typ.js';
import {raumRang} from '../model.js';
import {belegungAm, freiwerdend, ohneRaum} from '../forecast.js';
import {aenderungen, planPerson, planStellen, raeumeMitPlan, zuordnungen} from '../plan.js';
import {kreisLink} from '../../personal/ansichten/oe-fenster.js';
import {planAktiv, SPLAN} from '../../personal/plan/scenario.js';

const SEMESTER = 20;
const raumZelle = r => `<b>${esc(r.label)}</b>`;
/** SAP-OE als Link: ein Klick zeigt alle Personen der SAP-OE im Fenster (wie in Betreuung & WiMi) */
export const oeZelle = pl => pl?.oe ? `<a href="#" data-fcoe="${encodeURIComponent((pl.cluster || '(ohne Cluster)') + '\u0000' + pl.oe)}" title="Personen der SAP-OE anzeigen">${esc(pl.oe)}</a>` : esc(pl?.oe || '');
/** Laborbereich als Link: ein Klick zeigt alle Personen des Laborbereichs im Fenster */
const labZelle = pl => pl?.laborbereich ? `<a href="#" data-fclab="${encodeURIComponent((pl.cluster || '(ohne Cluster)') + '\u0000' + pl.laborbereich)}" title="Personen ${typWort('labor', pl.laborbereich).genitiv} anzeigen">${esc(pl.laborbereich)}</a>` : esc(pl?.laborbereich || '');
/** Labor als Link: ein Klick zeigt alle Personen des Labors im Fenster */
const elabZelle = pl => pl?.elab ? `<a href="#" data-fcelab="${encodeURIComponent((pl.cluster || '(ohne Cluster)') + '\u0000' + pl.elab)}" title="Personen ${typWort('elab', pl.elab).genitiv} anzeigen">${esc(pl.elab)}</a>` : '';
/** Professur als Link: ein Klick zeigt alle Personen der Professur im Fenster */
const profZelle = pl => pl?.professur ? `<a href="#" data-fcprof="${encodeURIComponent((pl.cluster || '(ohne Cluster)') + '\u0000' + pl.professur)}" title="Personen der Professur anzeigen">${esc(pl.professur)}</a>` : esc(pl?.professur || '');
/** Mitarbeiterkreis als Link: alle Personen des Mitarbeiterkreises im Cluster */
export const kreisZelle = pl => pl?.kreis ? kreisLink(pl.cluster || '(ohne Cluster)', pl.kreis, S.heute) : esc(pl?.kreis || '');
/** Zuordnung (Person oder Stelle): Link nur, wenn sie in der Personalliste steht; neue Personen der Raumplanung bleiben Text */
export const oeLink = z => z.pl && z.pl.oe === z.oe ? oeZelle(z.pl) : esc(z.oe);
const STELLE = {true: 'entfällt', false: 'voraussichtlich nachbesetzt'};
const stelleText = e => e.pl.nachAb != null ? `Nachbesetzung geplant ab ${datumText(e.pl.nachAb)}` : STELLE[e.pl.entfaellt];
const FC_SPALTEN = [
  {id: 'ab', t: 'frei ab', nw: true, w: e => e.ab, z: e => datumText(e.ab) + (e.schon ? ' <span class="pill sev-W">abgelaufen</span>' : '')},
  {id: 'raum', t: 'Raum', nw: true, w: e => raumRang(e.r), z: e => raumZelle(e.r)}, {id: 'person', t: 'Person', w: e => vollName(e.p)}, {id: 'kreis', t: 'Mitarbeiterkreis', w: e => e.pl.kreis, z: e => kreisZelle(e.pl)},
  {id: 'lab', get t() { return ebenenWort('labor').name; }, w: e => e.pl.laborbereich, z: e => labZelle(e.pl)}, {id: 'elab', get t() { return ebenenWort('elab').name; }, w: e => e.pl.elab, z: e => elabZelle(e.pl)}, {id: 'oe', t: 'SAP-OE', w: e => e.pl.oe, z: e => oeZelle(e.pl)}, {id: 'prof', t: 'Professur', w: e => e.pl.professur, z: e => profZelle(e.pl)}, {id: 'grund', t: 'Grund', w: e => e.pl.grund}, {id: 'stelle', t: 'Stelle', w: stelleText},
  {id: 'danach', t: 'dann frei im Raum', n: true, w: e => e.danach, z: e => e.danach == null ? '–' : `${e.danach} von ${e.r.soll}${e.leer ? ' <span class="pill">Raum leer</span>' : ''}`}
];
/** Labor und Professur nur, wenn die Personalliste sie ausdrücklich nennt */
const mitElab = () => pebenen(S.personal).some(e => e.id === 'elab');
const mitProf = () => pebenen(S.personal).some(e => e.id === 'professur');
/* Filter „Professur“: leer = alle, OHNE_PROF = Personen und Stellen ohne Professur */
export const OHNE_PROF = '(ohne Professur)';
export const passtProf = (wahl, v) => !wahl || (wahl === OHNE_PROF ? !v : v === wahl);
const mitLab = () => zeigt('labor'), mitOe = () => zeigt('oe');
const fcSpalten = () => FC_SPALTEN.filter(c => ({prof: mitProf, elab: mitElab, lab: mitLab, oe: mitOe})[c.id]?.() ?? true);
const passtFc = (e, f) => (!f.geb || e.r.geb === f.geb) && (!f.cl || e.pl.cluster === f.cl) && (!f.lab || e.pl.laborbereich === f.lab) && (!f.elab || e.pl.elab === f.elab) && passtProf(f.prof, e.pl.professur) && (!f.grund || e.pl.grund === f.grund) && (!f.stelle || String(e.pl.entfaellt) === f.stelle);
export const forecastListe = () => freiwerdend(raeumeMitPlan(), S.heute).filter(e => passtFc(e, S.fc));

const raum = key => S.raeume.find(r => r.key === key), geb = key => raum(key)?.geb;
/** Zahl der Räume, die einer Person der Personalliste nach der Planung bleiben */
const planRaeume = pl => zuordnungen().filter(z => z.pl === pl && z.nach != null).length;

export function renderForecast() {
  const da = !!S.personal;
  $('#fcInhalt').classList.toggle('hidden', !da);
  $('#fcLeer').classList.toggle('hidden', da);
  if (!da) return;
  if (!mitProf()) S.fc.prof = '';
  if (!mitElab()) S.fc.elab = '';
  if (!mitLab()) S.fc.lab = '';
  // Laborbereiche und Professuren richten sich nach dem gewählten Cluster; eine nicht mehr passende Wahl entfällt
  // Cluster nur mit mindestens einem Raum mit Arbeitsplatzangabe (im gewählten Gebäude), den er heute oder geplant nutzt –
  // nur solche Räume zählen die Kennzahlen, sonst bliebe die Auswahl leer
  const imGeb = raeumeMitPlan().filter(r => !S.fc.geb || r.geb === S.fc.geb);
  const nutzt = (r, f) => [...r.personen, ...(r.ist?.personen || []), ...(r.zugang || [])].some(p => p.pl && f(p.pl));
  const clusterMitRaum = [...new Set(S.personal.map(p => p.cluster))].filter(c => c && imGeb.some(r => r.soll != null && nutzt(r, pl => pl.cluster === c)));
  if (S.fc.cl && !clusterMitRaum.includes(S.fc.cl)) S.fc.cl = '';
  // ebenso Laborbereiche, Labore und Professuren, jeweils innerhalb der darüber gewählten Einheiten
  const hatRaum = f => imGeb.some(r => r.soll != null && nutzt(r, pl => (!S.fc.cl || pl.cluster === S.fc.cl) && f(pl)));
  const imCluster = S.personal.filter(p => !S.fc.cl || p.cluster === S.fc.cl);
  const labMitRaum = [...new Set(imCluster.map(p => p.laborbereich))].filter(l => l && hatRaum(pl => pl.laborbereich === l));
  if (S.fc.lab && !labMitRaum.includes(S.fc.lab)) S.fc.lab = '';
  const imBereich = pl => !S.fc.lab || pl.laborbereich === S.fc.lab;
  const elabMitRaum = [...new Set(imCluster.filter(imBereich).map(p => p.elab))].filter(l => l && hatRaum(pl => imBereich(pl) && pl.elab === l));
  if (S.fc.elab && !elabMitRaum.includes(S.fc.elab)) S.fc.elab = '';
  const imLab = pl => imBereich(pl) && (!S.fc.elab || pl.elab === S.fc.elab);
  const profMitRaum = [...new Set(imCluster.filter(imLab).map(p => p.professur))].filter(v => v && hatRaum(pl => imLab(pl) && pl.professur === v));
  if (hatRaum(pl => imLab(pl) && !pl.professur)) profMitRaum.push(OHNE_PROF);
  if (S.fc.prof && !profMitRaum.includes(S.fc.prof)) S.fc.prof = '';
  const F = S.fc, alle = forecastListe(), bis = alle.filter(e => e.ab <= F.ziel), jetzt = semesterNr(S.heute);
  const plan = planAktiv(), raeume = imGeb, bel = belegungAm(raeume, freiwerdend(raeume, S.heute), F.ziel), betroffen = new Set(bis.map(e => e.r.key));
  const zugaenge = plan ? [...planStellen(), ...aenderungen()].filter(z => z.nach != null && (z.ab == null || z.ab <= F.ziel) && (!F.geb || geb(z.nach) === F.geb) && (!F.cl || z.pl?.cluster === F.cl) && (!F.lab || z.pl?.laborbereich === F.lab) && (!F.elab || z.pl?.elab === F.elab) && passtProf(F.prof, z.pl?.professur)) : [];
  zugaenge.forEach(z => { betroffen.add(z.nach); if (z.von != null) betroffen.add(z.von); });
  const anzahl = plan ? SPLAN.items.length + aenderungen().length : 0;
  $('#fcPlan').classList.toggle('hidden', !plan);
  $('#fcPlan').innerHTML = plan ? `<b>Planung „${esc(SPLAN.name)}“ eingerechnet</b> (${nf0.format(anzahl)} ${anzahl === 1 ? 'Maßnahme' : 'Maßnahmen'}). Umzüge haben kein Datum und gelten hier als vollzogen. Der Schalter PLAN oben zeigt wieder nur die eingelesenen Daten.` : '';
  const wahl = (f, titel, leerText, werte) => `<label class="ctl">${titel} <select data-fcwahl="${f}"><option value="">${leerText}</option>${werte.map(([v, t]) => `<option value="${esc(v)}"${v === F[f] ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const eindeutig = l => [...new Set(l)].filter(Boolean).sort((a, b) => a.localeCompare(b, 'de')).map(v => [v, v]);
  const sem = Array.from({length: SEMESTER}, (_, i) => jetzt + i);
  $('#fcFilter').innerHTML = `<label class="ctl">bis Ende <select data-fcsem>${sem.some(i => semesterEnde(i) === F.ziel) ? '' : '<option value="">eigenes Datum</option>'}${sem.map(i => `<option value="${semesterEnde(i)}"${semesterEnde(i) === F.ziel ? ' selected' : ''}>${semesterName(i)}</option>`).join('')}</select></label>` +
    `<label class="ctl">oder Datum <input type="date" data-fcziel value="${isoText(F.ziel)}" min="${isoText(S.heute)}"></label>` +
    wahl('geb', 'Gebäude', 'Alle', eindeutig(S.raeume.filter(r => r.personen.length).map(r => r.geb))) + wahl('cl', 'Cluster', 'Alle', eindeutig(clusterMitRaum)) + (mitLab() ? wahl('lab', ebenenWort('labor').name, 'Alle', eindeutig(labMitRaum)) : '') + (mitElab() ? wahl('elab', ebenenWort('elab').name, 'Alle', eindeutig(elabMitRaum)) : '') +
    (mitProf() ? wahl('prof', 'Professur', 'Alle', [...eindeutig(profMitRaum.filter(v => v !== OHNE_PROF)), ...(profMitRaum.includes(OHNE_PROF) ? [[OHNE_PROF, OHNE_PROF]] : [])]) : '') +
    wahl('grund', 'Grund', 'Alle', [['Vertragsende', 'Vertragsende'], ['Ruhestand', 'Ruhestand']]) + wahl('stelle', 'Stelle', 'Alle', [['true', STELLE.true], ['false', STELLE.false]]);

  // Mit Cluster, Laborbereich oder Professur zählen die Kennzahlen nur die Räume, die die Auswahl heute oder geplant nutzt (keine leeren Räume)
  const eng = F.cl || F.lab || F.elab || F.prof, auswahl = F.prof ? 'der Professur' : F.elab ? typWort('elab', F.elab).genitiv : F.lab ? typWort('labor', F.lab).genitiv : 'des Clusters';
  const passtK = pl => (!F.cl || pl.cluster === F.cl) && (!F.lab || pl.laborbereich === F.lab) && (!F.elab || pl.elab === F.elab) && passtProf(F.prof, pl.professur);
  const auswahlRaum = r => nutzt(r, passtK);
  const belK = eng ? bel.filter(b => auswahlRaum(b.r)) : bel, raeumeK = eng ? raeume.filter(auswahlRaum) : raeume;
  const mitPlatz = bis.filter(e => e.r.soll != null), leerNeu = bel.filter(b => b.leerDann && !b.leerHeute && betroffen.has(b.r.key));
  const unbekannt = raeumeK.flatMap(r => r.personen).filter(p => !p.pl || p.pl.bis == null).length;
  $('#fcKpis').innerHTML = [['Arbeitsplätze frei heute', sumBy(belK, b => b.freiHeute), eng ? `in den ${nf0.format(belK.length)} Räumen ${auswahl}` : ''],
    ['werden bis dahin verlassen', mitPlatz.length, `davon ${nf0.format(mitPlatz.filter(e => e.pl.entfaellt).length)} ohne Nachbesetzung`],
    [`frei am ${datumText(F.ziel)}`, sumBy(belK, b => b.freiDann), (eng ? `Räume ${auswahl}, ` : F.grund || F.stelle ? 'alle Einheiten, ' : '') + (plan ? 'mit eingerechneter Planung' : 'wenn niemand nachrückt')], ['Räume werden ganz leer', leerNeu.length, leerNeu.slice(0, 6).map(b => esc(b.r.label)).join(', ') + (leerNeu.length > 6 ? ' …' : '')],
    ['Raumnutzungen ohne bekanntes Ende', unbekannt, 'nicht im Forecast enthalten']]
    .map(([l, v, d]) => `<div class="kpi"><div class="l">${l}</div><div class="v">${nf0.format(v)}</div><div class="d">${d}</div></div>`).join('');

  // Verlauf je Semester; abgelaufene Verträge zählen zum laufenden Semester
  const jeSem = sem.map(i => { const l = alle.filter(e => Math.max(semesterNr(e.ab), jetzt) === i); return {i, l, weg: l.filter(e => e.pl.entfaellt).length}; }), max = Math.max(1, ...jeSem.map(x => x.l.length));
  $('#fcVerlauf').innerHTML = jeSem.map(({i, l, weg}) => `<div class="bz sem${semesterBeginn(i) > F.ziel ? ' spaeter' : ''}"><b>${semesterName(i)}</b><div class="bahn"><div class="stapel" style="width:${l.length / max * 100}%" data-tip="${esc(`${semesterName(i)}\n${weg} ohne Nachbesetzung\n${l.length - weg} voraussichtlich nachbesetzt`)}">` +
    `${weg ? `<i style="flex:${weg} 1 0;background:var(--s1)"></i>` : ''}${l.length - weg ? `<i style="flex:${l.length - weg} 1 0;background:var(--s0)"></i>` : ''}</div></div><span>${l.length || '–'}</span></div>`).join('');

  $('#fcCount').textContent = `${nf0.format(bis.length)} Einträge bis ${datumText(F.ziel)}`;
  $('#fcListe').innerHTML = bis.length ? tabelleHtml('fcListe', fcSpalten(), bis, {zeile: e => `class="click" data-raum="${esc(e.r.key)}" tabindex="0"`}) : '<p class="note">Bis zu diesem Datum wird nach den vorliegenden Daten nichts frei.</p>';
  const rl = bel.filter(b => betroffen.has(b.r.key));
  $('#fcRaeume').innerHTML = rl.length ? tabelleHtml('fcRaeume', [{id: 'raum', t: 'Raum', nw: true, w: b => raumRang(b.r), z: b => raumZelle(b.r)}, {id: 'bez', t: 'Bezeichnung', w: b => b.r.name},
    {id: 'flaeche', t: 'Fläche', n: true, w: b => b.r.flaeche, z: b => qm(b.r.flaeche)}, {id: 'soll', t: 'Arbeitsplätze', n: true, w: b => b.r.soll}, {id: 'heute', t: 'belegt heute', n: true, w: b => b.heute},
    {id: 'dann', t: 'belegt dann', n: true, w: b => b.dann}, {id: 'frei', t: 'frei dann', n: true, w: b => b.freiDann, z: b => `${b.freiDann}${b.leerDann ? ' <span class="pill">Raum leer</span>' : ''}`}], rl, {zeile: b => `class="click" data-raum="${esc(b.r.key)}" tabindex="0"`})
    : '<p class="note">Keine Räume mit Arbeitsplatzangabe betroffen.</p>';

  $('#fcZugangKarte').classList.toggle('hidden', !zugaenge.length);
  $('#fcZugang').innerHTML = zugaenge.length ? tabelleHtml('fcZugang', [{id: 'ab', t: 'ab', nw: true, w: z => z.ab ?? 0, z: z => z.ab == null ? 'ohne Datum' : datumText(z.ab)}, {id: 'raum', t: 'Raum', nw: true, w: z => raumRang(raum(z.nach)), z: z => raumZelle(raum(z.nach))},
    {id: 'person', t: 'Person oder Stelle', w: vollName}, {id: 'art', t: 'Art', w: z => z.stelle ? z.stelle.type === 'nach' ? 'Nachbesetzung' : 'Neue Stelle' : z.neu ? 'Neue Person' : `Umzug aus ${raum(z.von)?.label}`}, ...(mitOe() ? [{id: 'oe', t: 'SAP-OE', w: z => z.oe, z: oeLink}] : []),
    {id: 'bis', t: 'bis', nw: true, w: z => (z.stelle ? z.pl : planPerson(z.pl))?.bis, z: z => z.stelle && z.pl.bis == null ? 'unbefristet' : datumText((z.stelle ? z.pl : planPerson(z.pl))?.bis)}], zugaenge, {zeile: z => `class="click" data-raum="${esc(z.nach)}" tabindex="0"`}) : '';

  const ausgezogen = plan ? S.personal.filter(p => p.raeume.length && planRaeume(p) === 0) : [];
  const bedarf = [...planStellen().filter(z => z.nach == null).map(z => ({...z.pl, nachname: z.nachname, vorname: ''})), ...[...ohneRaum(S.personal, S.heute), ...ausgezogen].map(planPerson)].filter(p => (!F.cl || p.cluster === F.cl) && (!F.lab || p.laborbereich === F.lab) && (!F.elab || p.elab === F.elab) && passtProf(F.prof, p.professur));
  $('#fcBedarf').innerHTML = bedarf.length ? tabelleHtml('fcBedarf', [{id: 'person', t: 'Person', w: vollName}, {id: 'kreis', t: 'Mitarbeiterkreis', w: p => p.kreis, z: kreisZelle}, ...(mitLab() ? [{id: 'lab', t: ebenenWort('labor').name, w: p => p.laborbereich, z: labZelle}] : []), ...(mitElab() ? [{id: 'elab', t: ebenenWort('elab').name, w: p => p.elab, z: elabZelle}] : []), ...(mitOe() ? [{id: 'oe', t: 'SAP-OE', w: p => p.oe, z: oeZelle}] : []),
    ...(mitProf() ? [{id: 'prof', t: 'Professur', w: p => p.professur, z: profZelle}] : []),
    {id: 'beginn', t: 'beschäftigt ab', nw: true, w: p => p.beginn > S.heute ? p.beginn : 0, z: p => p.beginn > S.heute ? datumText(p.beginn) : 'bereits beschäftigt'}, {id: 'bis', t: 'bis', nw: true, w: p => p.bis, z: p => datumText(p.bis)}], bedarf)
    : '<p class="note">Alle Personen der Personalliste haben einen Raum.</p>';
}
export const forecastCsv = () => { const p = mitProf() ? e => [e.pl.professur] : () => [], l = mitElab() ? e => [e.pl.elab] : () => [], b = mitLab() ? e => [e.pl.laborbereich] : () => [], o = mitOe() ? e => [e.pl.oe] : () => [];
  return toCsv([['Frei ab', 'Raum', 'Gebäude', 'Nachname', 'Vorname', 'Mitarbeiterkreis', ...(mitLab() ? [ebenenWort('labor').name] : []), ...(mitElab() ? [ebenenWort('elab').name] : []), ...(mitOe() ? ['SAP-OE'] : []), ...(mitProf() ? ['Professur'] : []), 'Grund', 'Stelle', 'Arbeitsplätze im Raum', 'Dann frei', 'Raum leer'],
  ...sortiere('fcListe', FC_SPALTEN, forecastListe().filter(e => e.ab <= S.fc.ziel)).map(e => [datumText(e.ab), e.r.label, e.r.geb, e.p.nachname, e.p.vorname, e.pl.kreis, ...b(e), ...l(e), ...o(e), ...p(e), e.pl.grund, stelleText(e), e.r.soll, e.danach, e.leer ? 'ja' : 'nein'])]); };
