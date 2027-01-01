// Bereiche der Anwendung und ihre Reiter. Ein Bereich erscheint nur, wenn die dafür nötige Tabelle geladen ist.
// Ein weiterer Bereich braucht hier einen Eintrag, dazu je Reiter einen Knopf und einen Abschnitt in index.html.

const RAUMBLAETTER = ['vl', 'pe', 'fp', 'fb', 'fl'];
export const hatRaeume = raw => RAUMBLAETTER.some(a => raw.blaetter[a]);
export const hatPersonal = raw => !!raw.blaetter.pl;

/** da: nötige Daten des Bereichs; nur: Reiter, die zusätzlich eine bestimmte Tabelle brauchen; wip: ganzer Bereich in Arbeit, aber immer sichtbar */
export const BEREICHE = [
  {id: 'start', name: 'Startseite', reiter: ['home'], da: () => true},
  {id: 'daten', name: 'Datenprüfung', reiter: ['check', 'pcheck'], da: () => true, nur: {check: raw => hatRaeume(raw) || !hatPersonal(raw), pcheck: hatPersonal}},
  {id: 'raeume', name: 'Räume', reiter: ['campus', 'geb', 'bil', 'org', 'frei', 'fc', 'plan'], da: hatRaeume},
  {id: 'personal', name: 'Personal', reiter: ['overview', 'semester', 'ratio', 'detail', 'forecast'], da: hatPersonal},
  {id: 'lehre', name: 'Lehrkapazität', reiter: ['cap'], da: hatPersonal, wip: true},
  {id: 'freistellung', name: 'Freistellung & LVVO', reiter: ['fs', 'lvvo', 'konto'], da: hatPersonal, wip: true}
];
export const bereicheFuer = raw => BEREICHE.filter(b => b.da(raw));
/** Reiter eines Bereichs, für die Daten geladen sind */
export const reiterFuer = (bereich, raw) => bereich.reiter.filter(t => !bereich.nur?.[t] || bereich.nur[t](raw));
export const bereichVon = reiter => BEREICHE.find(b => b.reiter.includes(reiter));
