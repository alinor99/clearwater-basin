import type { GameState } from './types';

const SAVE_KEY = 'clearwater-basin:save:v1';

export function saveGameState(state: GameState): void {
  try {
    const payload = {
      version: 1,
      credits: state.credits,
      totalRecycledWeight: state.totalRecycledWeight,
      outfallFiltered: state.outfallFiltered,
      upgrades: state.upgrades,
      claimedMilestones: state.claimedMilestones,
      relics: state.relics,
      cargo: state.cargo,
      trash: state.trash,
      oilSlicks: state.oilSlicks,
      boat: {
        x: state.boat.x,
        y: state.boat.y,
        angle: state.boat.angle,
        battery: state.boat.battery,
      },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota or private-browsing storage errors
  }
}

export function loadSavedState(baseState: GameState): GameState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return baseState;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1) return baseState;

    return {
      ...baseState,
      credits: typeof parsed.credits === 'number' ? parsed.credits : baseState.credits,
      totalRecycledWeight:
        typeof parsed.totalRecycledWeight === 'number' ? parsed.totalRecycledWeight : baseState.totalRecycledWeight,
      outfallFiltered: Boolean(parsed.outfallFiltered),
      upgrades: { ...baseState.upgrades, ...parsed.upgrades },
      claimedMilestones: Array.isArray(parsed.claimedMilestones) ? parsed.claimedMilestones : [],
      relics: Array.isArray(parsed.relics) ? parsed.relics : [],
      cargo: { ...baseState.cargo, ...parsed.cargo },
      trash: Array.isArray(parsed.trash) ? parsed.trash : baseState.trash,
      oilSlicks: Array.isArray(parsed.oilSlicks)
        ? parsed.oilSlicks.map((s: Record<string, unknown>) => ({ ...s, contained: Boolean(s.contained) }))
        : baseState.oilSlicks,
      boat: {
        ...baseState.boat,
        x: typeof parsed.boat?.x === 'number' ? parsed.boat.x : baseState.boat.x,
        y: typeof parsed.boat?.y === 'number' ? parsed.boat.y : baseState.boat.y,
        angle: typeof parsed.boat?.angle === 'number' ? parsed.boat.angle : baseState.boat.angle,
        battery: typeof parsed.boat?.battery === 'number' ? parsed.boat.battery : baseState.boat.battery,
      },
    };
  } catch {
    return baseState;
  }
}

export function clearSavedState(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore storage errors
  }
}
