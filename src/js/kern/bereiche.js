// Bereiche der Anwendung und ihre Reiter. Ein Bereich erscheint nur, wenn die dafür nötige Tabelle geladen ist.
// Ein weiterer Bereich braucht hier einen Eintrag, dazu je Reiter einen Knopf und einen Abschnitt in index.html.

const RAUMBLAETTER = ['vl', 'pe', 'fp', 'fb', 'fl'];
const hatRaeume = raw => RAUMBLAETTER.some(a => raw.blaetter[a]);
const hatPersonal = raw => !!raw.blaetter.pl;

export const BEREICHE = [
  {id: 'daten', name: 'Datenprüfung', reiter: ['check'], da: () => true},
  {id: 'raeume', name: 'Räume', reiter: ['campus', 'geb', 'bil', 'org', 'frei'], da: hatRaeume},
  {id: 'personal', name: 'Personal', reiter: ['pers'], da: hatPersonal},
  {id: 'planung', name: 'Planung', reiter: ['fc', 'plan'], da: hatRaeume}
];
export const bereicheFuer = raw => BEREICHE.filter(b => b.da(raw));
export const bereichVon = reiter => BEREICHE.find(b => b.reiter.includes(reiter));
