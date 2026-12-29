import type {
  FishEntity,
  GameState,
  LilyCluster,
  OilSlick,
  ReedPatch,
  RockObstacle,
  TrashItem,
  TrashKind,
} from './types';
import { createInitialUpgrades, getMaxBattery, getMaxCargoWeight } from './upgrades';

export const WORLD_WIDTH = 1600;
export const WORLD_HEIGHT = 1050;

export const DOCK_ZONE = {
  x: 345,
  y: 315,
  radius: 112,
};

export const OUTFALL_POS = {
  x: 1415,
  y: 500,
  interactX: 1315,
  interactY: 500,
  interactRadius: 105,
};

/**
 * Computes whether a world point lies inside the playable water basin.
 * Uses a smooth super-ellipse with organic shoreline coves.
 */
export function isPointInWater(x: number, y: number, margin = 0): boolean {
  const cx = WORLD_WIDTH * 0.5;
  const cy = WORLD_HEIGHT * 0.52;
  const rx = 645 - margin;
  const ry = 415 - margin;

  const dx = (x - cx) / rx;
  const dy = (y - cy) / ry;
  const angle = Math.atan2(dy, dx);

  // Organic shoreline undulations (coves & peninsulas)
  const coveMod =
    1 +
    0.055 * Math.sin(angle * 3 + 0.6) +
    0.035 * Math.cos(angle * 5 - 1.1) -
    0.04 * Math.sin(angle * 2 + 2.2);

  const distSq = (dx * dx + dy * dy) / (coveMod * coveMod);
  return distSq <= 1;
}

/**
 * Projects a point softly back inside the water boundary if it crosses shoreline.
 */
