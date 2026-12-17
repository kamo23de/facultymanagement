// Bedienung: Laden, Reiterwechsel, Ereignisse, Start
import {$, $$, download} from './util.js';
import {S} from './state.js';
import {leseDateien} from './parse.js';
import {baueRaeume} from './model.js';
import {pruefe} from './checks.js';
import {checkCsv} from './views/check.js';
import {freiCsv, renderFrei, renderFreiListe} from './views/frei.js';
import {zeigeRaum} from './views/gebaeude.js';
import {renderAll} from './render.js';

const DEMO = '/*DEMO_XLSX_B64*/';

export function showTab(t) {
  S.tab = t;
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  $$('section.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + t));
  renderAll();
  window.scrollTo(0, 0);
}
export function uebernehme(dateien, demo = false) {
  const raw = leseDateien(dateien);
  if (!Object.keys(raw.blaetter).length) throw new Error('Keines der erwarteten Blätter gefunden. Bitte prüfen, ob es die richtige Datei ist.');
  S.raw = raw; S.raeume = baueRaeume(raw); S.issues = pruefe(raw, S.raeume);
  Object.assign(S, {demo, sev: 'all', geb: '', frei: {geb: '', min: 1, suche: ''}});
  $('#frSuche').value = '';
  const fehler = S.issues.filter(i => i.sev === 'E').length;
  $('#errBadge').textContent = fehler || '';
  $('#errBadge').classList.toggle('hidden', !fehler);
  $('#fileInfo').textContent = demo ? '' : raw.dateien.join(' + ');
  $('#demoBadge').classList.toggle('hidden', !demo);
  $('#start').classList.add('hidden');
  $$('[data-loaded]').forEach(e => e.classList.remove('hidden'));
  showTab('check');
}
async function ladeDateien(list) {
  const files = [...list];
  if (!files.length) return;
  $('#loadErr').textContent = '';
  try {
    const dateien = [];
    for (const f of files) dateien.push({name: f.name, data: new Uint8Array(await f.arrayBuffer())});
    uebernehme(dateien);
  } catch (e) { $('#loadErr').textContent = 'Einlesen nicht möglich: ' + e.message; }
  $('#file').value = '';
}
function entladen() {
  Object.assign(S, {raw: null, raeume: [], issues: [], demo: false});
  $$('[data-loaded]').forEach(e => e.classList.add('hidden'));
  $$('section.view').forEach(v => v.classList.remove('on'));
  // Auch die gezeichneten Inhalte entfernen, damit keine Personendaten im Fenster verbleiben
  $$('[data-inhalt]').forEach(e => { e.innerHTML = ''; });
  $('#fileInfo').textContent = '';
  $('#start').classList.remove('hidden');
}

function klick(e) {
  const t = e.target.closest('[data-raum],[data-geb],[data-frgeb],[data-sev],[data-karte],[data-t]');
  if (!t) return;
  const d = t.dataset;
  if (d.raum) zeigeRaum(d.raum);
  else if (d.geb) { S.geb = d.geb; showTab('geb'); }
  else if (d.frgeb) { S.frei.geb = S.frei.geb === d.frgeb ? '' : d.frgeb; renderFrei(); }
  else if (d.sev) { S.sev = d.sev; renderAll(); }
  else if (d.karte) { S.karte = d.karte; $$('#cpSeg button').forEach(b => b.classList.toggle('on', b === t)); renderAll(); }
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
  $('#file').onchange = e => ladeDateien(e.target.files);
  const drop = $('#drop');
  document.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  document.addEventListener('dragleave', () => drop.classList.remove('over'));
  document.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); ladeDateien(e.dataTransfer.files); });
  $('#demo').onclick = () => uebernehme([{name: 'Testdaten_Raumplanung.xlsx', data: Uint8Array.from(atob(DEMO), c => c.charCodeAt(0))}], true);
  $('#reload').onclick = entladen;
  document.addEventListener('click', klick);
  document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[tabindex]')) { e.preventDefault(); klick(e); } });
  document.addEventListener('pointermove', tooltip);
  $('#gbSel').onchange = e => { S.geb = e.target.value; renderAll(); };
  $('#frGeb').onchange = e => { S.frei.geb = e.target.value; renderFreiListe(); };
  $('#frMin').oninput = e => { S.frei.min = Math.max(1, +e.target.value || 1); renderFreiListe(); };
  $('#frSuche').oninput = e => { S.frei.suche = e.target.value; renderFreiListe(); };
  $('#frCsv').onclick = () => download('Freie_Arbeitsplaetze.csv', freiCsv());
  $('#ckCsv').onclick = () => download('Analysebericht_Raumdaten.csv', checkCsv());
  $('#ckPrint').onclick = () => window.print();
  $('#rdClose').onclick = () => $('#raumDlg').close();
}
