// Bedienung: Laden, Reiterwechsel, Ereignisse, Start
import {$, $$, datum, download, esc, heuteNr, semesterEnde, semesterNr} from './kern/util.js';
import {S} from './kern/state.js';
import {leseDateien} from './kern/parse.js';
import {ausgeblendeteEbenen, EBENEN, ladeEbenen, schalteEbene, zeigt} from './kern/ebenen.js';
import {sortKlick} from './kern/liste.js';
import {lesePersonal, verknuepfe} from './kern/personal.js';
import {BEREICHE, bereicheFuer, bereichVon, reiterFuer} from './kern/bereiche.js';
import {initFeedback} from './kern/feedback.js';
import {ebenenName, ebenenWort} from './kern/typ.js';
import {bilanzZeilen, istIuI} from './raeume/bilanz.js';
import {baueRaeume} from './raeume/model.js';
import {gleicheAb} from './raeume/abgleich.js';
import {personalPaare} from './raeume/personalpruefung.js';
import {pruefe} from './raeume/checks.js';
import {neuePerson, planDatei, planLeeren, planStellen, setzePerson, zuruecknehmen} from './raeume/plan.js';
import {bilanzCsv, zeigeDin} from './raeume/ansichten/bilanz.js';
import {checkCsv} from './raeume/ansichten/check.js';
import {forecastCsv} from './raeume/ansichten/forecast.js';
import {freiCsv, renderFrei, renderFreiListe} from './raeume/ansichten/frei.js';
import {zeigeGebPersonen, zeigeRaum, zeigeRaumPersonen} from './raeume/ansichten/gebaeude.js';
import {zeigeNutzungGross} from './raeume/ansichten/nutzung.js';
import {renderPlan} from './raeume/ansichten/plan.js';
import {PS} from './personal/state.js';
import {showElab, showLab, showOE, showProf} from './personal/ansichten/oe-fenster.js';
import {showPerson} from './personal/ansichten/person.js';
import {entladePersonal, initPersonal, PERSONAL_REITER, uebernehmePersonal} from './personal/bedienung.js';
import {runChecks} from './personal/checks.js';
import {loadPlan, savePlan} from './personal/plan/file.js';
import {planDirty} from './personal/plan/scenario.js';
import {renderAll} from './render.js';

const DEMO = '/*DEMO_XLSX_B64*/';
const DEMO_PERSONAL = '/*DEMO_PERSONAL_B64*/';
const DEMO_BEDARF = '/*DEMO_BEDARF_B64*/';