export function clampToWater(x: number, y: number, margin = 24): { x: number; y: number; hitShore: boolean } {
  if (isPointInWater(x, y, margin)) {
    return { x, y, hitShore: false };
  }
  const cx = WORLD_WIDTH * 0.5;
  const cy = WORLD_HEIGHT * 0.52;
  const dx = x - cx;
  const dy = y - cy;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;

  // Binary search along the radial line back to water
  let lo = 0;
  let hi = dist;
  for (let i = 0; i < 10; i++) {
    const mid = (lo + hi) * 0.5;
    if (isPointInWater(cx + ux * mid, cy + uy * mid, margin)) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return {
    x: cx + ux * lo,
    y: cy + uy * lo,
    hitShore: true,
  };
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createTrashItem(id: number, kind: TrashKind, x: number, y: number, rotation: number): TrashItem {
  const stats: Record<TrashKind, { weight: number; value: number }> = {
    plastic: { weight: 6, value: 8 },
    metal: { weight: 9, value: 13 },
    debris: { weight: 12, value: 15 },
  };
  return {
    id,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    rotation,
    weight: stats[kind].weight,
    value: stats[kind].value,
    snagged: false,
  };
}

export function createInitialGameState(): GameState {
  const rand = seededRandom(42079);
  const upgrades = createInitialUpgrades();
  let nextId = 1;

  const reeds: ReedPatch[] = [
    { x: 1120, y: 245, radius: 92, stalkCount: 28, seed: 11 },
    { x: 1285, y: 345, radius: 74, stalkCount: 22, seed: 23 },
    { x: 1295, y: 665, radius: 88, stalkCount: 26, seed: 37 },
    { x: 1030, y: 820, radius: 96, stalkCount: 30, seed: 51 },
    { x: 325, y: 745, radius: 82, stalkCount: 24, seed: 67 },
  ];

  const rocks: RockObstacle[] = [
    { x: 560, y: 215, radius: 34, seed: 3 },
    { x: 430, y: 665, radius: 38, seed: 7 },
    { x: 895, y: 235, radius: 28, seed: 19 },
    { x: 765, y: 810, radius: 32, seed: 29 },
  ];

  const lilies: LilyCluster[] = [
    { x: 505, y: 255, radius: 44, hasFlower: true, seed: 5 },
    { x: 295, y: 540, radius: 52, hasFlower: true, seed: 13 },
    { x: 485, y: 745, radius: 48, hasFlower: false, seed: 21 },
    { x: 645, y: 840, radius: 42, hasFlower: true, seed: 31 },
  ];

  const trash: TrashItem[] = [];
  const kinds: TrashKind[] = ['plastic', 'plastic', 'metal', 'debris'];

  // Place trash weighted toward the center-east outfall cove and reed edges
  for (let i = 0; i < 34; i++) {
    let x = 0;
    let y = 0;
    let attempts = 0;
    while (attempts < 40) {
      attempts++;
      const biasEast = i < 24 ? 0.52 + rand() * 0.42 : 0.28 + rand() * 0.6;
      x = 180 + biasEast * 1200;
      y = 190 + rand() * 680;
      const distDock = Math.hypot(x - DOCK_ZONE.x, y - DOCK_ZONE.y);
      const hitsRock = rocks.some((r) => Math.hypot(x - r.x, y - r.y) < r.radius + 22);
      if (isPointInWater(x, y, 42) && distDock > 170 && !hitsRock) {
        break;
      }
    }
    const kind = kinds[Math.floor(rand() * kinds.length)];
    trash.push(createTrashItem(nextId++, kind, x, y, rand() * Math.PI * 2));
  }

  const oilSlicks: OilSlick[] = [
    { id: nextId++, x: 1215, y: 495, radius: 84, initialRadius: 84, oilUnits: 42, phase: 0.2, contained: false },
    { id: nextId++, x: 1090, y: 635, radius: 70, initialRadius: 70, oilUnits: 34, phase: 1.5, contained: false },
    { id: nextId++, x: 960, y: 410, radius: 62, initialRadius: 62, oilUnits: 28, phase: 2.8, contained: false },
    { id: nextId++, x: 830, y: 680, radius: 56, initialRadius: 56, oilUnits: 24, phase: 4.1, contained: false },
    { id: nextId++, x: 675, y: 495, radius: 48, initialRadius: 48, oilUnits: 20, phase: 5.2, contained: false },
  ];

  const fish: FishEntity[] = [];
  for (let i = 0; i < 18; i++) {
    const minClarity = i < 4 ? 20 : i < 9 ? 45 : i < 14 ? 65 : 82;
    const fx = i < 4 ? 390 + rand() * 240 : 340 + rand() * 900;
    const fy = i < 4 ? 320 + rand() * 220 : 250 + rand() * 540;
    fish.push({
      id: nextId++,
      x: fx,
      y: fy,
      angle: rand() * Math.PI * 2,
      speed: 22 + rand() * 18,
      size: 6 + rand() * 4.5,
      minClarity,
      turnTimer: 1 + rand() * 3,
    });
  }

  const state: GameState = {
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    time: 0,
    boat: {
      x: 385,
      y: 350,
      vx: 0,
      vy: 0,
      angle: 0.35,
      angularVelocity: 0,
      battery: getMaxBattery(upgrades.battery),
      maxBattery: getMaxBattery(upgrades.battery),
      isSkimming: false,
      isVacuuming: false,
      vacuumTargetId: null,
      boomDeploying: false,
      inReeds: false,
      nearDock: true,
      nearOutfall: false,
    },
    cargo: {
      plastic: 0,
      metal: 0,
      debris: 0,
      oil: 0,
      containedOil: 0,
      weight: 0,
      maxWeight: getMaxCargoWeight(upgrades.cargo),
    },
    credits: 30,
    totalRecycledWeight: 0,
    clarity: 38,
    outfallFiltered: false,
    outfallSpawnTimer: 18,
    windAngle: 2.85, // gentle easterly breeze blowing from outfall toward reeds
    windStrength: 12,
    boomTrail: [],
    windStreaks: [],
    relics: [],
    trash,
    oilSlicks,
    reeds,
    rocks,
    lilies,
    fish,
    wakes: [],
    floatingTexts: [],
    upgrades,
    claimedMilestones: [],
    nextEntityId: nextId,
    lastEventMessage: 'Scoop floating debris and vacuum oil slicks. Return to the Dock to recycle.',
    lastEventTimer: 7,
  };

  state.clarity = computeBasinClarity(state);
  return state;
}

/**
 * Calculates overall basin water clarity (0..100) from remaining trash, oil, and outfall status.
 */
export function computeBasinClarity(state: GameState): number {
  const trashPenalty = Math.min(34, state.trash.length * 0.95);
  const totalOilRadius = state.oilSlicks.reduce((sum, s) => sum + s.radius, 0);
  const oilPenalty = Math.min(38, (totalOilRadius / 320) * 38);
  const outfallPenalty = state.outfallFiltered ? 0 : 10;

  const raw = 100 - trashPenalty - oilPenalty - outfallPenalty;
  return Math.max(12, Math.min(100, Math.round(raw)));
}
