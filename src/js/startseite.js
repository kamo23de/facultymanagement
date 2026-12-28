// Startseite: Kacheln für die beiden Bereiche Personal und Räume mit ihren wichtigsten Kennzahlen
import {$, esc, nf0, qm, sumBy} from './kern/util.js';
import {S} from './kern/state.js';
import {isActive} from './kern/vertrag.js';
import {EBENEN, zeigt} from './kern/ebenen.js';
import {hatPersonal, hatRaeume} from './kern/bereiche.js';
import {ebenenName} from './kern/typ.js';
import {FORSCHUNG, istIuI} from './raeume/bilanz.js';
import {fmtD} from './personal/util.js';
import {PS} from './personal/state.js';
import {kreisColor, kreisOf} from './personal/parse.js';
import {usedBase} from './personal/model.js';

/** Aktive Verträge am Stichtag je Mitarbeiterkreis (Ist-Daten ohne Planmaßnahmen; ruhende Verträge zählen nicht mit) */
export function vertraegeJeKreis() {
  const aktiv = usedBase().filter(r => isActive(r, PS.today));
  return {gesamt: aktiv.length, kreise: PS.kreisOrder.map(k => ({kreis: k, n: aktiv.filter(r => kreisOf(r) === k).length}))};
}
/** Von der Fakultät selbst genutzte Fläche (Eigennutzung und drittmittelfinanzierte Forschung, ohne Vermietung) und ihre Gebäude.
 *  Ohne das Blatt IuI_Flaechen zählen die Räume der übrigen Blätter. */
export function genutzteFlaeche() {
  const eigen = S.bilanz.filter(z => istIuI(z.org) && ['Eigennutzung', FORSCHUNG].includes(z.form)), liste = eigen.length ? eigen : S.raeume;
  return {flaeche: sumBy(liste, z => z.flaeche), gebaeude: new Set(liste.map(z => z.geb).filter(Boolean)).size, raeume: new Set(liste.map(z => z.key ?? z.raum)).size, ausFlaechenliste: eigen.length > 0};
}

const kachel = (bereich, titel, inhalt) => `<div class="card dkachel" data-bereich="${bereich}" role="link" tabindex="0" aria-label="Bereich ${titel} öffnen"><h2>${titel}</h2>${inhalt}<p class="dweiter">Bereich öffnen</p></div>`;
const fehlt = (titel, t) => `<div class="card dkachel leer"><h2>${titel}</h2><p class="note">${t} Sie lässt sich oben über „Datei ergänzen“ hinzufügen.</p></div>`;
const zahl1 = (l, v, d) => `<div><div class="l">${l}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;

/** Bereich „Organisationsebenen“: welche Ebenen die Anwendung zeigt (kern/ebenen.js) */
function renderEbenen() {
  const da = hatPersonal(S.raw), ohne = e => da && !usedBase().some(r => r[e.id]);
  $('#stEbenen').classList.toggle('hidden', !da);
  $('#stEbenenListe').innerHTML = EBENEN.map(e => `<label class="${e.fest ? 'fest' : ''}"${e.fest ? ' title="Der Cluster bleibt immer eingeschaltet, weil Studierende und Summen an ihm hängen."' : ''}><input type="checkbox" data-ebenenwahl="${e.id}"${zeigt(e.id) ? ' checked' : ''}${e.fest ? ' disabled' : ''}> ${ebenenName(e)}${e.fest ? ' <span class="note">immer an</span>' : ohne(e) ? ' <span class="note">ohne Einträge</span>' : ''}</label>`).join('<span class="pfeil" aria-hidden="true">›</span>');
}
export function renderStart() {
  renderEbenen();
  const p = hatPersonal(S.raw) && vertraegeJeKreis(), r = hatRaeume(S.raw) && genutzteFlaeche(), max = p && Math.max(1, ...p.kreise.map(k => k.n));
  $('#stKacheln').innerHTML = (p
    ? kachel('personal', 'Personal', `<div class="dzahlen">${zahl1('Aktive Verträge', nf0.format(p.gesamt), `am ${fmtD(PS.today)}, ohne ruhende Verträge`)}</div>` +
      `<div class="dkreise">${p.kreise.map(k => `<span>${esc(k.kreis)}</span><i><b style="width:${k.n / max * 100}%;background:${kreisColor(k.kreis)}"></b></i><span class="dn">${nf0.format(k.n)}</span>`).join('')}</div>`)
    : fehlt('Personal', 'Die Personalliste ist noch nicht geladen.')) +
    (r
      ? kachel('raeume', 'Räume', `<div class="dzahlen">${zahl1('Genutzte Fläche', qm(r.flaeche), `${nf0.format(r.raeume)} Räume${r.ausFlaechenliste ? ', ohne vermietete Flächen' : ''}`)}${zahl1('Gebäude', nf0.format(r.gebaeude), 'mit Räumen der Fakultät')}</div>`)
      : fehlt('Räume', 'Die Raumplanungstabelle ist noch nicht geladen.'));
}
