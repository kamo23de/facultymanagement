// Forecast: Wann werden Arbeitsplätze und Räume durch auslaufende Verträge oder Ruhestand frei?
// Grundlage sind die eingelesenen Daten; geplante Umzüge aus dem Reiter „Raumbelegung“ sind nicht enthalten.

/** Ein Eintrag je Person und Raum mit bekanntem Ende: ab = erster freier Tag. Nach Datum geordnet.
 *  danach = Plätze, die im Raum ab diesem Tag frei sind; leer = ab dann ist niemand mehr im Raum */
export function freiwerdend(raeume, heute) {
  const out = [];
  for (const r of raeume) {
    const ende = r.personen.filter(p => p.pl?.bis != null).map(p => ({r, p, pl: p.pl, ab: p.pl.bis + 1})).sort((a, b) => a.ab - b.ab);
    ende.forEach(e => {
      const weg = ende.filter(x => x.ab <= e.ab).length, rest = Math.max(0, Math.max(r.belegt || 0, r.personen.length) - weg);
      out.push({...e, schon: e.ab <= heute, danach: r.soll == null ? null : Math.max(0, r.soll - rest), leer: rest === 0});
    });
  }
  return out.sort((a, b) => a.ab - b.ab || a.r.key.localeCompare(b.r.key));
}
/** Belegung je Raum am Tag ziel, wenn niemand nachrückt. Nur Räume mit Arbeitsplatzangabe. */
export function belegungAm(raeume, ereignisse, ziel) {
  const weg = new Map();
  for (const e of ereignisse) if (e.ab <= ziel) weg.set(e.r.key, (weg.get(e.r.key) || 0) + 1);
  return raeume.filter(r => r.soll != null).map(r => {
    const heute = Math.max(r.belegt, r.personen.length), dann = Math.max(0, heute - (weg.get(r.key) || 0));
    return {r, weg: weg.get(r.key) || 0, heute, dann, freiHeute: Math.max(0, r.soll - heute), freiDann: Math.max(0, r.soll - dann), leerDann: r.soll > 0 && dann === 0, leerHeute: r.soll > 0 && heute === 0};
  });
}
/** Personen der Personalliste ohne Raum, die am Tag heute beschäftigt sind oder später beginnen */
export const ohneRaum = (personal, heute) => personal.filter(p => !p.raeume.length && (p.aktiv || p.beginn > heute));
