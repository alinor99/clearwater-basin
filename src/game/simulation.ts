import type { GameState, InputState, TrashKind } from './types';
import {
  CLARITY_MILESTONES,
  OUTFALL_FILTER_COST,
  getBaseSpeed,
  getMaxBattery,
  getMaxCargoWeight,
  getScoopRadius,
  getUpgradeCost,
  getVacuumRadius,
  getVacuumRate,
  type UpgradeKey,
} from './upgrades';
import {
  DOCK_ZONE,
  OUTFALL_POS,
  clampToWater,
  computeBasinClarity,
  createTrashItem,
  isPointInWater,
} from './world';

export interface StepEvents {
  scoopedTrash: boolean;
  vacuumedOil: boolean;
  oilCleared: boolean;
  milestoneAwarded: string | null;
}

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function addFloatingText(state: GameState, x: number, y: number, text: string, color: string): void {
  state.floatingTexts.push({
    id: state.nextEntityId++,
    x,
    y,
    text,
    color,
    life: 1.35,
    maxLife: 1.35,
  });
}

export function setBannerMessage(state: GameState, message: string, duration = 5): void {
  state.lastEventMessage = message;
  state.lastEventTimer = duration;
}

/**
 * Advances the Clearwater Basin simulation by dt seconds (pure, deterministic-friendly).
 */
