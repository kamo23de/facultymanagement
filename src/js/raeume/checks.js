// Datenprüfung: Fehler (E), Warnungen (W) und Hinweise (I) mit Blatt, Excel-Zeile und Raum
import {nf2, norm, text, zahl} from '../kern/util.js';
import {ORG, orgEbenen, orgText} from '../kern/org.js';
import {vertragSpalte} from '../kern/vertrag.js';
import {BLAETTER, FELDNAME} from '../kern/parse.js';
import {parseRaum} from './raum.js';
import {dinGruppe, istIuI} from './bilanz.js';
import {bezAusRaum} from './model.js';
import {gleicheAb} from './abgleich.js';
import {pruefePersonal} from './personalpruefung.js';
import {GEBAEUDE} from './campusplan.js';

export const SEV = {E: 'Fehler', W: 'Warnung', I: 'Hinweis'};

/** pliste = {personal, abgl, heute}, wenn die Personalliste geladen ist */
export function pruefe(raw, raeume, pliste = null) {
  const out = [];
  // abgl verbindet den Befund mit der Zeile der Übersicht „Abgleich zwischen den Blättern“ (abgleich.js)
  const add = (sev, thema, art, zeile, raum, msg, abgl = '') => out.push({sev, thema, blatt: art ? raw.blaetter[art]?.blatt || BLAETTER[art].name : '', zeile, raum: raum || '', msg, abgl});
  const B = raw.blaetter, byKey = new Map(raeume.map(r => [r.key, r]));

  // --- Aufbau der Datei ---
  for (const [art, def] of Object.entries(BLAETTER)) {
    if (!B[art]) {
      if (!def.optional) add('E', 'Aufbau', art, null, '', `Blatt „${def.name}“ (${def.inhalt}) wurde nicht gefunden.`);
    } else {
      if (B[art].fehlend.length) add('W', 'Aufbau', art, B[art].kopfzeile + 1, '', 'Spalten nicht gefunden: ' + B[art].fehlend.map(f => (art === 'pl' ? vertragSpalte(f) : FELDNAME[f]) || f).join(', '));
      if (!B[art].zeilen.length) add('W', 'Aufbau', art, null, '', 'Das Blatt enthält keine Datenzeilen.');
    }
  }
  raw.unbekannt.forEach(u => out.push({sev: 'I', thema: 'Aufbau', blatt: u.blatt, zeile: null, raum: '', msg: `Blatt nicht zugeordnet (Datei ${u.datei}). Gelesene Überschriften: ${u.kopf.join(', ')}`}));
  if (!B.pl) add('I', 'Aufbau', 'pl', null, '', 'Die Personalliste ist nicht geladen. Nutzung nach Organisationseinheiten, Prüfung der Personendaten und Forecast fehlen deshalb.');
  else if (raw.uebergangen.length) add('I', 'Aufbau', 'pl', null, '', `Weitere Blätter der Personalliste werden hier nicht gebraucht: ${raw.uebergangen.join(', ')}`);
  raw.doppelt.forEach(u => out.push({sev: 'W', thema: 'Aufbau', blatt: u.blatt, zeile: null, raum: '', msg: `Zweites Blatt der Art „${BLAETTER[u.art].name}“ (Datei ${u.datei}) wird ignoriert; verwendet wird „${B[u.art].blatt}“ aus ${B[u.art].datei}.`}));

  // --- Raumnummern und Doppelungen ---
  const ohneSchluessel = {zeile: 1};
  for (const art of Object.keys(B)) {
    if (art === 'pl') continue;
    if (art === 'fb') continue;   // eigene Prüfung in pruefeBestand: geteilte Räume stehen dort zu Recht mehrfach
    const gesehen = new Map();
    let gleich = 0;
    const gleicheRaeume = new Set();
    for (const z of B[art].zeilen) {
      const p = parseRaum(z.raum);
      if (!p) { add('E', 'Raumnummer', art, z.zeile, text(z.raum), text(z.raum) ? 'Raumnummer nicht lesbar – die Zeile wird nicht ausgewertet.' : 'Raumnummer fehlt – die Zeile wird nicht ausgewertet.'); continue; }
      if (art === 'vl' && p.rest && !gesehen.has(p.key)) add('I', 'Raumnummer', art, z.zeile, p.label, `Zusatz in der Raumnummer: „${p.rest}“`);
      if (art === 'pe') continue;
      const inhalt = JSON.stringify(Object.entries(z).filter(([k]) => !(k in ohneSchluessel)).map(([k, v]) => [k, text(v)]));
      const alt = gesehen.get(p.key);
      if (!alt) gesehen.set(p.key, {inhalt, zeile: z.zeile});
      else if (alt.inhalt === inhalt) { gleich++; gleicheRaeume.add(p.key); }
      else add('W', 'Doppelte Einträge', art, z.zeile, p.label, `Raum steht schon in Zeile ${alt.zeile}, aber mit anderen Angaben. Verwendet wird Zeile ${alt.zeile}.`);
    }
    if (gleich) add('I', 'Doppelte Einträge', art, null, '', `${gleich} Zeilen wiederholen ${gleicheRaeume.size} Räume mit denselben Angaben. Jeder Raum wird einmal gezählt.`);
  }

  // --- Personen ---
  const person = new Map(), inRaum = new Set();
  for (const z of B.pe?.zeilen || []) {
    const p = parseRaum(z.raum), nn = text(z.nachname), name = [nn, text(z.vorname)].filter(Boolean).join(', ');
    if (!nn) { add('W', 'Personen', 'pe', z.zeile, p?.label, 'Nachname fehlt – die Zeile zählt nicht als Person.'); continue; }
    if (!p) continue;
    const g = text(z.geb).toUpperCase();
    if (g && g.split('_').pop() !== p.geb) add('W', 'Personen', 'pe', z.zeile, p.label, `Gebäude „${g}“ passt nicht zur Raumnummer.`);
    if (inRaum.has(name + '|' + p.key)) { add('W', 'Doppelte Einträge', 'pe', z.zeile, p.label, `${name} ist diesem Raum mehrfach zugeordnet und wird einmal gezählt.`); continue; }
    inRaum.add(name + '|' + p.key);
    if (!person.has(name)) person.set(name, []);
    person.get(name).push({label: p.label, zeile: z.zeile});
  }
  for (const [name, l] of person) if (l.length > 1)
    add('I', 'Personen', 'pe', l[1].zeile, l[1].label, `${name} hat ${l.length} Räume: ${l.map(x => x.label).join(', ')}`);

  // --- Arbeitsplätze ---
  const fpGesehen = new Set();
  for (const z of B.fp?.zeilen || []) {
    const p = parseRaum(z.raum);
    if (!p || fpGesehen.has(p.key)) continue;
    fpGesehen.add(p.key);
    const werte = ['soll', 'belegt', 'frei'].filter(f => f in B.fp.map).map(f => [f, zahl(z[f])]);
    const schlecht = werte.filter(([, n]) => n == null || isNaN(n) || n !== Math.round(n));
    if (schlecht.length) { add('E', 'Arbeitsplätze', 'fp', z.zeile, p.label, 'Keine ganze Zahl in: ' + schlecht.map(([f]) => FELDNAME[f]).join(', ')); continue; }
    const {soll, belegt, frei} = Object.fromEntries(werte);
    if (soll < 0 || belegt < 0) add('E', 'Arbeitsplätze', 'fp', z.zeile, p.label, `Negative Anzahl: Soll ${soll}, belegt ${belegt}`);
    if (belegt != null && frei != null && soll - belegt !== frei) add('E', 'Arbeitsplätze', 'fp', z.zeile, p.label, `Rechnung geht nicht auf: Soll ${soll} − belegt ${belegt} ≠ frei ${frei}. Gerechnet wird mit Soll − belegt.`);
    if (belegt > soll) add('W', 'Arbeitsplätze', 'fp', z.zeile, p.label, soll === 0 ? `${belegt} belegt, aber kein Arbeitsplatz (Soll 0) eingetragen.` : `Überbelegt: ${belegt} belegt bei ${soll} Arbeitsplätzen.`);
    const n = byKey.get(p.key)?.personen.length ?? 0;
    if (B.pe && belegt != null && n !== belegt) add('W', 'Abgleich Personen', 'fp', z.zeile, p.label, `Belegt laut Tabelle: ${belegt}, Personen im Personalblatt: ${n}`, 'belegt');
  }
  if (B.fp && B.pe) for (const r of raeume) if (r.personen.length && r.soll == null)
    add('W', 'Abgleich Personen', 'pe', null, r.label, `${r.personen.length} Person(en) zugeordnet, aber der Raum fehlt im Blatt „${B.fp.blatt}“.`, 'raum');

  // --- Angaben, die auf mehreren Blättern stehen ---
  for (const b of gleicheAb(raw, raeume).befunde) add(b.sev, 'Blattabgleich', b.art, b.zeile, b.raum, b.msg, b.id);
  // Doppelte Angaben innerhalb einer Zeile
  if (B.pe) {
    const raum2 = B.pe.rows[B.pe.kopfzeile].map(norm).findIndex((k, i) => k === 'raum' && i !== B.pe.map.raum);
    for (const z of B.pe.zeilen) {
      const p = parseRaum(z.raum), zweite = raum2 < 0 ? '' : text(B.pe.rows[z.zeile - 1][raum2]), hinter = bezAusRaum(z.raum);
      if (p && zweite && parseRaum(zweite)?.key !== p.key) add('W', 'Blattabgleich', 'pe', z.zeile, p.label, `Die beiden Raumspalten widersprechen sich: „${text(z.raum)}“ und „${zweite}“.`);
      if (p && hinter && text(z.bez) && hinter !== text(z.bez)) add('W', 'Blattabgleich', 'pe', z.zeile, p.label, `Bezeichnung hinter der Raumnummer „${hinter}“ weicht von der Spalte Bezeichnung „${text(z.bez)}“ ab.`);
    }
  }
  const vlGemeldet = new Set();
  for (const z of B.vl?.zeilen || []) {
    const p = parseRaum(z.raum), g = text(z.geb).toUpperCase();
    if (p && g && g !== p.geb && !vlGemeldet.has(p.key)) { vlGemeldet.add(p.key); add('W', 'Blattabgleich', 'vl', z.zeile, p.label, `Gebäude „${g}“ passt nicht zur Raumnummer.`); }
  }

  // --- Flächen und Nutzung ---
  for (const art of ['vl', 'fl']) {
    const ges = new Set();
    for (const z of B[art]?.zeilen || []) {
      const p = parseRaum(z.raum);
      if (!p || ges.has(p.key)) continue;
      ges.add(p.key);
      const n = zahl(z.flaeche), r = byKey.get(p.key);
      if (n > 0) continue;
      if (n != null && (isNaN(n) || n < 0)) add('E', 'Flächen', art, z.zeile, p.label, `Fläche nicht lesbar: „${text(z.flaeche)}“`);
      else if ('flaeche' in B[art].map) add(r.flaeche ? 'I' : 'W', 'Flächen', art, z.zeile, p.label, r.flaeche ? 'Fläche fehlt oder ist 0 – ergänzt aus dem anderen Blatt.' : 'Fläche fehlt oder ist 0.');
    }
  }
  for (const r of raeume) {
    if (r.quellen.includes('vl') && r.quellen.includes('fp'))
      add('I', 'Nutzung', 'vl', null, r.label, 'Raum ist zugleich als Lehrraum/Labor und mit Büroarbeitsplätzen geführt.');
    if (r.nutzung === 'offen') add('I', 'Nutzung', null, null, r.label, r.name ? `Nutzungsart aus „${r.name}“ nicht erkennbar.` : 'Keine Raumbezeichnung vorhanden.');
  }
  const ohne = raeume.filter(r => r.flaeche == null && !['vl', 'fl', 'fb'].some(q => r.quellen.includes(q)));
  if (ohne.length) add('W', 'Flächen', null, null, '', B.fl || B.fb
    ? `${ohne.length} Räume fehlen in der Flächenliste und haben keine Fläche: ${ohne.map(r => r.label).join(', ')}`
    : `Für ${ohne.length} Räume (vor allem Büros) ist keine Fläche hinterlegt. Die Flächenauswertung ist deshalb unvollständig. Abhilfe: zusätzlich die Liste aller Flächen laden oder als Blatt „${BLAETTER.fb.name}“ aufnehmen.`);
  if (B.fb) pruefeBestand(raw, raeume, add);

  // --- Organisationsstruktur ---
  const orgArt = B.fb ? 'fb' : 'fl';
  if (B[orgArt] && !orgEbenen(raeume).length) add('I', 'Organisation', orgArt, null, '', `Keine Angaben zu ${ORG.map(e => e.name).join(' und ')} vorhanden.`);
  else if (!B[orgArt]) add('I', 'Organisation', null, null, '', `${ORG.map(e => e.name).join(' und ')} stehen in der Flächenliste, die nicht geladen ist. Der Reiter „Organisation“ bleibt leer.`);
  else {
    ORG.forEach((e, i) => {
      const schreibweise = new Map(), oberhalb = new Map(), ueber = ORG[i - 1];
      for (const r of raeume) {
        const v = r.org[e.id];
        if (!v) continue;
        const alt = schreibweise.get(norm(v));
        if (alt == null) schreibweise.set(norm(v), v);
        else if (alt !== v) add('W', 'Organisation', orgArt, null, r.label, `${e.name} „${v}“ ist anderswo „${alt}“ geschrieben und wird getrennt gezählt.`);
        if (!ueber) continue;
        const o = r.org[ueber.id];
        if (!o) add('W', 'Organisation', orgArt, null, r.label, `${e.name} „${v}“ ohne Angabe zu ${ueber.name}.`);
        else oberhalb.set(v, (oberhalb.get(v) || new Set()).add(o));
      }
      for (const [v, s] of oberhalb) if (s.size > 1) add('I', 'Organisation', orgArt, null, '', `${e.name} „${v}“ kommt in mehreren Einheiten der Ebene ${ueber.name} vor (${[...s].join(', ')}) und wird dort getrennt gezählt.`);
    });
    const offen = raeume.filter(r => r.nutzung === 'labor' && !orgText(r).trim());
    if (offen.length) add('I', 'Organisation', orgArt, null, '', `${offen.length} Räume der Nutzungsart Labor sind keiner Einheit zugeordnet: ${offen.map(r => r.label).join(', ')}`);
  }

  if (B.pl && pliste) pruefePersonal(raw, raeume, pliste.personal, pliste.abgl, pliste.heute, add);

  // --- Gebäude ---
  const fremd = new Map();
  for (const r of raeume) if (!GEBAEUDE[r.geb]) fremd.set(r.geb, (fremd.get(r.geb) || 0) + 1);
  for (const [g, n] of fremd) add('I', 'Gebäude', null, null, '', `Gebäude „${g}“ (${n} ${n === 1 ? 'Raum' : 'Räume'}) ist auf dem Campusplan Westerberg nicht verzeichnet.`);

  const rang = {E: 0, W: 1, I: 2};
  return out.sort((a, b) => rang[a.sev] - rang[b.sev]);
}