/** Bereichsleiste: nur Bereiche, für die Daten geladen sind */
export function zeichneBereiche(aktiv = bereichVon(S.tab).id) {
  const fehler = [...(reiterFuer(bereichVon('check'), S.raw).includes('check') ? S.issues : []), ...PS.issues].filter(i => i.sev === 'E').length;
  $('#bereiche').innerHTML = bereicheFuer(S.raw).map(b => `<button data-bereich="${b.id}"${b.id === aktiv ? ' class="on" aria-current="true"' : ''}>${esc(b.name)}${b.id === 'daten' && fehler ? `<span class="badge" title="Fehler in den Daten">${fehler}</span>` : ''}</button>`).join('');
}
export function showTab(t) {
  const b = bereichVon(t), reiter = reiterFuer(b, S.raw);
  S.tab = t; S.zuletzt[b.id] = t;
  zeichneBereiche(b.id);
  $('#tabs').classList.toggle('hidden', reiter.length < 2);   // ein einzelner Reiter braucht keine zweite Leiste
  $$('#tabs button').forEach(x => { x.classList.toggle('on', x.dataset.t === t); x.classList.toggle('hidden', !reiter.includes(x.dataset.t)); });
  $('#wipCtl').classList.toggle('hidden', !!b.wip);   // dort ist alles in Arbeit und immer sichtbar
  $('#psLeiste').classList.toggle('hidden', !PERSONAL_REITER.includes(t));
  $$('section.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + t));
  renderAll();
  window.scrollTo(0, 0);
}
/** Bereich öffnen, mit dem dort zuletzt gezeigten Reiter */
function zeigeBereich(id) { showTab(S.zuletzt[id] || reiterFuer(BEREICHE.find(b => b.id === id), S.raw)[0]); $('#bereiche .on')?.focus({preventScroll: true}); }
/** Neue Dateien zu den geladenen: Was nur andere Blätter enthält, ergänzt sie, sonst ersetzt die neue Datei die alte. */
export function ergaenze(alt, neu) {
  // Eine Personaldatei, die auch Blätter zum Lehrbedarf enthält, bleibt beim Ergänzen einer Lehrbedarfsdatei stehen
  const lies = l => { const r = leseDateien(l), blaetter = Object.keys(r.blaetter); return {blaetter, bedarf: Object.keys(r.bedarf.blaetter)}; }, da = lies(neu);
  const ersetzt = d => { const a = lies([d]); return a.blaetter.length ? a.blaetter.some(x => da.blaetter.includes(x)) : a.bedarf.some(x => da.bedarf.includes(x)); };
  return da.blaetter.length || da.bedarf.length ? [...neu, ...alt.filter(d => !neu.some(n => n.name === d.name) && !ersetzt(d))] : null;
}
/** Datenprüfung und Blattabgleich der geladenen Tabellen */
function pruefeRaumdaten() {
  const {raw, raeume, personal, abgleichP: abgl, heute} = S;
  Object.assign(S, {issues: pruefe(raw, raeume, personal && {personal, abgl, heute}), abgleich: [...gleicheAb(raw, raeume).paare, ...personalPaare(raw, raeume, personal, abgl, heute)]});
}
export function uebernehme(dateien, demo = false) {
  const raw = leseDateien(dateien);
  if (!Object.keys(raw.blaetter).length) throw new Error(Object.keys(raw.bedarf.blaetter).length ? 'Die Tabelle zum Lehrbedarf wird zusammen mit der Personalliste ausgewertet. Bitte beide Dateien auswählen.' : 'Keines der erwarteten Blätter gefunden. Bitte prüfen, ob es die richtige Datei ist.');
  const heute = heuteNr(), raeume = baueRaeume(raw), personal = raw.blaetter.pl ? lesePersonal(raw, heute) : null, abgl = personal && verknuepfe(raeume, personal);
  uebernehmePersonal(personal && dateien.find(d => d.name === raw.blaetter.pl.datei), demo, Object.values(raw.blaetter).map(b => b.blatt), raw.bedarf);
  Object.assign(S, {raw, heute, raeume, personal, abgleichP: abgl, dateien, bilanz: bilanzZeilen(raw)});
  pruefeRaumdaten();
  setzeBezeichnungen(); zeigeEbenenwahl();
  planLeeren();
  Object.assign(S, {demo, zuletzt: {}, sev: 'all', abgl: '', geb: '', frei: {geb: '', min: 1, suche: ''}, nutz: {ebene: 'laborbereich', wahl: ''}, fc: {ziel: semesterEnde(semesterNr(heute) + 3), geb: '', cl: '', lab: '', elab: '', prof: '', grund: '', stelle: ''}, bil: {org: S.bilanz.find(z => istIuI(z.org))?.org || '', geb: '', recht: '', form: '', gruppe: 'geb'}, sort: {}, plan: {wahl: null, person: '', cl: '', lab: '', elab: '', prof: '', geb: '', raum: '', nurFrei: true}});
  ['#frSuche', '#plPerson', '#plRaum'].forEach(s => { $(s).value = ''; });
  $('#plNurFrei').checked = true;
  $('#fileInfo').textContent = demo ? '' : raw.dateien.join(' + ');
  $('#demoBadge').classList.toggle('hidden', !demo);
  $('#start').classList.add('hidden');
  $$('[data-loaded]').forEach(e => e.classList.remove('hidden'));
  showTab('home');
}
/** Abgewählte Organisationsebenen ausblenden (styles.css) und in der Datenprüfung nennen */
function zeigeEbenenwahl() {
  const aus = ausgeblendeteEbenen();
  EBENEN.forEach(e => document.body.classList.toggle('ohne-' + e.id, !zeigt(e.id)));
  $$('.ebenen-hinweis').forEach(p => { p.classList.toggle('hidden', !aus.length); p.textContent = `Auf der Startseite abgewählt und deshalb nicht geprüft: ${aus.map(ebenenName).join(', ')}.`; });
}
/** Bezeichnungen der Ebenen im festen Teil der Seite nach den Typen der Personaldatei */
const setzeBezeichnungen = () => $$('[data-wort]').forEach(e => { e.textContent = ebenenWort(e.dataset.wort).name; });
/** Ebene umschalten: Die Prüfung läuft ohne abgewählte Ebenen neu, die Planung bleibt erhalten */
export function wechsleEbene(id, an) {
  schalteEbene(id, an); zeigeEbenenwahl();
  if (!S.raw) return;
  pruefeRaumdaten();
  if (PS.raw) runChecks();
  zeichneBereiche(); renderAll();
}
/** Vor dem Verwerfen einer Planung nachfragen (sie liegt nur im Arbeitsspeicher) */
const planVerwerfen = () => !planDirty() || confirm('Die Planung wurde nicht gespeichert und geht verloren. Trotzdem fortfahren?');
async function ladeDateien(list) {
  const files = [...list];
  if (!files.length || !planVerwerfen()) return;
  const melde = t => { $('#loadErr').textContent = t; $('#ergErr').textContent = S.raw ? t : ''; };
  melde('');
  try {
    const dateien = [];
    for (const f of files) dateien.push({name: f.name, data: new Uint8Array(await f.arrayBuffer())});
    const alle = S.raw && !S.demo ? ergaenze(S.dateien, dateien) : dateien;
    if (!alle) throw new Error('Keines der erwarteten Blätter gefunden. Die geladenen Daten bleiben unverändert.');
    uebernehme(alle);
  } catch (e) { melde('Einlesen nicht möglich: ' + e.message); }
  $('#file').value = ''; $('#fileErg').value = '';
}
function entladen() {
  if (!planVerwerfen()) return;
  planLeeren(); entladePersonal();
  Object.assign(S, {raw: null, raeume: [], personal: null, abgleichP: null, dateien: [], bilanz: [], abgleich: [], issues: [], demo: false});
  $$('[data-loaded]').forEach(e => e.classList.add('hidden'));
  $$('section.view').forEach(v => v.classList.remove('on'));
  // Auch die gezeichneten Inhalte entfernen, damit keine Personendaten im Fenster verbleiben
  $$('[data-inhalt]').forEach(e => { e.innerHTML = ''; });
  $('#fileInfo').textContent = ''; $('#ergErr').textContent = '';
  $('#start').classList.remove('hidden');
}

/** Person oder Stelle wählen. Beginnt die Stelle erst später, zeigt der Plan die Belegung an ihrem ersten Tag. */
function waehlePerson(id) {
  S.plan.wahl = id && id !== S.plan.wahl ? id : null;
  const ab = planStellen().find(z => z.id === S.plan.wahl)?.ab;
  if (ab > (S.plan.tag ?? S.heute)) S.plan.tag = ab;
  renderPlan();
}
function ordneZu(id, key) {
  if (id && setzePerson(id, key)) S.plan.wahl = null;
  renderPlan();
}
/** Organisation: Einheit wählen; ihre Räume und Personen stehen unter der Tabelle */
function waehleEinheit(name) {
  S.nutz.wahl = name; renderAll();
  if (!name) return;
  $$('#nuTable a').find(a => a.dataset.nuwahl === name)?.focus({preventScroll: true});
  $('#nuListeCard').scrollIntoView({block: 'nearest', behavior: 'smooth'});
}
function klick(e) {
  const t = e.target.closest('[data-bereich],[data-sort],[data-abgl],[data-din],[data-bilgruppe],[data-bilziel],[data-nuebene],[data-nuwahl],[data-nugross],[data-nuzeige],[data-plp],[data-plziel],[data-plraus],[data-plundo],[data-fcoe],[data-fclab],[data-fcelab],[data-fcprof],[data-gebpers],[data-raumpers],[data-raumtab],[data-raum],[data-geb],[data-frgeb],[data-sev],[data-karte],[data-t]');
  if (!t) return;
  const d = t.dataset;
  if (d.sort) { sortKlick(d.sort); renderAll(); $$('[data-sort]').find(x => x.dataset.sort === d.sort && x.offsetParent)?.focus({preventScroll: true}); }
  else if ('abgl' in d) { S.abgl = d.abgl === S.abgl ? '' : d.abgl; S.sev = 'all'; renderAll(); }
  else if ('din' in d) zeigeDin();
  else if (d.bilgruppe) { S.bil.gruppe = d.bilgruppe; renderAll(); }
  else if (d.bilziel) { S.bil[S.bil.gruppe] = S.bil[S.bil.gruppe] === d.bilziel ? '' : d.bilziel; renderAll(); }
  else if (d.nuebene) { S.nutz = {ebene: d.nuebene, wahl: ''}; renderAll(); }
  else if (d.nugross) zeigeNutzungGross(d.nugross);
  else if (d.nuzeige) { $('#nuDlg').close(); waehleEinheit(d.nuzeige); }
  else if (d.nuwahl) { e.preventDefault(); waehleEinheit(S.nutz.wahl === d.nuwahl ? '' : d.nuwahl); }
  else if ('plp' in d) waehlePerson(d.plp);
  else if (d.plziel) ordneZu(S.plan.wahl, d.plziel);
  else if (d.plraus) ordneZu(d.plraus, null);
  else if (d.plundo) { zuruecknehmen(d.plundo); renderPlan(); }
  else if (d.raumpers) { e.preventDefault(); $('#raumDlg').close(); showPerson(+d.raumpers); }   // Person im Raumfenster
  else if (d.raumtab) { $('#raumDlg').close(); zeigeRaumPersonen(d.raumtab); }
  else if ('gebpers' in d) { e.preventDefault(); zeigeGebPersonen(d.gebpers); }
  else if (d.fcprof) { e.preventDefault(); const [c, p] = decodeURIComponent(d.fcprof).split('\u0000'); showProf(c, p, S.heute); }
  else if (d.fcelab) { e.preventDefault(); const [c, l] = decodeURIComponent(d.fcelab).split('\u0000'); showElab(c, l, S.heute); }
  else if (d.fclab) { e.preventDefault(); const [c, l] = decodeURIComponent(d.fclab).split('\u0000'); showLab(c, l, S.heute); }
  else if (d.fcoe) { e.preventDefault(); const [c, oe] = decodeURIComponent(d.fcoe).split('\u0000'); showOE(c, oe, S.heute); }
  else if (d.raum) zeigeRaum(d.raum);
  else if (d.geb) { S.geb = d.geb; showTab('geb'); }
  else if (d.frgeb) { S.frei.geb = S.frei.geb === d.frgeb ? '' : d.frgeb; renderFrei(); }
  else if (d.sev) { S.sev = d.sev; renderAll(); }
  else if (d.karte) { S.karte = d.karte; $$('#cpSeg button').forEach(b => b.classList.toggle('on', b === t)); renderAll(); }
  else if (d.bereich) zeigeBereich(d.bereich);
  else if (d.t) showTab(d.t);
}
function tooltip(e) {
  const t = e.target.closest?.('[data-tip]'), tip = $('#tip');
  tip.classList.toggle('hidden', !t);
  if (!t) return;
  tip.textContent = t.dataset.tip;
  tip.style.left = Math.max(4, Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8)) + 'px';
  tip.style.top = Math.max(4, Math.min(e.clientY + 14, innerHeight - tip.offsetHeight - 8)) + 'px';
}

