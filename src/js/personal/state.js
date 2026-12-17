// Zustand des Bereichs Personal (PS); der Zustand der Anwendung steht in kern/state.js. Auch er lebt nur im Arbeitsspeicher.
export const PS = {
  raw: null, recs: [], students: [], issues: [], colMap: {}, missingCols: [],
  today: null, measure: 'koepfe', refill: false, excludeDup: true,
  catMap: {}, kreisOrder: [], clusters: [], sevFilter: 'all', checkFilter: null,
  showWip: false,   // Bereiche in Arbeit (Kapazität, Lehrverpflichtung, Zielwerte der Planung) anzeigen
  applyPlan: true   // Planmaßnahmen in allen Ansichten einrechnen (Schalter „PLAN“ in der Personalleiste)
};
export const CATS = ['Professor/in', 'LfbA', 'WiMi', 'Sonstige'];
