// Bereiche der Anwendung und ihre Reiter. Ein Bereich erscheint nur, wenn die dafür nötige Tabelle geladen ist.
// Ein weiterer Bereich braucht hier einen Eintrag, dazu je Reiter einen Knopf und einen Abschnitt in index.html.

const RAUMBLAETTER = ['vl', 'pe', 'fp', 'fb', 'fl'];
export const hatRaeume = raw => RAUMBLAETTER.some(a => raw.blaetter[a]);
export const hatPersonal = raw => !!raw.blaetter.pl;

/** da: nötige Daten des Bereichs; nur: Reiter, die zusätzlich eine bestimmte Tabelle brauchen */
export const BEREICHE = [
  {id: 'start', name: 'Startseite', reiter: ['home'], da: () => true},
  {id: 'daten', name: 'Datenprüfung', reiter: ['check', 'pcheck'], da: () => true, nur: {check: raw => hatRaeume(raw) || !hatPersonal(raw), pcheck: hatPersonal}},
  {id: 'raeume', name: 'Raumplanung', reiter: ['campus', 'geb', 'bil', 'org', 'frei'], da: hatRaeume},
  {id: 'personal', name: 'Personal', reiter: ['overview', 'semester', 'ratio', 'detail', 'cap', 'lvvo'], da: hatPersonal},
  {id: 'planung', name: 'Planung', reiter: ['forecast', 'fc', 'plan'], da: () => true, nur: {forecast: hatPersonal, fc: hatRaeume, plan: hatRaeume}}
];
export const bereicheFuer = raw => BEREICHE.filter(b => b.da(raw));
/** Reiter eines Bereichs, für die Daten geladen sind */
export const reiterFuer = (bereich, raw) => bereich.reiter.filter(t => !bereich.nur?.[t] || bereich.nur[t](raw));
export const bereichVon = reiter => BEREICHE.find(b => b.reiter.includes(reiter));
