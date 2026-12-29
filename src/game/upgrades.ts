import type { UpgradeLevels } from './types';

export type UpgradeKey = 'cargo' | 'motor' | 'scoop' | 'vacuum' | 'battery';

export interface UpgradeDefinition {
  key: UpgradeKey;
  name: string;
  description: string;
  maxLevel: number;
  costs: number[];
  statLabel: (level: number) => string;
}

export const UPGRADE_DEFS: UpgradeDefinition[] = [
  {
    key: 'cargo',
    name: 'Reinforced Cargo Hold',
    description: 'Carry heavier hauls before returning to the Recycling Dock.',
    maxLevel: 4,
    costs: [0, 75, 160, 280],
    statLabel: (lvl) => `${getMaxCargoWeight(lvl)} kg capacity`,
  },
  {
    key: 'motor',
    name: 'Brushless Electric Motor',
    description: 'Higher top speed and stronger torque when loaded with heavy cargo.',
    maxLevel: 4,
    costs: [0, 85, 180, 310],
    statLabel: (lvl) => `${Math.round(getBaseSpeed(lvl))} kn max speed`,
  },
  {
    key: 'scoop',
    name: 'Wide-Mouth Skimmer Net',
    description: 'Wider bow capture arc for scooping floating litter effortlessly.',
    maxLevel: 3,
    costs: [0, 90, 210],
    statLabel: (lvl) => `${Math.round(getScoopRadius(lvl))}m net span`,
  },
  {
    key: 'vacuum',
    name: 'Boom & Oil Vacuum Pump',
    description: 'Faster iridescent sheen containment and higher suction range.',
    maxLevel: 3,
    costs: [0, 100, 225],
    statLabel: (lvl) => `${(getVacuumRate(lvl) / 6).toFixed(1)}× suction`,
  },
  {
    key: 'battery',
    name: 'Solar-Linked Battery Bank',
    description: 'Longer range on the water with faster passive solar trickle charge.',
    maxLevel: 3,
    costs: [0, 70, 165],
    statLabel: (lvl) => `${Math.round(getMaxBattery(lvl))} kWh bank`,
  },
];

export const OUTFALL_FILTER_COST = 240;

export const CLARITY_MILESTONES: Array<{ threshold: number; grant: number; label: string }> = [
  { threshold: 60, grant: 75, label: 'Shoreline Recovery Grant (60% Clarity)' },
  { threshold: 80, grant: 120, label: 'Wetland Revival Grant (80% Clarity)' },
  { threshold: 98, grant: 250, label: 'Clearwater Sanctuary Grant (Basin Restored!)' },
];

export function getMaxCargoWeight(level: number): number {
  const values = [80, 140, 220, 320];
  return values[Math.min(Math.max(level - 1, 0), values.length - 1)];
}

export function getBaseSpeed(level: number): number {
  const values = [148, 178, 210, 245];
  return values[Math.min(Math.max(level - 1, 0), values.length - 1)];
}

export function getScoopRadius(level: number): number {
  const values = [36, 48, 62];
  return values[Math.min(Math.max(level - 1, 0), values.length - 1)];
}

export function getVacuumRadius(level: number): number {
  const values = [76, 98, 122];
  return values[Math.min(Math.max(level - 1, 0), values.length - 1)];
}

export function getVacuumRate(level: number): number {
  const values = [6, 9.5, 14];
  return values[Math.min(Math.max(level - 1, 0), values.length - 1)];
}

export function getMaxBattery(level: number): number {
  const values = [100, 150, 215];
  return values[Math.min(Math.max(level - 1, 0), values.length - 1)];
}

export function getUpgradeCost(key: UpgradeKey, currentLevel: number): number | null {
  const def = UPGRADE_DEFS.find((d) => d.key === key);
  if (!def || currentLevel >= def.maxLevel) return null;
  return def.costs[currentLevel] ?? null;
}

export function createInitialUpgrades(): UpgradeLevels {
  return {
    cargo: 1,
    motor: 1,
    scoop: 1,
    vacuum: 1,
    battery: 1,
    outfallFilterOwned: false,
  };
}