export function stepSimulation(state: GameState, input: InputState, dt: number): StepEvents {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  state.time += clampedDt;

  const events: StepEvents = {
    scoopedTrash: false,
    vacuumedOil: false,
    oilCleared: false,
    milestoneAwarded: null,
  };

  if (state.lastEventTimer > 0) {
    state.lastEventTimer = Math.max(0, state.lastEventTimer - clampedDt);
    if (state.lastEventTimer === 0) {
      state.lastEventMessage = null;
    }
  }

  // Gentle wind drift oscillation
  state.windAngle = 2.85 + Math.sin(state.time * 0.07) * 0.35;

  const boat = state.boat;
  const cargoRatio = state.cargo.maxWeight > 0 ? Math.min(1, state.cargo.weight / state.cargo.maxWeight) : 0;

  // Cargo weight physically slows the boat and widens turning radius
  const cargoSpeedFactor = 1 - cargoRatio * 0.38;
  const cargoTurnFactor = 1 - cargoRatio * 0.28;

  // Check reeds drag
  boat.inReeds = state.reeds.some(
    (patch) => Math.hypot(boat.x - patch.x, boat.y - patch.y) < patch.radius * 0.85,
  );
  const reedFactor = boat.inReeds ? 0.62 : 1.0;

  // Battery check (0% drops into slow solar-trickle limp-home mode, never soft-locks)
  const lowBatteryFactor = boat.battery <= 0.5 ? 0.42 : 1.0;

  const baseSpeed = getBaseSpeed(state.upgrades.motor);
  const maxSpeed = baseSpeed * cargoSpeedFactor * reedFactor * lowBatteryFactor;

  // Steering & throttle (keyboard or pointer-follow)
  let throttle = 0;
  let steer = 0;

  if (input.forward) throttle += 1;
  if (input.backward) throttle -= 0.55;
  if (input.left) steer -= 1;
  if (input.right) steer += 1;

  if (throttle === 0 && steer === 0 && input.pointerTarget) {
    const dx = input.pointerTarget.x - boat.x;
    const dy = input.pointerTarget.y - boat.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 28) {
      const targetAngle = Math.atan2(dy, dx);
      const diff = normalizeAngle(targetAngle - boat.angle);
      steer = Math.max(-1, Math.min(1, diff * 2.4));
      throttle = Math.min(1, dist / 120);
    }
  }

  const turnRate = 2.55 * cargoTurnFactor * (boat.inReeds ? 0.8 : 1.0);
  boat.angle = normalizeAngle(boat.angle + steer * turnRate * clampedDt);

  const accel = 290 * cargoSpeedFactor * lowBatteryFactor;
  boat.vx += Math.cos(boat.angle) * throttle * accel * clampedDt;
  boat.vy += Math.sin(boat.angle) * throttle * accel * clampedDt;

  // Water drag
  const drag = Math.exp(-2.35 * clampedDt);
  boat.vx *= drag;
  boat.vy *= drag;

  const speed = Math.hypot(boat.vx, boat.vy);
  if (speed > maxSpeed) {
    boat.vx = (boat.vx / speed) * maxSpeed;
    boat.vy = (boat.vy / speed) * maxSpeed;
  }

  boat.x += boat.vx * clampedDt;
  boat.y += boat.vy * clampedDt;

  // Shoreline & rock collisions
  const shoreResult = clampToWater(boat.x, boat.y, 28);
  if (shoreResult.hitShore) {
    boat.x = shoreResult.x;
    boat.y = shoreResult.y;
    boat.vx *= 0.45;
    boat.vy *= 0.45;
  }

  for (const rock of state.rocks) {
    const dx = boat.x - rock.x;
    const dy = boat.y - rock.y;
    const dist = Math.hypot(dx, dy) || 1;
    const minDist = rock.radius + 22;
    if (dist < minDist) {
      const push = minDist - dist;
      boat.x += (dx / dist) * push;
      boat.y += (dy / dist) * push;
      boat.vx *= 0.5;
      boat.vy *= 0.5;
    }
  }

  // Wake particles
  if (speed > 26 && Math.random() < 0.45) {
    const sternX = boat.x - Math.cos(boat.angle) * 24;
    const sternY = boat.y - Math.sin(boat.angle) * 24;
    state.wakes.push({
      x: sternX + (Math.random() - 0.5) * 8,
      y: sternY + (Math.random() - 0.5) * 8,
      radius: 5,
      maxRadius: 22 + Math.min(18, speed * 0.1),
      alpha: 0.46,
    });
  }
  for (let i = state.wakes.length - 1; i >= 0; i--) {
    const w = state.wakes[i];
    w.radius += 22 * clampedDt;
    w.alpha -= 0.42 * clampedDt;
    if (w.alpha <= 0) {
      state.wakes.splice(i, 1);
    }
  }

  // Dock & Outfall proximity
  boat.nearDock = Math.hypot(boat.x - DOCK_ZONE.x, boat.y - DOCK_ZONE.y) <= DOCK_ZONE.radius;
  boat.nearOutfall =
    Math.hypot(boat.x - OUTFALL_POS.interactX, boat.y - OUTFALL_POS.interactY) <= OUTFALL_POS.interactRadius;

  // Battery drain & recharge
  if (boat.nearDock) {
    boat.battery = Math.min(boat.maxBattery, boat.battery + 36 * clampedDt);
  } else {
    const solarTrickle = 0.55 + (state.upgrades.battery - 1) * 0.45;
    const motorDrain = Math.abs(throttle) * (1.85 + cargoRatio * 1.15);
    const vacuumDrain = boat.isVacuuming ? 2.4 : 0;
    boat.battery = Math.max(0, Math.min(boat.maxBattery, boat.battery + (solarTrickle - motorDrain - vacuumDrain) * clampedDt));
  }

  // Bow skimmer position
  const bowX = boat.x + Math.cos(boat.angle) * 30;
  const bowY = boat.y + Math.sin(boat.angle) * 30;
  const scoopRadius = getScoopRadius(state.upgrades.scoop) * (input.action ? 1.2 : 1.0);
  boat.isSkimming = input.action;

  // Floating trash drift & collection
  const windVx = Math.cos(state.windAngle) * state.windStrength;
  const windVy = Math.sin(state.windAngle) * state.windStrength;

  for (let i = state.trash.length - 1; i >= 0; i--) {
    const item = state.trash[i];
    item.snagged = state.reeds.some(
      (patch) => Math.hypot(item.x - patch.x, item.y - patch.y) < patch.radius * 0.95,
    );

    if (!item.snagged) {
      item.x += (windVx * 0.45 + item.vx) * clampedDt;
      item.y += (windVy * 0.45 + item.vy) * clampedDt;
      item.vx *= Math.exp(-2 * clampedDt);
      item.vy *= Math.exp(-2 * clampedDt);
      const clamped = clampToWater(item.x, item.y, 26);
      item.x = clamped.x;
      item.y = clamped.y;
    }

    const distToBow = Math.hypot(item.x - bowX, item.y - bowY);
    if (distToBow <= scoopRadius) {
      if (state.cargo.weight + item.weight <= state.cargo.maxWeight) {
        state.cargo[item.kind] += 1;
        state.cargo.weight += item.weight;
        addFloatingText(state, item.x, item.y - 10, `+${item.weight}kg ${item.kind}`, '#d9e6c3');
        state.trash.splice(i, 1);
        events.scoopedTrash = true;
      } else if (distToBow < scoopRadius * 0.8) {
        // Gently nudge away when cargo is full
        const nx = (item.x - bowX) / (distToBow || 1);
        const ny = (item.y - bowY) / (distToBow || 1);
        item.vx += nx * 35;
        item.vy += ny * 35;
      }
    }
  }

  // Oil slick spreading & Boom/Vacuum collection
  boat.isVacuuming = false;
  boat.vacuumTargetId = null;

  const vacuumRadius = getVacuumRadius(state.upgrades.vacuum);
  const vacuumRate = getVacuumRate(state.upgrades.vacuum);
  const hasCargoSpace = state.cargo.weight < state.cargo.maxWeight - 0.25;

  for (let i = state.oilSlicks.length - 1; i >= 0; i--) {
    const slick = state.oilSlicks[i];
    slick.phase += clampedDt * 0.8;

    // Slight slow spread if untouched
    if (slick.radius < slick.initialRadius * 1.18) {
      slick.radius += 0.22 * clampedDt;
    }

    const dist = Math.hypot(slick.x - boat.x, slick.y - boat.y);
    const inRange = dist <= slick.radius + vacuumRadius * 0.65;

    if (inRange && input.action && hasCargoSpace && boat.battery > 1) {
      boat.isVacuuming = true;
      boat.vacuumTargetId = slick.id;
      const pulled = Math.min(slick.oilUnits, vacuumRate * clampedDt);
      const roomLeft = state.cargo.maxWeight - state.cargo.weight;
      const actualPulled = Math.min(pulled, roomLeft);

      if (actualPulled > 0) {
        slick.oilUnits -= actualPulled;
        slick.radius = Math.max(12, slick.radius - actualPulled * 1.65);
        state.cargo.oil += actualPulled;
        state.cargo.weight = Math.min(state.cargo.maxWeight, state.cargo.weight + actualPulled);
        events.vacuumedOil = true;
      }

      if (slick.oilUnits <= 0.4) {
        addFloatingText(state, slick.x, slick.y, 'Oil Slick Cleared!', '#7ce0c3');
        state.oilSlicks.splice(i, 1);
        events.oilCleared = true;
      }
    }
  }

  // Active Storm Drain Outfall runoff spawning (until Outfall Bio-Filter is installed)
  if (!state.outfallFiltered) {
    state.outfallSpawnTimer -= clampedDt;
    if (state.outfallSpawnTimer <= 0) {
      state.outfallSpawnTimer = 24;
      if (state.trash.length < 40) {
        const kinds: TrashKind[] = ['plastic', 'metal', 'debris'];
        const kind = kinds[state.nextEntityId % kinds.length];
        const spawnX = OUTFALL_POS.interactX - 18 + (Math.random() - 0.5) * 32;
        const spawnY = OUTFALL_POS.interactY + (Math.random() - 0.5) * 44;
        const item = createTrashItem(state.nextEntityId++, kind, spawnX, spawnY, Math.random() * Math.PI * 2);
        item.vx = -28;
        item.vy = (Math.random() - 0.5) * 16;
        state.trash.push(item);
      }
    }
  }

  // Fish movement (active when clarity reaches each fish's threshold)
  for (const fish of state.fish) {
    if (state.clarity < fish.minClarity) continue;
    fish.turnTimer -= clampedDt;
    if (fish.turnTimer <= 0) {
      fish.turnTimer = 1.5 + Math.random() * 2.5;
      fish.angle = normalizeAngle(fish.angle + (Math.random() - 0.5) * 1.4);
    }
    const nx = fish.x + Math.cos(fish.angle) * fish.speed * clampedDt;
    const ny = fish.y + Math.sin(fish.angle) * fish.speed * clampedDt;
    if (isPointInWater(nx, ny, 48)) {
      fish.x = nx;
      fish.y = ny;
    } else {
      fish.angle = normalizeAngle(fish.angle + Math.PI * 0.75);
    }
  }

  // Floating texts
  for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
    const ft = state.floatingTexts[i];
    ft.y -= 24 * clampedDt;
    ft.life -= clampedDt;
    if (ft.life <= 0) {
      state.floatingTexts.splice(i, 1);
    }
  }

  // Recompute basin clarity & check grant milestones
  state.clarity = computeBasinClarity(state);
  for (const milestone of CLARITY_MILESTONES) {
    if (state.clarity >= milestone.threshold && !state.claimedMilestones.includes(milestone.threshold)) {
      state.claimedMilestones.push(milestone.threshold);
      state.credits += milestone.grant;
      events.milestoneAwarded = `${milestone.label} (+${milestone.grant}₵)`;
      setBannerMessage(state, `Grant Awarded: ${milestone.label} (+${milestone.grant}₵)`, 6.5);
    }
  }

  return events;
}

