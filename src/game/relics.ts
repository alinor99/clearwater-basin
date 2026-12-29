export interface RelicDefinition {
  id: string;
  name: string;
  year: string;
  caption: string;
  bonusCredits: number;
}

export const RELIC_CATALOG: RelicDefinition[] = [
  {
    id: 'brass-compass',
    name: 'Brass Pocket Compass',
    year: 'c. 1968',
    caption: 'Still points true north after fifty winters in the reeds.',
    bonusCredits: 35,
  },
  {
    id: 'marina-token',
    name: 'Clearwater Marina Token',
    year: '1974',
    caption: 'Good for one afternoon rowboat rental when the cove was crystal clear.',
    bonusCredits: 30,
  },
  {
    id: 'film-camera',
    name: 'Waterlogged 35mm Camera',
    year: '1982',
    caption: 'Dropped off the old timber pier by a visiting birdwatcher.',
    bonusCredits: 40,
  },
  {
    id: 'glass-float',
    name: 'Sea-Green Glass Float',
    year: 'c. 1959',
    caption: 'Hand-blown fishing float tangled in a forgotten net.',
    bonusCredits: 45,
  },
  {
    id: 'pocket-watch',
    name: 'Tarnished Dockmaster Watch',
    year: '1963',
    caption: 'Stopped at 6:15 PM—golden hour on the last day of summer.',
    bonusCredits: 50,
  },
  {
    id: 'canoe-emblem',
    name: 'Cedar Canoe Bow Emblem',
    year: '1979',
    caption: 'Enamel heron crest from the Clearwater Rowing Club.',
    bonusCredits: 55,
  },
];

export function pickNextUndiscoveredRelic(ownedIds: string[]): RelicDefinition | null {
  const remaining = RELIC_CATALOG.filter((r) => !ownedIds.includes(r.id));
  if (remaining.length === 0) return null;
  return remaining[Math.floor(Math.random() * remaining.length)];
}
