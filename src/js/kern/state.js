// Gemeinsamer Anwendungszustand – lebt nur im Arbeitsspeicher, es wird nichts gespeichert.
export const S = {
  raw: null,        // eingelesene Blätter (parse.js)
  raeume: [],       // zusammengeführtes Raummodell (model.js)
  personal: null,   // Personen der Personalliste, null = nicht geladen (personal.js)
  abgleichP: null,  // Zuordnung Raumtabelle ↔ Personalliste (personal.js)
  heute: 0,         // Stichtag „heute“ als Tageszahl (util.js)
  dateien: [],      // geladene Dateien, damit sich eine zweite Tabelle ergänzen lässt
  bilanz: [],       // Zeilen der Flächenbilanz, alle Einheiten (bilanz.js)
  issues: [],       // Befunde der Datenprüfung (checks.js)
  demo: false, tab: 'check',
  zuletzt: {},      // je Bereich der zuletzt gezeigte Reiter (bereiche.js)
  abgleich: [],     // Übersicht des Blattabgleichs (abgleich.js)
  abgl: '',         // Datenprüfung: gewählte Angabe des Blattabgleichs ('' = alle)
  sev: 'all',       // Datenprüfung: angezeigter Schweregrad
  karte: 'frei',    // Campus: eingefärbte Kennzahl
  geb: '',          // Gebäude & Flächen: gewähltes Gebäude ('' = alle)
  frei: {geb: '', min: 1, suche: ''},
  fc: {ziel: 0, geb: '', lab: '', grund: '', stelle: ''},   // Forecast: Zieldatum und Filter
  nutz: {ebene: 'laborbereich', wahl: ''},   // Organisation, Grundlage Personen: gezeigte Ebene und gewählte Einheit
  org: {basis: 'person', ebene: 'laborbereich', wahl: {}},   // Organisation: gezeigte Ebene, gewählte Einheit je Ebene
  bil: {org: '', geb: '', recht: '', form: '', gruppe: 'geb'},   // Flächenbilanz: Filter und Vergleich
  sort: {},         // Sortierung je Tabelle: Tabelle → {sp: Spalte, ab: absteigend} (liste.js)
  plan: {wahl: null, person: '', geb: '', raum: '', nurFrei: true}   // Planung: Auswahl und Filter (Änderungen: plan.js)
};
