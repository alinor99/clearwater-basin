export type TrashKind = 'plastic' | 'metal' | 'debris';

export interface Vec2 {
  x: number;
  y: number;
}

export interface TrashItem {
  id: number;
  kind: TrashKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  weight: number;
  value: number;
  snagged: boolean;
}

export interface OilSlick {
  id: number;
  x: number;
  y: number;
  radius: number;
  initialRadius: number;
  oilUnits: number;
  phase: number;
  contained: boolean;
}

export interface BoomNode {
  x: number;
  y: number;
}

export interface WindStreak {
  x: number;
  y: number;
  length: number;
  life: number;
  maxLife: number;
}

export interface ReedPatch {
  x: number;
  y: number;
  radius: number;
  stalkCount: number;
  seed: number;
}

export interface RockObstacle {
  x: number;
  y: number;
  radius: number;
  seed: number;
}

export interface LilyCluster {
  x: number;
  y: number;
  radius: number;
  hasFlower: boolean;
  seed: number;
}

export interface FishEntity {
  id: number;
  x: number;
  y: number;
  angle: number;
  speed: number;
  size: number;
  minClarity: number;
  turnTimer: number;
}

export interface WakeParticle {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  maxRadius: number;
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface CargoHold {
  plastic: number;
  metal: number;
  debris: number;
  oil: number;
  containedOil: number;
  weight: number;
  maxWeight: number;
}

export interface UpgradeLevels {
  cargo: number;
  motor: number;
  scoop: number;
  vacuum: number;
  battery: number;
  outfallFilterOwned: boolean;
}

export interface BoatState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angularVelocity: number;
  battery: number;
  maxBattery: number;
  isSkimming: boolean;
  isVacuuming: boolean;
  vacuumTargetId: number | null;
  boomDeploying: boolean;
  inReeds: boolean;
  nearDock: boolean;
  nearOutfall: boolean;
}

export interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  action: boolean;
  pointerTarget: Vec2 | null;
}

export interface GameState {
  worldWidth: number;
  worldHeight: number;
  time: number;
  boat: BoatState;
  cargo: CargoHold;
  credits: number;
  totalRecycledWeight: number;
  clarity: number; // 0..100
  outfallFiltered: boolean;
  outfallSpawnTimer: number;
  windAngle: number;
  windStrength: number;
  boomTrail: BoomNode[];
  windStreaks: WindStreak[];
  relics: string[];
  trash: TrashItem[];
  oilSlicks: OilSlick[];
  reeds: ReedPatch[];
  rocks: RockObstacle[];
  lilies: LilyCluster[];
  fish: FishEntity[];
  wakes: WakeParticle[];
  floatingTexts: FloatingText[];
  upgrades: UpgradeLevels;
  claimedMilestones: number[];
  nextEntityId: number;
  lastEventMessage: string | null;
  lastEventTimer: number;
}
