// Zustand des Bereichs Personal (PS); der Zustand der Anwendung steht in kern/state.js. Auch er lebt nur im Arbeitsspeicher.
export const PS = {
  bedarf: null,     // Tabelle „Lehrbedarf“: Studiengänge, Studienordnungen und Aufnahme (bedarf.js), null = nicht geladen
  raw: null, rollen: [], konten: [], recs: [], students: [], issues: [], colMap: {}, missingCols: [],
  today: null, measure: 'koepfe', refill: false, excludeDup: true,
  catMap: {}, kreisOrder: [], clusters: [], sevFilter: 'all', checkFilter: null,
  showWip: false,   // Auswertungen in Arbeit anzeigen: Zielwerte der Stellenplanung, Lehrverpflichtung und Zeitkonto im Personenfenster
  mitErm: true,     // Lehrkapazität: genehmigte Freistellungen (Blatt „Ermäßigungen“) vom Lehrangebot und vom Soll abziehen (Schalter in den Ansichten Kapazität und Lehrverpflichtung)
  applyPlan: true   // Planmaßnahmen in allen Ansichten einrechnen (Schalter „PLAN“ in der Personalleiste)
};
export const CATS = ['Professor/in', 'LfbA', 'WiMi', 'Sonstige'];