const liste = l => l.slice(0, 40).join(', ') + (l.length > 40 ? ` und ${l.length - 40} weitere` : '');
/** Blatt IuI_Flaechen: in sich stimmig und passend zu den übrigen Blättern? Zeilen anderer Einheiten werden nur zusammengefasst gemeldet. */
function pruefeBestand(raw, raeume, add) {
  const B = raw.blaetter, {map, zeilen: alle} = B.fb, T = 'Flächenbestand', byKey = new Map(), fremd = {raum: 0, flaeche: 0};
  for (const z of alle) {
    const p = parseRaum(z.raum), eigen = istIuI(z.orgzu), f = zahl(z.flaeche), name = p?.label || text(z.raum);
    if (!p) { if (eigen) add('E', 'Raumnummer', 'fb', z.zeile, name, 'Raumnummer fehlt oder ist nicht lesbar – der Raum fehlt in den Raumlisten, seine Fläche zählt in der Flächenbilanz.'); else fremd.raum++; }
    else { if (!byKey.has(p.key)) byKey.set(p.key, []); byKey.get(p.key).push(z); }
    if (!(f > 0)) { if (eigen) add('W', 'Flächen', 'fb', z.zeile, name, 'Fläche fehlt, ist 0 oder nicht lesbar.'); else fremd.flaeche++; }
    if (p && text(z.geb) && text(z.geb).toUpperCase() !== p.geb) add('W', T, 'fb', z.zeile, name, `Gebäude „${text(z.geb)}“ passt nicht zur Raumnummer.`);
    const d = dinGruppe(z.din), id = text(z.dinId);
    if ('din' in map && !d) add('W', T, 'fb', z.zeile, name, text(z.din) ? `Unbekannte DIN-277-Gruppe „${text(z.din)}“.` : 'DIN-277-Gruppe fehlt.');
    else if (d && id && id[0] !== d.ziffer) add('W', T, 'fb', z.zeile, name, `DIN 277-1 ID ${id} gehört nicht zur Gruppe ${d.id}.`);
    const leer = ['recht', 'nutzart'].filter(x => x in map && !text(z[x]));
    if (leer.length) add('W', T, 'fb', z.zeile, name, 'Angabe fehlt: ' + leer.map(x => FELDNAME[x]).join(', '));
    if (/^ja$/i.test(text(z.forschung)) && text(z.nutzart) && text(z.nutzart) !== 'Eigennutzung') add('W', T, 'fb', z.zeile, name, `Als drittmittelfinanzierte Forschungsfläche und zugleich als „${text(z.nutzart)}“ geführt. Die Bilanz zählt sie als Forschung.`);
    if (eigen && text(z.recht) === 'Anmietung' && text(z.nutzart) && text(z.nutzart) !== 'Eigennutzung') add('I', T, 'fb', z.zeile, name, `Angemietete Fläche mit der Nutzung „${text(z.nutzart)}“.`);
  }
  if (fremd.raum) add('I', 'Raumnummer', 'fb', null, '', `${fremd.raum} Zeilen anderer Einheiten haben eine abweichend aufgebaute Raumnummer. Sie zählen nur in der Flächenbilanz.`);
  if (fremd.flaeche) add('I', 'Flächen', 'fb', null, '', `${fremd.flaeche} Zeilen anderer Einheiten sind ohne Fläche.`);
  for (const l of byKey.values()) {
    const ganz = zahl(l[0].summe), teile = l.reduce((t, z) => t + (zahl(z.flaeche) || 0), 0), name = parseRaum(l[0].raum).label;
    if (ganz != null && !(Math.abs(teile - ganz) <= 0.05)) add('W', T, 'fb', l[0].zeile, name, `Die Anteile ergeben ${nf2.format(teile)} m², als Summe des Raums sind ${nf2.format(ganz)} m² eingetragen.`);
  }
  const geteilt = [...byKey.values()].filter(l => l.length > 1 && l.some(z => istIuI(z.orgzu)));
  if (geteilt.length) add('I', T, 'fb', null, '', `${geteilt.length} Räume teilt sich die Fakultät mit anderen, gezählt wird ihr Anteil: ${liste(geteilt.map(l => parseRaum(l[0].raum).label))}`);

  // Abgleich mit den übrigen Blättern
  if (!alle.some(z => istIuI(z.orgzu))) { add('W', T, 'fb', null, '', 'Keine Fläche mit der Org.-Zuordnung „FAK IuI“ gefunden.'); return; }
  for (const art of ['vl', 'pe', 'fp', 'fl']) {
    const r0 = raeume.filter(r => r.quellen.includes(art)), fehlt = r0.filter(r => !r.fb), andere = r0.filter(r => r.fb && !r.fb.eigen);
    if (fehlt.length) add('W', 'Abgleich Flächen', art, null, '', `${fehlt.length} Räume fehlen im Blatt „${B.fb.blatt}“: ${liste(fehlt.map(r => r.label))}`, 'raum');
    // Lehrräume und Arbeitsplätze von Personen liegen öfter in fremden Räumen, bei den Arbeitsplätzen der Fakultät ist es ein Widerspruch
    if (andere.length) add(art === 'vl' || art === 'pe' ? 'I' : 'W', 'Abgleich Flächen', art, null, '', `${andere.length} Räume sind im Blatt „${B.fb.blatt}“ nicht der Fakultät zugeordnet: ${liste(andere.map(r => `${r.label} (${r.fb.orgs.join(', ')})`))}`, 'org');
  }
  const eigene = raeume.filter(r => r.fb?.eigen);
  const buero = B.fp ? eigene.filter(r => r.nutzung === 'buero' && r.soll == null) : [], lehre = B.vl ? eigene.filter(r => ['lehre', 'pc'].includes(r.nutzung) && !r.quellen.includes('vl')) : [];
  if (buero.length) add('W', 'Abgleich Flächen', 'fb', null, '', `${buero.length} Büros der Fakultät fehlen im Blatt „${B.fp.blatt}“: ${liste(buero.map(r => r.label))}`);
  if (lehre.length) add('I', 'Abgleich Flächen', 'fb', null, '', `${lehre.length} Lehrräume und PC-Pools der Fakultät fehlen im Blatt „${B.vl.blatt}“: ${liste(lehre.map(r => r.label))}`);
}
