// Startseite: Kacheln für die Bereiche Personal, Räume, Lehrkapazität und Freistellung & LVVO mit ihren wichtigsten Kennzahlen
import {$, esc, nf0, qm, sumBy} from './kern/util.js';
import {S} from './kern/state.js';
import {inContract, isActive} from './kern/vertrag.js';
import {EBENEN, zeigt} from './kern/ebenen.js';
import {hatPersonal, hatRaeume} from './kern/bereiche.js';
import {ebenenName} from './kern/typ.js';
import {FORSCHUNG, istIuI} from './raeume/bilanz.js';
import {fmtD, nf1} from './personal/util.js';
import {PS} from './personal/state.js';
import {lvvoFassung} from './personal/lvvo.js';
import {catColor, kreisColor, kreisOf} from './personal/parse.js';
import {usedBase} from './personal/model.js';
import {CAP_GROUPS} from './personal/ansichten/capacity.js';
import {freistellungen} from './personal/ansichten/freistellungen.js';
import {kontoVerlauf} from './personal/ansichten/zeitkonto.js';
import {capStats, lvvoStats} from './personal/teaching.js';

/** Aktive Verträge am Stichtag je Mitarbeiterkreis (Ist-Daten ohne Planmaßnahmen; ruhende Verträge zählen nicht mit) */
export function vertraegeJeKreis() {
  const aktiv = usedBase().filter(r => isActive(r, PS.today));
  return {gesamt: aktiv.length, kreise: PS.kreisOrder.map(k => ({kreis: k, n: aktiv.filter(r => kreisOf(r) === k).length}))};
}
/** Lehrangebot am Stichtag in LVS je Semester nach LVVO, je Personalgruppe (Ist-Daten ohne Planmaßnahmen, sonst wie die Ansicht Kapazität, auch beim Schalter für genehmigte Freistellungen) */
export const lehrangebot = () => capStats(usedBase().filter(r => isActive(r, PS.today)), PS.today);
/** Freistellungen am Stichtag (Blatt „Ermäßigungen“) und letzte Stände der LVVO-Zeitkonten (Blätter „Lehre“ und „Zeitkonto“), Ist-Daten ohne Planmaßnahmen. null = Blatt fehlt */
export function freistellungUndKonten() {
  const D = PS.today, list = usedBase(), frei = freistellungen(list, D).filter(z => z.stand === 'laeuft'), st = lvvoStats(list.filter(r => inContract(r, D)), D), konten = kontoVerlauf(list);
  return {
    frei: PS.raw.erm ? {lvs: st.erm, personen: new Set(frei.map(z => z.r.pk)).size, gruende: Object.entries(st.byGrund).sort((a, b) => b[1] - a[1]).map(([k, v]) => [lvvoFassung(D).gruende.find(g => g.key === k)?.kurz || 'Grund nicht erkannt', v])} : null,
    konten: PS.raw.lehre || PS.raw.konto ? {n: konten.length, minus: konten.filter(o => o.konto < 0).length} : null
  };
}
/** Von der Fakultät selbst genutzte Fläche (Eigennutzung und drittmittelfinanzierte Forschung, ohne Vermietung) und ihre Gebäude.
 *  Ohne das Blatt IuI_Flaechen zählen die Räume der übrigen Blätter. */
export function genutzteFlaeche() {
  const eigen = S.bilanz.filter(z => istIuI(z.org) && ['Eigennutzung', FORSCHUNG].includes(z.form)), liste = eigen.length ? eigen : S.raeume;
  return {flaeche: sumBy(liste, z => z.flaeche), gebaeude: new Set(liste.map(z => z.geb).filter(Boolean)).size, raeume: new Set(liste.map(z => z.key ?? z.raum)).size, ausFlaechenliste: eigen.length > 0};
}

const WIP = '<span class="wip-tab" title="Work in Progress">WIP</span>';
const kachel = (bereich, titel, inhalt, zusatz = '') => `<div class="card dkachel" data-bereich="${bereich}" role="link" tabindex="0" aria-label="Bereich ${titel} öffnen"><h2>${titel}${zusatz}</h2>${inhalt}<p class="dweiter">Bereich öffnen</p></div>`;
const fehlt = (titel, t) => `<div class="card dkachel leer"><h2>${titel}</h2><p class="note">${t} Sie lässt sich oben über „Datei ergänzen“ hinzufügen.</p></div>`;
/** Waagerechte Balken: Zeilen [Name, Wert, Farbe] */
const kachelBalken = (zeilen, fmt) => { const max = Math.max(1, ...zeilen.map(z => z[1])); return `<div class="dkreise">${zeilen.map(([n, v, f]) => `<span>${esc(n)}</span><i><b style="width:${v / max * 100}%;background:${f}"></b></i><span class="dn">${fmt.format(v)}</span>`).join('')}</div>`; };
const zahl1 = (l, v, d) => `<div><div class="l">${l}</div><div class="v">${v}</div><div class="d">${d}</div></div>`;