export function init() {
  initFeedback();
  initPersonal();
  ladeEbenen(); zeigeEbenenwahl();
  $('#stEbenenListe').onchange = e => { const id = e.target.dataset.ebenenwahl; wechsleEbene(id, e.target.checked); $(`[data-ebenenwahl="${id}"]`)?.focus(); };
  $('#file').onchange = e => ladeDateien(e.target.files);
  $('#fileErg').onchange = e => ladeDateien(e.target.files);
  $('#ergaenzen').onclick = () => $('#fileErg').click();
  const drop = $('#drop');
  document.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  document.addEventListener('dragleave', () => drop.classList.remove('over'));
  document.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); ladeDateien(e.dataTransfer.files); });
  $('#demo').onclick = () => uebernehme([['Testdaten_Raumplanung.xlsx', DEMO], ['Testdaten_Personalliste.xlsx', DEMO_PERSONAL], ['Testdaten_Lehrbedarf.xlsx', DEMO_BEDARF]].map(([name, b64]) => ({name, data: Uint8Array.from(atob(b64), c => c.charCodeAt(0))})), true);
  $('#reload').onclick = entladen;
  document.addEventListener('click', klick);
  document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[tabindex]')) { e.preventDefault(); klick(e); } });
  document.addEventListener('pointermove', tooltip);
  $('#gbSel').onchange = e => { S.geb = e.target.value; renderAll(); };
  $('#blFilter').onchange = e => { S.bil[e.target.dataset.bilwahl] = e.target.value; renderAll(); };
  $('#blCsv').onclick = () => download('Flaechenbilanz.csv', bilanzCsv());
  $('#blPrint').onclick = () => window.print();
  $('#frGeb').onchange = e => { S.frei.geb = e.target.value; renderFreiListe(); };
  $('#frMin').oninput = e => { S.frei.min = Math.max(1, +e.target.value || 1); renderFreiListe(); };
  $('#frSuche').oninput = e => { S.frei.suche = e.target.value; renderFreiListe(); };
  $('#frCsv').onclick = () => download('Freie_Arbeitsplaetze.csv', freiCsv());
  $('#fcFilter').onchange = e => {
    const d = e.target.dataset, v = e.target.value;
    if ('fcwahl' in d) S.fc[d.fcwahl] = v;
    else { const n = 'fcsem' in d ? (v ? +v : null) : datum(v); if (n == null || Number.isNaN(n)) return; S.fc.ziel = Math.max(n, S.heute); }
    renderAll();
  };
  $('#fcCsv').onclick = () => download('Forecast_frei_werdende_Arbeitsplaetze.csv', forecastCsv());
  $('#fcPrint').onclick = () => window.print();
  $('#ckCsv').onclick = () => download('Analysebericht_Raumdaten.csv', checkCsv());
  $('#ckPrint').onclick = () => window.print();
  // Planung: Ziehen und Ablegen
  let gezogen = null;
  const ziel = e => gezogen && e.target.closest?.('[data-plraum]');
  document.addEventListener('dragstart', e => { gezogen = e.target.closest?.('[data-plp]')?.dataset.plp || null; if (gezogen) e.dataTransfer.setData('text/plain', ''); });
  document.addEventListener('dragover', e => { const z = ziel(e); $$('.plraum.over').forEach(x => x !== z && x.classList.remove('over')); z?.classList.add('over'); });
  document.addEventListener('drop', e => { const z = ziel(e); if (z) ordneZu(gezogen, z.dataset.plraum); });
  document.addEventListener('dragend', () => { gezogen = null; $$('.plraum.over').forEach(x => x.classList.remove('over')); });
  $('#plPerson').oninput = e => { S.plan.person = e.target.value; renderPlan(); };
  $('#plRaum').oninput = e => { S.plan.raum = e.target.value; renderPlan(); };
  $('#plGeb').onchange = e => { S.plan.geb = e.target.value; renderPlan(); };
  $('#plCl').onchange = e => { S.plan.cl = e.target.value; renderPlan(); };
  $('#plLab').onchange = e => { S.plan.lab = e.target.value; renderPlan(); };
  $('#plElab').onchange = e => { S.plan.elab = e.target.value; renderPlan(); };
  $('#plProf').onchange = e => { S.plan.prof = e.target.value; renderPlan(); };
  $('#plTag').onchange = e => { const n = datum(e.target.value); S.plan.tag = n == null || Number.isNaN(n) ? null : n; renderPlan(); };
  $('#plHeute').onclick = () => { S.plan.tag = null; renderPlan(); };
  $('#rpSave').onclick = savePlan;
  $('#rpLoad').onchange = e => { const f = e.target.files[0]; if (f) /\.json$/i.test(f.name) ? loadPlan(f) : ladeDateien([f]); e.target.value = ''; };
  $('#plNurFrei').onchange = e => { S.plan.nurFrei = e.target.checked; renderPlan(); };
  $('#plNeu').onclick = () => {
    const id = neuePerson($('#plNn').value, $('#plVn').value, $('#plOe').value);
    if (!id) { $('#plNn').focus(); return; }
    ['#plNn', '#plVn', '#plOe'].forEach(s => { $(s).value = ''; });
    S.plan.wahl = id; renderPlan();
  };
  $('#plReset').onclick = () => { if (confirm('Alle Umzüge, neuen Personen und gewählten Räume zurücknehmen? Die Maßnahmen der Stellenplanung bleiben.')) { planLeeren(); renderPlan(); } };
  $('#plExcel').onclick = () => download('IuI_Raumplanung_Plan.xlsx', planDatei(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  $('#plPdf').onclick = () => window.print();
  window.addEventListener('beforeunload', e => { if (S.raw && planDirty()) { e.preventDefault(); e.returnValue = ''; } });
  $('#dinClose').onclick = () => $('#dinDlg').close();
  $('#nuGrossClose').onclick = () => $('#nuDlg').close();
  $('#rdClose').onclick = () => $('#raumDlg').close();
}
