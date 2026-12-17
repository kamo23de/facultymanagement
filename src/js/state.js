// Gemeinsamer Anwendungszustand – lebt nur im Arbeitsspeicher, es wird nichts gespeichert.
export const S = {
  raw: null,        // eingelesene Blätter (parse.js)
  raeume: [],       // zusammengeführtes Raummodell (model.js)
  bilanz: [],       // Zeilen der Flächenbilanz, alle Einheiten (bilanz.js)
  issues: [],       // Befunde der Datenprüfung (checks.js)
  demo: false, tab: 'check',
  abgleich: [],     // Übersicht des Blattabgleichs (abgleich.js)
  abgl: '',         // Datenprüfung: gewählte Angabe des Blattabgleichs ('' = alle)
  sev: 'all',       // Datenprüfung: angezeigter Schweregrad
  karte: 'frei',    // Campus: eingefärbte Kennzahl
  geb: '',          // Gebäude & Flächen: gewähltes Gebäude ('' = alle)
  frei: {geb: '', min: 1, suche: ''},
  org: {ebene: 'laborbereich', wahl: {}},   // Organisation: gezeigte Ebene, gewählte Einheit je Ebene
  bil: {org: '', geb: '', recht: '', form: '', gruppe: 'geb'},   // Flächenbilanz: Filter und Vergleich
  sort: {},         // Sortierung je Tabelle: Tabelle → {sp: Spalte, ab: absteigend} (liste.js)
  plan: {wahl: null, person: '', geb: '', raum: '', nurFrei: true}   // Planung: Auswahl und Filter (Änderungen: plan.js)
};