export interface OffloadReceipt {
  plasticCredits: number;
  metalCredits: number;
  debrisCredits: number;
  oilCredits: number;
  totalCredits: number;
  weightCleared: number;
}

/**
 * Unloads all collected cargo at the Recycling Dock and awards Eco-Credits.
 */
export function offloadCargoAtDock(state: GameState): OffloadReceipt {
  const plasticCredits = state.cargo.plastic * 8;
  const metalCredits = state.cargo.metal * 13;
  const debrisCredits = state.cargo.debris * 15;
  const oilCredits = Math.round(state.cargo.oil * 2.2);
  const totalCredits = plasticCredits + metalCredits + debrisCredits + oilCredits;
  const weightCleared = Math.round(state.cargo.weight);

  state.credits += totalCredits;
  state.totalRecycledWeight += weightCleared;
  state.cargo.plastic = 0;
  state.cargo.metal = 0;
  state.cargo.debris = 0;
  state.cargo.oil = 0;
  state.cargo.weight = 0;
  state.boat.battery = state.boat.maxBattery;

  if (totalCredits > 0) {
    addFloatingText(state, DOCK_ZONE.x, DOCK_ZONE.y - 30, `+${totalCredits}₵ Recycled!`, '#f4b860');
  }

  return {
    plasticCredits,
    metalCredits,
    debrisCredits,
    oilCredits,
    totalCredits,
    weightCleared,
  };
}

