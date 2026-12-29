import type { GameState, OilSlick, TrashItem } from '../game/types';
import { getScoopRadius } from '../game/upgrades';
import { DOCK_ZONE, OUTFALL_POS, WORLD_HEIGHT, WORLD_WIDTH, isPointInWater } from '../game/world';

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpColor(hexA: string, hexB: string, t: number): string {
  const cA = parseInt(hexA.slice(1), 16);
  const cB = parseInt(hexB.slice(1), 16);
  const r = Math.round(lerp((cA >> 16) & 255, (cB >> 16) & 255, t));
  const g = Math.round(lerp((cA >> 8) & 255, (cB >> 8) & 255, t));
  const b = Math.round(lerp(cA & 255, cB & 255, t));
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Computes the smooth camera centered on the boat, clamped to world bounds.
 */
export function updateCamera(
  cam: CameraState,
  state: GameState,
  viewWidth: number,
  viewHeight: number,
  dt: number,
): void {
  const targetZoom = Math.max(0.72, Math.min(1.12, Math.min(viewWidth / 1080, viewHeight / 680)));
  cam.zoom = lerp(cam.zoom, targetZoom, Math.min(1, dt * 6));

  const halfW = viewWidth / (2 * cam.zoom);
  const halfH = viewHeight / (2 * cam.zoom);

  const desiredX = Math.max(halfW, Math.min(WORLD_WIDTH - halfW, state.boat.x));
  const desiredY = Math.max(halfH, Math.min(WORLD_HEIGHT - halfH, state.boat.y));

  cam.x = lerp(cam.x, Number.isFinite(desiredX) ? desiredX : WORLD_WIDTH / 2, Math.min(1, dt * 5.5));
  cam.y = lerp(cam.y, Number.isFinite(desiredY) ? desiredY : WORLD_HEIGHT / 2, Math.min(1, dt * 5.5));
}

/**
 * Converts screen coordinates to world coordinates for click/touch steering.
 */
export function screenToWorld(
  screenX: number,
  screenY: number,
  cam: CameraState,
  viewWidth: number,
  viewHeight: number,
): { x: number; y: number } {
  return {
    x: (screenX - viewWidth / 2) / cam.zoom + cam.x,
    y: (screenY - viewHeight / 2) / cam.zoom + cam.y,
  };
}

function traceShorePath(ctx: CanvasRenderingContext2D, margin = 0): void {
  const cx = WORLD_WIDTH * 0.5;
  const cy = WORLD_HEIGHT * 0.52;
  const rx = 645 - margin;
  const ry = 415 - margin;
  const steps = 96;

  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    const coveMod =
      1 +
      0.055 * Math.sin(angle * 3 + 0.6) +
      0.035 * Math.cos(angle * 5 - 1.1) -
      0.04 * Math.sin(angle * 2 + 2.2);
    const px = cx + Math.cos(angle) * rx * coveMod;
    const py = cy + Math.sin(angle) * ry * coveMod;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawWaterAndShore(ctx: CanvasRenderingContext2D, state: GameState): void {
  const clarityT = Math.max(0, Math.min(1, (state.clarity - 20) / 80));

  // Mossy surrounding coastal terrain
  const landGrad = ctx.createLinearGradient(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  landGrad.addColorStop(0, '#3e4d34');
  landGrad.addColorStop(0.5, '#4b5739');
  landGrad.addColorStop(1, '#343f2c');
  ctx.fillStyle = landGrad;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  // Subtle earthen bank rim outside the water
  ctx.save();
  traceShorePath(ctx, -26);
  ctx.fillStyle = '#6f6249';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(42, 52, 34, 0.7)';
  ctx.stroke();
  ctx.restore();

  // Clip to the basin water shape
  ctx.save();
  traceShorePath(ctx, 0);
  ctx.clip();

  // Base water gradient: western dock shallows clear emerald -> eastern cove murky olive-slate
  const westColor = lerpColor('#2d5955', '#347d75', clarityT);
  const midColor = lerpColor('#395348', '#2c6d6c', clarityT);
  const eastColor = lerpColor('#4a4f38', '#337571', clarityT);

  const waterGrad = ctx.createLinearGradient(150, 200, WORLD_WIDTH - 150, WORLD_HEIGHT - 150);
  waterGrad.addColorStop(0, westColor);
  waterGrad.addColorStop(0.5, midColor);
  waterGrad.addColorStop(1, eastColor);
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  // Shallow sandy shelf glow around perimeter
  traceShorePath(ctx, 18);
  ctx.lineWidth = 44;
  ctx.strokeStyle = `rgba(130, 148, 118, ${0.14 + clarityT * 0.14})`;
  ctx.stroke();

  // Submerged pebbles visible as clarity improves
  const pebbleAlpha = 0.08 + clarityT * 0.28;
  ctx.fillStyle = `rgba(25, 42, 40, ${pebbleAlpha})`;
  for (let i = 0; i < 65; i++) {
    const px = 220 + ((i * 197) % 1160);
    const py = 180 + ((i * 131) % 700);
    if (!isPointInWater(px, py, 30)) continue;
    const pr = 4 + (i % 7);
    ctx.beginPath();
    ctx.ellipse(px, py, pr * 1.3, pr * 0.85, (i % 5) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Localized murky plume around unfiltered outfall
  if (!state.outfallFiltered) {
    const plumeGrad = ctx.createRadialGradient(
      OUTFALL_POS.interactX,
      OUTFALL_POS.interactY,
      15,
      OUTFALL_POS.interactX - 80,
      OUTFALL_POS.interactY,
      260,
    );
    plumeGrad.addColorStop(0, 'rgba(92, 86, 52, 0.72)');
    plumeGrad.addColorStop(0.55, 'rgba(78, 79, 50, 0.36)');
    plumeGrad.addColorStop(1, 'rgba(78, 79, 50, 0)');
    ctx.fillStyle = plumeGrad;
    ctx.fillRect(960, 220, 560, 560);
  }

  // Gentle water ripple strokes (wind-aligned)
  ctx.strokeStyle = `rgba(195, 225, 218, ${0.07 + clarityT * 0.08})`;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 36; i++) {
    const rx = 200 + ((i * 223 + state.time * 9) % 1200);
    const ry = 180 + ((i * 157) % 700);
    const len = 18 + (i % 4) * 8;
    const waveY = Math.sin(state.time * 1.5 + i) * 2.5;
    ctx.beginPath();
    ctx.moveTo(rx, ry + waveY);
    ctx.quadraticCurveTo(rx + len * 0.5, ry - 3 + waveY, rx + len, ry + waveY);
    ctx.stroke();
  }

  // Returning fish shadows beneath clear water
  for (const fish of state.fish) {
    if (state.clarity < fish.minClarity) continue;
    const visibility = Math.min(0.68, 0.25 + (state.clarity - fish.minClarity) * 0.015);
    ctx.save();
    ctx.translate(fish.x, fish.y);
    ctx.rotate(fish.angle);
    ctx.fillStyle = `rgba(18, 42, 42, ${visibility})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, fish.size * 1.4, fish.size * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tail flick
    const flick = Math.sin(state.time * 9 + fish.id) * 2.2;
    ctx.beginPath();
    ctx.moveTo(-fish.size * 1.2, 0);
    ctx.lineTo(-fish.size * 2.1, -fish.size * 0.5 + flick);
    ctx.lineTo(-fish.size * 2.1, fish.size * 0.5 + flick);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();

  // Shoreline dark ink contour (painterly Dredge-style linework)
  ctx.save();
  traceShorePath(ctx, 0);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(26, 33, 24, 0.75)';
  ctx.stroke();
  ctx.restore();
}

function drawOilSlick(ctx: CanvasRenderingContext2D, slick: OilSlick, time: number, isTarget: boolean): void {
  ctx.save();
  ctx.translate(slick.x, slick.y);

  // Dark petroleum base blob
  const grad = ctx.createRadialGradient(0, 0, slick.radius * 0.15, 0, 0, slick.radius);
  grad.addColorStop(0, 'rgba(28, 30, 34, 0.72)');
  grad.addColorStop(0.6, 'rgba(42, 46, 48, 0.52)');
  grad.addColorStop(1, 'rgba(42, 46, 48, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const wobble = 1 + 0.12 * Math.sin(a * 3 + slick.phase) + 0.08 * Math.cos(a * 5 - time * 0.6);
    const r = slick.radius * wobble;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();

  // Iridescent sheen bands (magenta / teal / amber shimmer)
  const sheenColors = [
    'rgba(186, 108, 198, 0.34)',
    'rgba(86, 206, 198, 0.32)',
    'rgba(228, 184, 92, 0.28)',
  ];
  sheenColors.forEach((col, idx) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(2, slick.radius * 0.11);
    ctx.beginPath();
    const startA = slick.phase + idx * 2.1;
    ctx.arc(
      Math.cos(startA) * slick.radius * 0.14,
      Math.sin(startA) * slick.radius * 0.14,
      slick.radius * (0.42 + idx * 0.14),
      startA,
      startA + Math.PI * 1.15,
    );
    ctx.stroke();
  });

  // Latched containment collar if corralled by Boom Lasso, or active vacuum dashed ring
  if (slick.contained) {
    ctx.strokeStyle = '#e8b86b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, slick.radius + 6, 0, Math.PI * 2);
    ctx.stroke();

    // Floating amber collar buoys
    const buoyCount = Math.max(8, Math.round(slick.radius / 7));
    for (let i = 0; i < buoyCount; i++) {
      const a = (i / buoyCount) * Math.PI * 2 + time * 0.25;
      const bx = Math.cos(a) * (slick.radius + 6);
      const by = Math.sin(a) * (slick.radius + 6);
      ctx.fillStyle = i % 2 === 0 ? '#f4b860' : '#5ec7b5';
      ctx.strokeStyle = '#1b2626';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (isTarget) {
    ctx.strokeStyle = '#f4b860';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -time * 28;
    ctx.beginPath();
    ctx.arc(0, 0, slick.radius + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function drawTrashItem(ctx: CanvasRenderingContext2D, item: TrashItem, time: number): void {
  const bob = Math.sin(time * 2.4 + item.id) * 1.8;
  ctx.save();
  ctx.translate(item.x, item.y + bob);
  ctx.rotate(item.rotation);

  // Water contact shadow
  ctx.fillStyle = 'rgba(15, 22, 20, 0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 10, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (item.kind === 'plastic') {
    // Weathered plastic bottle
    ctx.fillStyle = '#8ec5d6';
    ctx.strokeStyle = '#24363c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-8, -4.5, 14, 9, 3);
    ctx.fill();
    ctx.stroke();
    // Bottle cap
    ctx.fillStyle = '#c8553d';
    ctx.fillRect(6, -2.5, 3.5, 5);
  } else if (item.kind === 'metal') {
    // Rusted tin / oil can
    ctx.fillStyle = '#b45c3c';
    ctx.strokeStyle = '#2d1c16';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-7, -5, 14, 10, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d8b48a';
    ctx.fillRect(-3, -4, 4, 8);
  } else {
    // Tangled driftwood & scrap bundle
    ctx.fillStyle = '#735a42';
    ctx.strokeStyle = '#292118';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-11, -4, 22, 8, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#536c45';
    ctx.beginPath();
    ctx.arc(-2, -1, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawDockAndBoathouse(ctx: CanvasRenderingContext2D, state: GameState): void {
  const time = state.time;

  // Docking zone indicator ring in the water
  ctx.save();
  const pulse = 0.55 + 0.45 * Math.sin(time * 2.8);
  ctx.strokeStyle = state.boat.nearDock
    ? 'rgba(124, 224, 195, 0.85)'
    : `rgba(244, 184, 96, ${0.24 + pulse * 0.2})`;
  ctx.lineWidth = state.boat.nearDock ? 3 : 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.arc(DOCK_ZONE.x, DOCK_ZONE.y, DOCK_ZONE.radius * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Timber pier extending from NW bank
  ctx.save();
  ctx.translate(225, 210);
  ctx.rotate(0.58);

  // Pier shadow on water
  ctx.fillStyle = 'rgba(12, 22, 22, 0.42)';
  ctx.fillRect(-10, 12, 168, 72);

  // Weathered timber planks
  ctx.fillStyle = '#7d6247';
  ctx.strokeStyle = '#2b2117';
  ctx.lineWidth = 2;
  ctx.fillRect(-16, 0, 164, 68);
  ctx.strokeRect(-16, 0, 164, 68);

  ctx.strokeStyle = 'rgba(42, 30, 18, 0.55)';
  ctx.lineWidth = 1.4;
  for (let x = -4; x < 145; x += 14) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 68);
    ctx.stroke();
  }

  // Timber pilings
  const pilings = [
    [10, 4],
    [76, 4],
    [142, 4],
    [10, 64],
    [76, 64],
    [142, 64],
  ];
  for (const [px, py] of pilings) {
    ctx.fillStyle = '#4e3a28';
    ctx.strokeStyle = '#1f160e';
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Recycling bins on pier
  const binColors = ['#3f6b8c', '#4b7a52', '#c48d3f'];
  binColors.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.strokeStyle = '#1e2422';
    ctx.lineWidth = 1.5;
    ctx.fillRect(72 + i * 18, 10, 14, 16);
    ctx.strokeRect(72 + i * 18, 10, 14, 16);
  });

  // Boathouse weathered corrugated roof
  ctx.fillStyle = '#4e635a';
  ctx.strokeStyle = '#1f2824';
  ctx.lineWidth = 2.5;
  ctx.fillRect(-44, -28, 104, 88);
  ctx.strokeRect(-44, -28, 104, 88);

  // Corrugated rust & roof ridge line
  ctx.strokeStyle = 'rgba(158, 92, 58, 0.45)';
  ctx.lineWidth = 3;
  for (let rx = -34; rx < 56; rx += 14) {
    ctx.beginPath();
    ctx.moveTo(rx, -26);
    ctx.lineTo(rx, 58);
    ctx.stroke();
  }
  ctx.strokeStyle = '#24302b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-44, 16);
  ctx.lineTo(60, 16);
  ctx.stroke();

  // Warm amber boathouse lantern glow
  const flicker = 0.88 + 0.12 * Math.sin(time * 7.5);
  const lanternX = 62;
  const lanternY = 44;
  const glow = ctx.createRadialGradient(lanternX, lanternY, 3, lanternX, lanternY, 68 * flicker);
  glow.addColorStop(0, 'rgba(255, 208, 118, 0.82)');
  glow.addColorStop(0.4, 'rgba(244, 174, 82, 0.28)');
  glow.addColorStop(1, 'rgba(244, 174, 82, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(lanternX, lanternY, 68, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(lanternX, lanternY, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawOutfall(ctx: CanvasRenderingContext2D, state: GameState): void {
  ctx.save();
  ctx.translate(OUTFALL_POS.x, OUTFALL_POS.y);

  // Concrete headwall
  ctx.fillStyle = '#7b7c74';
  ctx.strokeStyle = '#2c2d28';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-24, -56, 56, 112, 4);
  ctx.fill();
  ctx.stroke();

  // Culvert opening
  ctx.fillStyle = '#252822';
  ctx.beginPath();
  ctx.ellipse(-18, 0, 12, 28, 0, 0, Math.PI * 2);
  ctx.fill();

  // Grate bars or Installed Bio-Filter Mat
  if (state.outfallFiltered) {
    ctx.fillStyle = '#3f8c73';
    ctx.strokeStyle = '#1b3d32';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-34, -30, 18, 60, 5);
    ctx.fill();
    ctx.stroke();

    // Clean water ripples
    const r = 18 + ((state.time * 16) % 34);
    ctx.strokeStyle = `rgba(124, 224, 195, ${Math.max(0, 0.55 - r / 65)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-36, 0, r, Math.PI * 0.65, Math.PI * 1.35);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#4f5249';
    ctx.lineWidth = 2;
    for (let y = -18; y <= 18; y += 9) {
      ctx.beginPath();
      ctx.moveTo(-26, y);
      ctx.lineTo(-10, y);
      ctx.stroke();
    }

    // Murky runoff foam stream
    const foamPulse = 0.7 + 0.3 * Math.sin(state.time * 5);
    ctx.fillStyle = `rgba(164, 152, 104, ${0.48 * foamPulse})`;
    ctx.beginPath();
    ctx.ellipse(-42, 0, 26, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // If player owns the filter, pulse a target ring
    if (state.upgrades.outfallFilterOwned) {
      ctx.strokeStyle = '#7ce0c3';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(-100, 0, 52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  ctx.restore();
}

function drawEnvironmentProps(ctx: CanvasRenderingContext2D, state: GameState): void {
  // Lily pads
  for (const cluster of state.lilies) {
    ctx.save();
    ctx.translate(cluster.x, cluster.y);
    for (let i = 0; i < 4; i++) {
      const a = cluster.seed + i * 1.6;
      const dist = i === 0 ? 0 : cluster.radius * 0.45;
      const lx = Math.cos(a) * dist;
      const ly = Math.sin(a) * dist;
      const lr = 11 + (i % 3) * 3;
      ctx.fillStyle = '#466b46';
      ctx.strokeStyle = '#223824';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.arc(lx, ly, lr, a + 0.35, a + Math.PI * 2 - 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    if (cluster.hasFlower && state.clarity >= 45) {
      ctx.fillStyle = '#f2e4b0';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Mossy rocks
  for (const rock of state.rocks) {
    ctx.save();
    ctx.translate(rock.x, rock.y);
    // Waterline foam ring
    ctx.strokeStyle = 'rgba(204, 224, 214, 0.28)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 2, rock.radius + 4, rock.radius * 0.8 + 4, 0.2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#5c6158';
    ctx.strokeStyle = '#252924';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, rock.radius, rock.radius * 0.78, rock.seed * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Moss cap
    ctx.fillStyle = '#5b7045';
    ctx.beginPath();
    ctx.ellipse(-rock.radius * 0.2, -rock.radius * 0.15, rock.radius * 0.55, rock.radius * 0.36, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Cattail reed patches
  for (const patch of state.reeds) {
    ctx.save();
    ctx.translate(patch.x, patch.y);
    // Shallow muddy bed
    ctx.fillStyle = 'rgba(66, 76, 46, 0.34)';
    ctx.beginPath();
    ctx.arc(0, 0, patch.radius, 0, Math.PI * 2);
    ctx.fill();

    const sway = Math.sin(state.time * 1.4 + patch.seed) * 4;
    for (let i = 0; i < patch.stalkCount; i++) {
      const a = (i / patch.stalkCount) * Math.PI * 2 + patch.seed;
      const r = ((i * 29) % 100) / 100 * (patch.radius * 0.85);
      const sx = Math.cos(a) * r;
      const sy = Math.sin(a) * r;

      ctx.strokeStyle = i % 3 === 0 ? '#6a7c45' : '#4a5e35';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + sway * 0.8, sy - 14 - (i % 5) * 2);
      ctx.stroke();

      if (i % 4 === 0) {
        ctx.fillStyle = '#6b4528';
        ctx.beginPath();
        ctx.ellipse(sx + sway * 0.8, sy - 14 - (i % 5) * 2, 2.3, 5, 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

function drawBoat(ctx: CanvasRenderingContext2D, state: GameState): void {
  const { boat, cargo, upgrades, time } = state;

  // Vacuum suction tether line if vacuuming an oil slick
  if (boat.isVacuuming && boat.vacuumTargetId !== null) {
    const target = state.oilSlicks.find((s) => s.id === boat.vacuumTargetId);
    if (target) {
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 184, 96, 0.78)';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = time * 42;
      ctx.beginPath();
      ctx.moveTo(boat.x, boat.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  ctx.save();
  ctx.translate(boat.x, boat.y);
  ctx.rotate(boat.angle);

  // Bow Skimmer Net (scales with scoop upgrade)
  const scoopHalfW = Math.min(28, getScoopRadius(upgrades.scoop) * 0.48);
  const scoopReach = boat.isSkimming ? 40 : 34;

  ctx.fillStyle = boat.isSkimming ? 'rgba(124, 224, 195, 0.24)' : 'rgba(210, 224, 218, 0.15)';
  ctx.strokeStyle = boat.isSkimming ? '#7ce0c3' : '#b8c4bc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(19, -11);
  ctx.lineTo(scoopReach, -scoopHalfW);
  ctx.lineTo(scoopReach + 5, 0);
  ctx.lineTo(scoopReach, scoopHalfW);
  ctx.lineTo(19, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Hull shadow
  ctx.fillStyle = 'rgba(10, 18, 18, 0.42)';
  ctx.beginPath();
  ctx.ellipse(-2, 4, 28, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  // Weathered teal-and-rust utility hull
  ctx.fillStyle = '#3d6e70';
  ctx.strokeStyle = '#1b2626';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(26, 0);
  ctx.quadraticCurveTo(16, -15, -18, -14);
  ctx.lineTo(-24, -10);
  ctx.lineTo(-24, 10);
  ctx.lineTo(-18, 14);
  ctx.quadraticCurveTo(16, 15, 26, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Rust trim stripe
  ctx.strokeStyle = '#a85a3a';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(21, 0);
  ctx.quadraticCurveTo(12, -11, -18, -10.5);
  ctx.moveTo(21, 0);
  ctx.quadraticCurveTo(12, 11, -18, 10.5);
  ctx.stroke();

  // Stern cargo bay (fills visually with cargo weight!)
  ctx.fillStyle = '#5f5344';
  ctx.fillRect(-19, -8, 15, 16);
  const fillRatio = cargo.maxWeight > 0 ? cargo.weight / cargo.maxWeight : 0;
  if (fillRatio > 0.05) {
    ctx.fillStyle = '#9aa678';
    ctx.fillRect(-17, -6, 11 * Math.min(1, fillRatio), 12);
  }

  // Wheelhouse cabin + solar panel roof
  ctx.fillStyle = '#d3cbb8';
  ctx.strokeStyle = '#242c2a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-2, -8.5, 14, 17, 2.5);
  ctx.fill();
  ctx.stroke();

  // Blue-slate solar panel on cabin roof
  ctx.fillStyle = '#2d4b5e';
  ctx.fillRect(1, -5.5, 8, 11);
  ctx.strokeStyle = '#6da1b8';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(5, -5.5);
  ctx.lineTo(5, 5.5);
  ctx.moveTo(1, 0);
  ctx.lineTo(9, 0);
  ctx.stroke();

  // Warm bow headlight when moving or skimming
  ctx.fillStyle = 'rgba(255, 220, 140, 0.85)';
  ctx.beginPath();
  ctx.arc(23, 0, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawBoomTrail(ctx: CanvasRenderingContext2D, state: GameState): void {
  if (!state.boat.boomDeploying || state.boomTrail.length === 0) return;

  const nodes = state.boomTrail;
  const sternX = state.boat.x - Math.cos(state.boat.angle) * 24;
  const sternY = state.boat.y - Math.sin(state.boat.angle) * 24;

  ctx.save();
  // Floating containment cable
  ctx.strokeStyle = 'rgba(244, 184, 96, 0.88)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(nodes[0].x, nodes[0].y);
  for (let i = 1; i < nodes.length; i++) {
    ctx.lineTo(nodes[i].x, nodes[i].y);
  }
  ctx.lineTo(sternX, sternY);
  ctx.stroke();

  // Subtle dashed closing guide line back to first buoy
  if (nodes.length >= 5) {
    ctx.strokeStyle = 'rgba(124, 224, 195, 0.42)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(sternX, sternY);
    ctx.lineTo(nodes[0].x, nodes[0].y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Individual floating amber-and-slate buoys
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    ctx.fillStyle = i === 0 ? '#7ce0c3' : '#f4b860';
    ctx.strokeStyle = '#1b2626';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(n.x, n.y, i === 0 ? 5.2 : 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawWindStreaks(ctx: CanvasRenderingContext2D, state: GameState): void {
  if (state.windStreaks.length === 0) return;
  const cos = Math.cos(state.windAngle);
  const sin = Math.sin(state.windAngle);

  ctx.save();
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  for (const ws of state.windStreaks) {
    const progress = ws.life / ws.maxLife;
    const alpha = Math.sin(progress * Math.PI) * 0.28;
    if (alpha <= 0.01) continue;
    ctx.strokeStyle = `rgba(218, 236, 232, ${alpha})`;
    ctx.beginPath();
    ctx.moveTo(ws.x, ws.y);
    ctx.lineTo(ws.x + cos * ws.length, ws.y + sin * ws.length);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderGameFrame(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cam: CameraState,
  viewWidth: number,
  viewHeight: number,
): void {
  ctx.save();
  ctx.clearRect(0, 0, viewWidth, viewHeight);

  // Apply camera transform
  ctx.translate(viewWidth / 2, viewHeight / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  drawWaterAndShore(ctx, state);

  // Boat wake rings
  for (const w of state.wakes) {
    ctx.strokeStyle = `rgba(220, 236, 232, ${Math.max(0, w.alpha)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Oil slicks
  for (const slick of state.oilSlicks) {
    drawOilSlick(ctx, slick, state.time, state.boat.vacuumTargetId === slick.id);
  }

  // Floating trash
  for (const item of state.trash) {
    drawTrashItem(ctx, item, state.time);
  }

  drawEnvironmentProps(ctx, state);
  drawDockAndBoathouse(ctx, state);
  drawOutfall(ctx, state);
  drawBoomTrail(ctx, state);
  drawBoat(ctx, state);
  drawWindStreaks(ctx, state);

  // Floating feedback text
  ctx.font = '600 14px Inter, sans-serif';
  ctx.textAlign = 'center';
  for (const ft of state.floatingTexts) {
    const alpha = Math.max(0, ft.life / ft.maxLife);
    ctx.fillStyle = `rgba(14, 22, 22, ${alpha * 0.75})`;
    ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
    ctx.fillStyle = ft.color;
    ctx.globalAlpha = alpha;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.globalAlpha = 1;
  }

  ctx.restore();

  // Atmospheric coastal golden-overcast vignette (screen space)
  const vignette = ctx.createRadialGradient(
    viewWidth * 0.5,
    viewHeight * 0.48,
    Math.min(viewWidth, viewHeight) * 0.34,
    viewWidth * 0.5,
    viewHeight * 0.5,
    Math.max(viewWidth, viewHeight) * 0.72,
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(13, 21, 20, 0.48)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, viewWidth, viewHeight);
}
