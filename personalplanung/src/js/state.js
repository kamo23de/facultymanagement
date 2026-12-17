// Gemeinsamer Anwendungszustand
export const S = {
  raw: null, recs: [], students: [], issues: [], colMap: {}, missingCols: [],
  today: null, measure: 'koepfe', refill: false, excludeDup: true,
  catMap: {}, kreisOrder: [], clusters: [], sevFilter: 'all', checkFilter: null, tab: 'check',
  showWip: false,   // Bereiche in Arbeit (Kapazität, Lehrverpflichtung, Zielwerte der Planung) anzeigen
  applyPlan: true   // Planmaßnahmen in allen Ansichten einrechnen (Schalter „PLAN“ in der Kopfzeile)
};
export const CATS = ['Professor/in', 'LfbA', 'WiMi', 'Sonstige'];
