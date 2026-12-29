import { describe, expect, it } from 'vitest';
import {
  installOutfallFilter,
  offloadCargoAtDock,
  purchaseOutfallFilter,
  purchaseUpgrade,
  stepSimulation,
} from './simulation';
import type { InputState } from './types';
import { OUTFALL_FILTER_COST } from './upgrades';
import { DOCK_ZONE, OUTFALL_POS, createInitialGameState, createTrashItem } from './world';

const IDLE_INPUT: InputState = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  action: false,
  pointerTarget: null,
};

describe('Clearwater Basin simulation', () => {
  it('initializes with murky water, trash, oil slicks, and boat near dock', () => {
    const state = createInitialGameState();
    expect(state.trash.length).toBeGreaterThan(20);
    expect(state.oilSlicks.length).toBe(5);
    expect(state.clarity).toBeLessThan(50);
    expect(state.boat.nearDock).toBe(true);
    expect(state.cargo.weight).toBe(0);
  });

  it('slows the boat down as cargo weight fills', () => {
    const lightState = createInitialGameState();
    lightState.boat.x = 700;
    lightState.boat.y = 500;
    lightState.boat.angle = 0;

    const heavyState = createInitialGameState();
    heavyState.boat.x = 700;
    heavyState.boat.y = 500;
    heavyState.boat.angle = 0;
    heavyState.cargo.weight = heavyState.cargo.maxWeight;

    const forwardInput: InputState = { ...IDLE_INPUT, forward: true };
    for (let i = 0; i < 60; i++) {
      stepSimulation(lightState, forwardInput, 1 / 60);
      stepSimulation(heavyState, forwardInput, 1 / 60);
    }

    const lightSpeed = Math.hypot(lightState.boat.vx, lightState.boat.vy);
    const heavySpeed = Math.hypot(heavyState.boat.vx, heavyState.boat.vy);
    expect(lightSpeed).toBeGreaterThan(heavySpeed * 1.35);
  });

  it('scoops floating trash into cargo and enforces max cargo weight', () => {
    const state = createInitialGameState();
    state.trash = [createTrashItem(999, 'plastic', state.boat.x + 28, state.boat.y, 0)];
    state.boat.angle = 0;

    const events = stepSimulation(state, IDLE_INPUT, 1 / 60);
    expect(events.scoopedTrash).toBe(true);
    expect(state.trash.length).toBe(0);
    expect(state.cargo.plastic).toBe(1);
    expect(state.cargo.weight).toBe(6);

    // Fill cargo to max and verify additional trash is not picked up
    state.cargo.weight = state.cargo.maxWeight;
    state.trash = [createTrashItem(1000, 'metal', state.boat.x + 28, state.boat.y, 0)];
    const fullEvents = stepSimulation(state, IDLE_INPUT, 1 / 60);
    expect(fullEvents.scoopedTrash).toBe(false);
    expect(state.trash.length).toBe(1);
  });

  it('vacuums oil slicks when action is held and clears them', () => {
    const state = createInitialGameState();
    const slick = state.oilSlicks[0];
    slick.oilUnits = 3;
    slick.radius = 24;
    state.boat.x = slick.x - 18;
    state.boat.y = slick.y;
    state.oilSlicks = [slick];

    const actionInput: InputState = { ...IDLE_INPUT, action: true };
    let cleared = false;
    for (let i = 0; i < 60; i++) {
      const ev = stepSimulation(state, actionInput, 1 / 60);
      if (ev.oilCleared) {
        cleared = true;
        break;
      }
    }

    expect(cleared).toBe(true);
    expect(state.oilSlicks.length).toBe(0);
    expect(state.cargo.oil).toBeGreaterThan(2.5);
  });

  it('offloads cargo at dock for Eco-Credits and applies upgrades', () => {
    const state = createInitialGameState();
    state.boat.x = DOCK_ZONE.x;
    state.boat.y = DOCK_ZONE.y;
    state.cargo.plastic = 5;
    state.cargo.metal = 4;
    state.cargo.oil = 20;
    state.cargo.weight = 80;
    state.credits = 0;

    const receipt = offloadCargoAtDock(state);
    expect(receipt.totalCredits).toBe(5 * 8 + 4 * 13 + Math.round(20 * 2.2));
    expect(state.credits).toBe(receipt.totalCredits);
    expect(state.cargo.weight).toBe(0);

    // Purchase cargo upgrade (cost 75)
    const bought = purchaseUpgrade(state, 'cargo');
    expect(bought).toBe(true);
    expect(state.upgrades.cargo).toBe(2);
    expect(state.cargo.maxWeight).toBe(140);
  });

  it('installs the outfall bio-filter to stop runoff and increase clarity', () => {
    const state = createInitialGameState();
    state.credits = OUTFALL_FILTER_COST + 10;
    const beforeClarity = state.clarity;

    expect(purchaseOutfallFilter(state)).toBe(true);
    state.boat.x = OUTFALL_POS.interactX;
    state.boat.y = OUTFALL_POS.interactY;
    stepSimulation(state, IDLE_INPUT, 1 / 60);
    expect(state.boat.nearOutfall).toBe(true);

    expect(installOutfallFilter(state)).toBe(true);
    expect(state.outfallFiltered).toBe(true);
    expect(state.clarity).toBeGreaterThan(beforeClarity);
  });

  it('corrals an oil slick when the Boom Lasso wraps around it and boosts vacuum speed', () => {
    const state = createInitialGameState();
    const slick = state.oilSlicks[0];
    slick.x = 800;
    slick.y = 520;
    slick.radius = 52;
    slick.oilUnits = 30;
    state.oilSlicks = [slick];

    // Deploy boom trail forming a 270-degree ring around the slick
    state.boat.boomDeploying = true;
    state.boomTrail = Array.from({ length: 12 }, (_, idx) => {
      const angle = (idx / 11) * Math.PI * 1.65;
      return {
        x: slick.x + Math.cos(angle) * 75,
        y: slick.y + Math.sin(angle) * 75,
      };
    });
    state.boat.x = slick.x + 75;
    state.boat.y = slick.y;

    const ev = stepSimulation(state, IDLE_INPUT, 1 / 60);
    expect(ev.boomContained).toBe(true);
    expect(slick.contained).toBe(true);
    expect(state.boat.boomDeploying).toBe(false);
  });

  it('applies Sorting Belt bonus multiplier and awards Found Relic credits on offload', () => {
    const state = createInitialGameState();
    state.cargo.plastic = 5; // 40 base
    state.cargo.metal = 4; // 52 base
    state.cargo.weight = 66;
    state.credits = 0;

    const receipt = offloadCargoAtDock(state, 1.5, 'brass-compass');
    expect(receipt.sortBonusCredits).toBe(46);
    expect(receipt.relicBonusCredits).toBe(35);
    expect(receipt.rescuedRelicName).toBe('Brass Pocket Compass');
    expect(state.relics).toContain('brass-compass');
    expect(state.credits).toBe(40 + 52 + 46 + 35);
  });
});
