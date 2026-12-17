// Forecast: Wann werden Arbeitsplätze und Räume durch auslaufende Verträge oder Ruhestand frei?
// Grundlage sind die eingelesenen Räume oder die Räume mit eingerechneter Planung (raeumeMitPlan), dann mit zugang = geplante Stellen.

/** Belegte Plätze eines Raums am Tag: Belegung minus beendete Verträge plus begonnene geplante Stellen */
const belegtAm = (r, tag) => {
  const zugang = r.zugang || [], weg = [...r.personen, ...zugang].filter(p => p.pl?.bis != null && p.pl.bis < tag).length;
  return Math.max(0, Math.max(r.belegt || 0, r.personen.length) + zugang.filter(z => z.ab <= tag).length - weg);
};

/** Ein Eintrag je Person und Raum mit bekanntem Ende: ab = erster freier Tag. Nach Datum geordnet.
 *  danach = Plätze, die im Raum ab diesem Tag frei sind; leer = ab dann ist niemand mehr im Raum */
export function freiwerdend(raeume, heute) {
  const out = [];
  for (const r of raeume) {
    for (const p of [...r.personen, ...(r.zugang || [])]) {
      if (p.pl?.bis == null) continue;
      const ab = p.pl.bis + 1, rest = belegtAm(r, ab);
      out.push({r, p, pl: p.pl, ab, schon: ab <= heute, danach: r.soll == null ? null : Math.max(0, r.soll - rest), leer: rest === 0});
    }
  }
  return out.sort((a, b) => a.ab - b.ab || a.r.key.localeCompare(b.r.key));
}
/** Belegung je Raum am Tag ziel, mit geplanten Stellen, sonst rückt niemand nach. Nur Räume mit Arbeitsplatzangabe.
 *  heute = Belegung laut Tabelle, auch wenn Umzüge geplant sind */
export function belegungAm(raeume, ereignisse, ziel) {
  const weg = new Map();
  for (const e of ereignisse) if (e.ab <= ziel) weg.set(e.r.key, (weg.get(e.r.key) || 0) + 1);
  return raeume.filter(r => r.soll != null).map(r => {
    const ist = r.ist || r, heute = Math.max(ist.belegt, ist.personen.length), dann = belegtAm(r, ziel);
    return {r, weg: weg.get(r.key) || 0, heute, dann, freiHeute: Math.max(0, r.soll - heute), freiDann: Math.max(0, r.soll - dann), leerDann: r.soll > 0 && dann === 0, leerHeute: r.soll > 0 && heute === 0};
  });
}
/** Personen der Personalliste ohne Raum, die am Tag heute beschäftigt sind oder später beginnen */
export const ohneRaum = (personal, heute) => personal.filter(p => !p.raeume.length && (p.aktiv || p.beginn > heute));
