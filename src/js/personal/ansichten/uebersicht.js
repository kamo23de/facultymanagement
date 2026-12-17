// Bereich „Personal“, Übersicht: Stand der geladenen Personalliste. Die Auswertungen der Personalplanung folgen in Etappe 3.
import {$, esc, nf0} from '../../kern/util.js';
import {S} from '../../kern/state.js';
import {ohneRaum} from '../../raeume/forecast.js';

export function renderPersonal() {
  const l = S.personal || [], pl = S.raw.blaetter.pl;
  const werte = [[l.length, 'Personen in der Liste'], [l.filter(p => p.aktiv && p.ruhtBis == null).length, 'heute aktiv'], [l.filter(p => p.aktiv && p.ruhtBis != null).length, 'ruhen vollständig'], [l.filter(p => p.beginn > S.heute).length, 'mit künftigem Beginn']];
  if (S.raeume.length) werte.push([ohneRaum(l, S.heute).length, 'ohne Raum (beschäftigt oder künftig)']);
  $('#psKpis').innerHTML = werte.map(([v, t]) => `<div class="kpi"><div class="l">${t}</div><div class="v">${nf0.format(v)}</div></div>`).join('');
  $('#psBlaetter').innerHTML = `<p>Gelesen wird das Blatt „${esc(pl.blatt)}“ aus ${esc(pl.datei)}.</p>` +
    (S.raw.uebergangen.length ? `<p>Noch nicht ausgewertet: ${S.raw.uebergangen.map(b => `„${esc(b)}“`).join(', ')}.</p>` : '');
}
