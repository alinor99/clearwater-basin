import type { GameState } from '../game/types';
import { DOCK_ZONE, OUTFALL_POS, WORLD_HEIGHT, WORLD_WIDTH } from '../game/world';

interface MinimapProps {
  state: GameState;
}

export function Minimap({ state }: MinimapProps) {
  const mapX = (x: number) => 8 + (x / WORLD_WIDTH) * 104;
  const mapY = (y: number) => 16 + (y / WORLD_HEIGHT) * 88;

  const bx = mapX(state.boat.x);
  const by = mapY(state.boat.y);
  const deg = (state.boat.angle * 180) / Math.PI;

  return (
    <div className="minimap-ring" aria-label="Basin Minimap">
      <svg viewBox="0 0 120 120" width="120" height="120">
        {/* Basin water silhouette */}
        <ellipse
          cx="60"
          cy="61"
          rx="44"
          ry="34"
          fill={state.clarity > 70 ? '#2b6764' : '#324d47'}
          stroke="rgba(176, 152, 108, 0.45)"
          strokeWidth="1.5"
        />

        {/* Oil slick blips */}
        {state.oilSlicks.map((s) => (
          <circle
            key={`o-${s.id}`}
            cx={mapX(s.x)}
            cy={mapY(s.y)}
            r={Math.max(2.5, (s.radius / WORLD_WIDTH) * 105)}
            fill="rgba(196, 118, 206, 0.65)"
          />
        ))}

        {/* Trash blips */}
        {state.trash.map((t) => (
          <circle key={`t-${t.id}`} cx={mapX(t.x)} cy={mapY(t.y)} r="1.4" fill="#d9d1a5" opacity="0.85" />
        ))}

        {/* Dock beacon */}
        <circle cx={mapX(DOCK_ZONE.x)} cy={mapY(DOCK_ZONE.y)} r="4" fill="#e8b86b" stroke="#182528" strokeWidth="1" />

        {/* Storm drain outfall beacon */}
        <circle
          cx={mapX(OUTFALL_POS.interactX)}
          cy={mapY(OUTFALL_POS.interactY)}
          r="3.5"
          fill={state.outfallFiltered ? '#5ec7b5' : '#d95d4c'}
          stroke="#182528"
          strokeWidth="1"
        />

        {/* Player boat directional arrow */}
        <g transform={`translate(${bx}, ${by}) rotate(${deg})`}>
          <polygon points="5,0 -3.5,-3 -2,0 -3.5,3" fill="#ffffff" stroke="#111b1d" strokeWidth="0.8" />
        </g>
      </svg>
    </div>
  );
}
