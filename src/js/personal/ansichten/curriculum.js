// Karte „Bedarf aus dem Curriculum“ der Ansicht Kapazität
import {$, esc, nf0, r2} from '../../kern/util.js';
import {nf1, pctR, semLabel, sumR} from '../util.js';
import {EXTERN, curricularwert, curriculumImJahr} from '../curriculum.js';
import {key, studienjahrName} from '../bedarf.js';

const keinWert = '<span class="note">–</span>', lvs = v => v == null ? keinWert : nf1.format(r2(v)), kopfzahl = n => nf0.format(Math.round(n));
const curTabelle = (kopf, zeilen) => `<table><tr>${kopf.map(([t, n]) => `<th${n ? ' class="n"' : ''}>${t}</th>`).join('')}</tr>${zeilen.join('')}</table>`;
const curZeile = (zellen, summe) => `<tr${summe ? ' class="tot"' : ''}>${zellen.map(([t, n]) => `<td${n ? ' class="n"' : ''}>${t}</td>`).join('')}</tr>`;

/** ws = Wintersemester des Studienjahrs, sg = Zeilen aus bedarfAm (CNW-Rechnung desselben Jahrs), angebot: Cluster → Lehrangebot je Jahr */
export function renderCurriculum(B, ws, sg, angebot) {
  $('#capCurCard').classList.toggle('hidden', !B?.cur);
  if (!B?.cur) return;
  const R = curriculumImJahr(B, ws), name = kz => { const s = B.sg.find(x => key(x.kz) === key(kz)); return s?.name || kz; };
  const von = (liste, c) => sumR(liste.filter(l => (l.cluster || '') === c), l => l.lvs), eigen = R.module.filter(m => m.cluster !== EXTERN);
  $('#capCurSub').textContent = `Studienjahr ${studienjahrName(ws)}: Teilnehmende aus Aufnahme und Verbleib, Gruppen aus der Gruppengröße. Studierende mehrerer Studiengänge im selben Modul bilden gemeinsame Gruppen. Angaben in LVS.`;
  const hinweise = [
    R.ohneGroesse.length ? `Bei ${R.ohneGroesse.length} Lehrformen fehlt die Gruppengröße (${esc([...new Set(R.ohneGroesse.map(x => x.l.art))].join(', '))}). Sie zählen nicht mit, der Bedarf ist zu niedrig.` : '',
    R.ohneForm.length ? `${R.ohneForm.length} Module haben keine Lehrform und zählen mit 0 LVS.` : '',
    R.luecken.length ? `Ältere Jahrgänge fehlen in der Aufnahme: ${R.luecken.map(k => esc(name(k))).join(', ')}. Ihre höheren Fachsemester sind nicht enthalten.` : '',
    R.offen.length ? `${R.offen.length} Zeilen im Curriculum ohne Anteil oder Fachsemester (meist Wahlpflicht) zählen nicht mit.` : ''].filter(Boolean);
  $('#capCurHinweis').innerHTML = hinweise.map(h => `⚠ ${h}`).join('<br>'); $('#capCurHinweis').classList.toggle('hidden', !hinweise.length);

  // ---- je Cluster, der die Module lehrt ----
  const cluster = [...new Set([...eigen.map(m => m.cluster || ''), ...R.export.map(l => l.cluster), ...R.auftraege.map(l => l.cluster)])].sort((a, b) => a.localeCompare(b, 'de'));
  const werte = cluster.map(c => { const ms = eigen.filter(m => (m.cluster || '') === c), ex = [ws, ws + 1].map(s => von(R.export.filter(l => l.sem === s), c));
    return {c, sem: [0, 1].map(i => r2(sumR(ms, m => m.lvs[i]) + ex[i])), auf: von(R.auftraege, c), ang: angebot(c)}; });
  const spalten = w => { const b = r2(w.sem[0] + w.sem[1]), a = w.ang ? r2(w.ang + w.auf) : 0; return [[lvs(w.sem[0]), 1], [lvs(w.sem[1]), 1], [`<b>${lvs(b)}</b>`, 1], [w.ang ? lvs(w.ang) : keinWert, 1], [w.auf ? lvs(w.auf) : keinWert, 1],
    [a ? `<span class="${a < b ? 'down' : 'up'}">${a < b ? '−' : '+'}${lvs(Math.abs(a - b))}</span>` : keinWert, 1], [a ? nf1.format(pctR(b, a)) + ' %' : keinWert, 1]]; };
  const gesamt = {sem: [0, 1].map(i => sumR(werte, w => w.sem[i])), auf: sumR(werte, w => w.auf), ang: angebot(null)}, extern = R.module.filter(m => m.cluster === EXTERN);
  $('#capCurCl').innerHTML = curTabelle([['Cluster'], [semLabel(ws), 1], [semLabel(ws + 1), 1], ['Bedarf im Jahr', 1], ['Lehrangebot je Jahr', 1], ['Lehraufträge', 1], ['Bilanz', 1], ['Auslastung', 1]],
    [...werte.map(w => curZeile([[esc(w.c || '(ohne Cluster)')], ...spalten(w)])), curZeile([['Fakultät gesamt'], ...spalten(gesamt)], true)]) +
    (R.export.length ? `<p class="note">Im Bedarf enthalten: ${lvs(sumR(R.export, l => l.lvs))} LVS Lehre für andere Fakultäten.</p>` : '') +
    (extern.length ? `<p class="note">Nicht enthalten: ${lvs(sumR(extern, m => m.lvs[0] + m.lvs[1]))} LVS, die eine andere Fakultät lehrt.</p>` : '');

  // ---- je Studiengang neben dem CNW ----
  const mitCur = new Set(R.ordnungen.map(o => key(o.sg))), bed = B.sg.filter(s => s.kz).map(s => { const z = R.zeilen.filter(x => key(x.sg) === key(s.kz)), cnw = sg.find(x => x.kz === s.kz);
    return {s, da: mitCur.has(key(s.kz)), req: r2(z.reduce((t, x) => t + (x.req || 0), 0)), allein: sumR(z, x => x.allein), cnw: cnw?.req ?? null,
      wert: B.so.filter(o => key(o.sg) === key(s.kz) && R.ordnungen.includes(o)).map(o => { const w = curricularwert(B, o); return `${esc(o.kz)}: ${w == null ? 'Gruppengröße fehlt' : `${nf1.format(w)}${o.cnw ? ` (CNW ${nf1.format(o.cnw)})` : ''}`}`; })}; });
  const mit = bed.filter(b => b.da), summe = f => sumR(mit, b => b[f]);
  $('#capCurSg').innerHTML = curTabelle([['Studiengang'], ['Bedarf aus Curriculum', 1], ['ohne gemeinsame Gruppen', 1], ['Ersparnis', 1], ['Bedarf nach CNW', 1], ['Curricularwert je Studienordnung']],
    [...bed.map(b => curZeile([[esc(b.s.name || b.s.kz)], ...(b.da ? [[`<b>${lvs(b.req)}</b>`, 1], [lvs(b.allein), 1], [lvs(b.allein - b.req), 1]] : [['<span class="note">kein Curriculum</span>', 1], [keinWert, 1], [keinWert, 1]]), [lvs(b.cnw), 1], [b.wert.join('<br>') || keinWert]])),
      curZeile([[mit.length < bed.length ? 'Summe der Studiengänge mit Curriculum' : 'Summe'], [lvs(summe('req')), 1], [lvs(summe('allein')), 1], [lvs(summe('allein') - summe('req')), 1], [lvs(summe('cnw')), 1], ['']], true)]) +
    '<p class="note">Der CNW rechnet jeden Jahrgang mit der ganzen Studiendauer, das Curriculum mit den Jahrgängen, die in diesem Studienjahr studieren. Beide Werte liegen deshalb nur bei gleichbleibender Aufnahme nah beieinander.</p>';

  // ---- Veranstaltungen ----
  const sgs = m => [...new Set(m.zeilen.filter(z => z.n[0] + z.n[1] > 0).map(z => z.sg))], formen = m => m.formen.map(f => `${esc(f.l.art)} ${f.gruppen.map(g => g ?? '?').join(' / ')}`).join('<br>') || keinWert;
  const reihe = m => curZeile([[`${esc(m.modul.name || m.modul.kz)}${m.zug ? ` <span class="note">Zug ${esc(m.zug)}</span>` : ''}`], [esc(m.cluster || '–')], [sgs(m).map(k => esc(name(k))).join(', ')], [m.n.map(kopfzahl).join(' / '), 1], [formen(m), 1], [`<b>${lvs(m.lvs[0] + m.lvs[1])}</b>`, 1], [lvs(m.allein - m.lvs[0] - m.lvs[1]), 1]]);
  const kopf = [['Modul'], ['Cluster'], ['Studiengänge'], ['Teilnehmende WS / SS', 1], ['Gruppen WS / SS', 1], ['LVS im Jahr', 1], ['Ersparnis', 1]];
  const sortiert = [...R.module].sort((a, b) => (b.allein - b.lvs[0] - b.lvs[1]) - (a.allein - a.lvs[0] - a.lvs[1]) || a.modul.name.localeCompare(b.modul.name, 'de')), gemeinsam = sortiert.filter(m => sgs(m).length > 1), einzeln = sortiert.filter(m => sgs(m).length === 1);
  const block = (titel, liste, offen) => liste.length ? `<details class="kreis"${offen ? ' open' : ''}><summary><b>${titel}</b><span class="ksum">${liste.length} Module · ${lvs(sumR(liste, m => m.lvs[0] + m.lvs[1]))} LVS im Jahr</span></summary><div style="overflow-x:auto">${curTabelle(kopf, liste.map(reihe))}</div></details>` : '';
  $('#capCurMod').innerHTML = block('Gemeinsame Veranstaltungen mehrerer Studiengänge', gemeinsam, true) + block('Veranstaltungen eines Studiengangs', einzeln, false);
}
