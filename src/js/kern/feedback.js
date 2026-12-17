// Feedback ohne GitHub-Konto, wie in der Personalplanung: Der Dialog schickt nur seinen eigenen Inhalt an einen kleinen
// Weiterleitungsdienst, der daraus ein Issue in einem privaten Repository anlegt. Dienst: personalplanung/feedback-worker/.
// Die Adresse trägt der Build aus feedback.config.json ein; nur zu ihr erlaubt die Content-Security-Policy eine Verbindung.
import {$, $$, esc, text} from './util.js';
import {S} from './state.js';
import {pnrKey} from './personal.js';

export const FEEDBACK_URL = '/*FEEDBACK_URL*/';
export const feedbackUrl = () => FEEDBACK_URL.startsWith('/*') ? '' : FEEDBACK_URL;
// Alle Anwendungen der Fakultät teilen sich den Dienst; der Betreff zeigt, woher die Rückmeldung kommt
const HERKUNFT = 'Fakultätsmanagement: ';
const FB_ARTEN = ['fehler', 'verbesserung', 'allgemein'];
/** Längen in Zeichen; der Dienst erlaubt für den Betreff einschließlich Herkunft 100 */
export const FB_GRENZEN = {textMin: 10, textMax: 4000, betreff: 100 - HERKUNFT.length, name: 100};
const FB = {art: 'fehler', bestaetigt: false, sendet: false};

/** Technische Angaben ohne Raum- und Personendaten */
function fbKontext() {
  return {view: S.raw ? $('#tabs button.on').childNodes[0].textContent.trim() : 'Startseite', data: !S.raw ? 'keine Daten geladen' : S.demo ? 'Demodaten' : 'eigene Tabellen',
    version: 'Fakultätsmanagement', screen: `${innerWidth} × ${innerHeight}`, browser: navigator.userAgent};
}
/** Inhalt der Anfrage. website = Lockfeld für Bots (bleibt bei Menschen leer) */
export function fbAnfrage({art, betreff = '', beschreibung = '', name = '', website = ''}, kontext = null) {
  const t = beschreibung.trim(), kurz = text(betreff) || text(t).slice(0, 60) + (text(t).length > 60 ? ' …' : '');
  return {category: art, title: HERKUNFT + kurz, text: t, name: name.trim(), website, ...(kontext ? {context: kontext} : {})};
}
/** Prüfung vor dem Senden, mit denselben Grenzen wie im Dienst */
export function fbPruefe({art, betreff = '', beschreibung = '', name = ''}) {
  const e = [], n = beschreibung.trim().length;
  if (!FB_ARTEN.includes(art)) e.push('Bitte eine Kategorie wählen.');
  if (n < FB_GRENZEN.textMin) e.push(`Bitte beschreiben Sie Ihr Anliegen etwas ausführlicher (mindestens ${FB_GRENZEN.textMin} Zeichen).`);
  if (n > FB_GRENZEN.textMax) e.push(`Die Beschreibung ist zu lang (höchstens ${FB_GRENZEN.textMax} Zeichen).`);
  if (text(betreff).length > FB_GRENZEN.betreff) e.push(`Der Betreff ist zu lang (höchstens ${FB_GRENZEN.betreff} Zeichen).`);
  if (name.trim().length > FB_GRENZEN.name) e.push(`Der Name ist zu lang (höchstens ${FB_GRENZEN.name} Zeichen).`);
  return e;
}
/** Wörter im Text, die in den geladenen Tabellen als Name oder Personalnummer stehen. Nur ein Hinweis: „Koch“ kann auch ein gewöhnliches Wort sein. */
export function fbPersonen(inhalt, personen) {
  const namen = new Set(), nummern = new Set(), treffer = new Set();
  for (const p of personen) {
    for (const w of `${p.nachname} ${p.vorname}`.split(/[^\p{L}]+/u)) if (w.length >= 3) namen.add(w.toLowerCase());
    const nr = pnrKey(p.pnr);
    if (nr.length >= 4) nummern.add(nr);
  }
  for (const w of inhalt.split(/[^\p{L}\p{N}]+/u)) if (/^\d+$/.test(w) ? nummern.has(pnrKey(w)) : w && w[0] !== w[0].toLowerCase() && namen.has(w.toLowerCase())) treffer.add(w);
  return [...treffer];
}