/**
 * Purchases a boat/tool upgrade at the Boathouse Workshop.
 */
export function purchaseUpgrade(state: GameState, key: UpgradeKey): boolean {
  const current = state.upgrades[key];
  const cost = getUpgradeCost(key, current);
  if (cost === null || state.credits < cost) return false;

  state.credits -= cost;
  state.upgrades[key] = current + 1;

  // Apply updated capacities immediately
  state.cargo.maxWeight = getMaxCargoWeight(state.upgrades.cargo);
  state.boat.maxBattery = getMaxBattery(state.upgrades.battery);
  state.boat.battery = state.boat.maxBattery;
  return true;
}

/**
 * Purchases the Outfall Bio-Filter kit at the Dock (to be installed at the eastern storm drain).
 */
export function purchaseOutfallFilter(state: GameState): boolean {
  if (state.upgrades.outfallFilterOwned || state.credits < OUTFALL_FILTER_COST) return false;
  state.credits -= OUTFALL_FILTER_COST;
  state.upgrades.outfallFilterOwned = true;
  setBannerMessage(state, 'Outfall Bio-Filter loaded! Sail to the eastern storm drain and press [E] to install.', 7);
  return true;
}

/**
 * Installs the purchased Bio-Filter at the eastern storm drain outfall.
 */
export function installOutfallFilter(state: GameState): boolean {
  if (!state.upgrades.outfallFilterOwned || state.outfallFiltered || !state.boat.nearOutfall) {
    return false;
  }
  state.outfallFiltered = true;
  state.clarity = computeBasinClarity(state);
  addFloatingText(state, OUTFALL_POS.interactX, OUTFALL_POS.interactY - 25, 'Outfall Filtered!', '#7ce0c3');
  setBannerMessage(state, 'Storm Drain Bio-Filter installed! Runoff stopped—basin clarity surging.', 6.5);
  return true;
}