/** Bereich „Organisationsebenen“: welche Ebenen die Anwendung zeigt (kern/ebenen.js) */
function renderEbenen() {
  const da = hatPersonal(S.raw), ohne = e => da && !usedBase().some(r => r[e.id]);
  $('#stEbenen').classList.toggle('hidden', !da);
  $('#stEbenenListe').innerHTML = EBENEN.map(e => `<label class="${e.fest ? 'fest' : ''}"${e.fest ? ' title="Der Cluster bleibt immer eingeschaltet, weil Studierende und Summen an ihm hängen."' : ''}><input type="checkbox" data-ebenenwahl="${e.id}"${zeigt(e.id) ? ' checked' : ''}${e.fest ? ' disabled' : ''}> ${ebenenName(e)}${e.fest ? ' <span class="note">immer an</span>' : ohne(e) ? ' <span class="note">ohne Einträge</span>' : ''}</label>`).join('<span class="pfeil" aria-hidden="true">›</span>');
}
export function renderStart() {
  renderEbenen();
  const p = hatPersonal(S.raw) && vertraegeJeKreis(), r = hatRaeume(S.raw) && genutzteFlaeche(), l = p && lehrangebot(), f = p && freistellungUndKonten();
  $('#stKacheln').innerHTML = (p
    ? kachel('personal', 'Personal', `<div class="dzahlen">${zahl1('Aktive Verträge', nf0.format(p.gesamt), `am ${fmtD(PS.today)}, ohne ruhende Verträge`)}</div>` +
      kachelBalken(p.kreise.map(k => [k.kreis, k.n, kreisColor(k.kreis)]), nf0))
    : fehlt('Personal', 'Die Personalliste ist noch nicht geladen.')) +
    (r
      ? kachel('raeume', 'Räume', `<div class="dzahlen">${zahl1('Genutzte Fläche', qm(r.flaeche), `${nf0.format(r.raeume)} Räume${r.ausFlaechenliste ? ', ohne vermietete Flächen' : ''}`)}${zahl1('Gebäude', nf0.format(r.gebaeude), 'mit Räumen der Fakultät')}</div>`)
      : fehlt('Räume', 'Die Raumplanungstabelle ist noch nicht geladen.')) +
    (l
      ? kachel('lehre', 'Lehrkapazität', `<div class="dzahlen">${zahl1('Lehrangebot je Semester', `${nf0.format(l.sws)} LVS`, `am ${fmtD(PS.today)}, vorläufig${PS.mitErm ? '' : ', ohne Abzug genehmigter Freistellungen'}`)}${zahl1('Lehrende', nf0.format(l.teach), 'mit Lehrverpflichtung')}</div>` +
        kachelBalken(CAP_GROUPS.filter(([g]) => l[g] > 0).map(([g, name, kat]) => [name, l[g], catColor(kat)]), nf0), WIP)
      : fehlt('Lehrkapazität', 'Die Personalliste ist noch nicht geladen.')) +
    (f
      ? kachel('freistellung', 'Freistellung &amp; LVVO', `<div class="dzahlen">${f.frei ? zahl1('Freistellungen je Semester', `${nf1.format(f.frei.lvs)} LVS`, `am ${fmtD(PS.today)}, ${nf0.format(f.frei.personen)} ${f.frei.personen === 1 ? 'Person' : 'Personen'}`) : zahl1('Freistellungen je Semester', '–', 'kein Blatt „Ermäßigungen“ geladen')}` +
        `${f.konten ? zahl1('LVVO-Zeitkonten', nf0.format(f.konten.n), `davon ${nf0.format(f.konten.minus)} im Minus`) : zahl1('LVVO-Zeitkonten', '–', 'kein Blatt „Lehre“ geladen')}</div>` +
        (f.frei?.gruende.length ? kachelBalken(f.frei.gruende.slice(0, 5).map(([n, v]) => [n, v, catColor('Professor/in')]), nf1) : ''), WIP)
      : fehlt('Freistellung &amp; LVVO', 'Die Personalliste ist noch nicht geladen.'));
}