const fbEingabe = () => ({art: FB.art, betreff: $('#fbBetreff').value, beschreibung: $('#fbText').value, name: $('#fbName').value, website: $('#fbWebsite').value});
const fbStatus = t => { $('#fbStatus').textContent = t; };
const fbZaehle = () => { $('#fbAnzahl').textContent = `${$('#fbText').value.trim().length} / ${FB_GRENZEN.textMax}`; };
function fbArt(art) { FB.art = art; $$('#fbArt button').forEach(b => { b.classList.toggle('on', b.dataset.fbart === art); b.setAttribute('aria-pressed', b.dataset.fbart === art); }); }
function fbWarnung(treffer) {
  FB.bestaetigt = treffer.length > 0;
  $('#fbWarn').classList.toggle('hidden', !treffer.length);
  $('#fbWarn').textContent = treffer.length ? `Ihr Text enthält Wörter, die in den geladenen Tabellen als Name oder Personalnummer stehen: ${treffer.join(', ')}. Bitte keine Personendaten senden. Formulieren Sie den Text um oder senden Sie ihn bewusst trotzdem.` : '';
  $('#fbSenden').textContent = treffer.length ? 'Trotzdem senden' : 'Senden';
}
function fbOeffne() {
  const k = fbKontext();
  $('#fbForm').classList.remove('hidden'); $('#fbDanke').classList.add('hidden');
  $('#fbAus').classList.toggle('hidden', !!feedbackUrl());
  $('#fbSenden').disabled = !feedbackUrl() || FB.sendet;
  $('#fbKontextListe').innerHTML = [['Anwendung', k.version], ['Ansicht', k.view], ['Daten', k.data], ['Bildschirm', k.screen], ['Browser', k.browser]].map(([a, b]) => `<li>${a}: ${esc(b)}</li>`).join('');
  fbWarnung([]); fbStatus(''); fbArt(FB.art); fbZaehle(); $('#fbKopieren').classList.add('hidden');
  if (!$('#fbDlg').open) $('#fbDlg').showModal();
  $('#fbText').focus();
}
async function fbSende() {
  if (!feedbackUrl() || FB.sendet) return;
  const ein = fbEingabe(), fehler = fbPruefe(ein);
  if (fehler.length) { fbStatus(fehler.join(' ')); return; }
  const personen = S.demo ? [] : [...S.raeume.flatMap(r => r.personen), ...(S.personal || [])], treffer = FB.bestaetigt ? [] : fbPersonen(`${ein.betreff} ${ein.beschreibung}`, personen);
  if (treffer.length) { fbStatus(''); fbWarnung(treffer); return; }
  FB.sendet = true; $('#fbSenden').disabled = true; fbStatus('Wird gesendet …');
  const abbruch = new AbortController(), uhr = setTimeout(() => abbruch.abort(), 15000);
  try {
    // text/plain: einfache Anfrage ohne Vorabprüfung durch den Browser; der Dienst liest JSON
    const res = await fetch(feedbackUrl(), {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify(fbAnfrage(ein, $('#fbKontext').checked ? fbKontext() : null)), signal: abbruch.signal});
    const antwort = await res.json().catch(() => ({}));
    if (!res.ok || !antwort.ok) throw new Error(antwort.error || `Der Feedback-Dienst antwortet mit Status ${res.status}.`);
    $('#fbForm').classList.add('hidden'); $('#fbDanke').classList.remove('hidden');
    $('#fbNummer').textContent = antwort.number ? `Ihre Rückmeldung ist als Nr. ${antwort.number} eingegangen.` : 'Ihre Rückmeldung ist eingegangen.';
    ['#fbBetreff', '#fbText', '#fbWebsite'].forEach(s => { $(s).value = ''; });
  } catch (e) {
    fbStatus(e.name === 'AbortError' ? 'Der Feedback-Dienst antwortet nicht. Bitte später erneut versuchen.' : e.name === 'TypeError' ? 'Keine Verbindung zum Feedback-Dienst. Bitte Internetverbindung prüfen und erneut versuchen.' : e.message);
    $('#fbKopieren').classList.remove('hidden');
  } finally { clearTimeout(uhr); FB.sendet = false; $('#fbSenden').disabled = false; }
}
export function initFeedback() {
  $('#fbBtn').onclick = fbOeffne; $('#fbWeitere').onclick = fbOeffne; $('#fbSenden').onclick = fbSende;
  ['#fbClose', '#fbAbbrechen', '#fbFertig'].forEach(s => { $(s).onclick = () => $('#fbDlg').close(); });
  $$('#fbArt button').forEach(b => { b.onclick = () => fbArt(b.dataset.fbart); });
  ['#fbText', '#fbBetreff'].forEach(s => { $(s).oninput = () => { fbZaehle(); if (FB.bestaetigt) fbWarnung([]); }; });
  $('#fbKontext').onchange = e => $('#fbKontextListe').classList.toggle('hidden', !e.target.checked);
  $('#fbKopieren').onclick = async () => { try { await navigator.clipboard.writeText($('#fbText').value); fbStatus('Text kopiert.'); } catch (e) { $('#fbText').select(); } };
}
