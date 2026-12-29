import {
  Anchor,
  Coins,
  Compass,
  Droplets,
  LifeBuoy,
  Navigation,
  RotateCcw,
  ShieldCheck,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import type { GameState } from '../game/types';
import { Minimap } from './Minimap';

interface HudProps {
  state: GameState;
  muted: boolean;
  onToggleMute: () => void;
  onToggleBoom: () => void;
  onOpenDock: () => void;
  onInstallFilter: () => void;
  onReset: () => void;
}

export function Hud({
  state,
  muted,
  onToggleMute,
  onToggleBoom,
  onOpenDock,
  onInstallFilter,
  onReset,
}: HudProps) {
  const batteryPct = Math.round((state.boat.battery / state.boat.maxBattery) * 100);
  const cargoPct = Math.round((state.cargo.weight / state.cargo.maxWeight) * 100);
  const windDeg = Math.round((state.windAngle * 180) / Math.PI) + 90;
  const windKnots = Math.round(state.windStrength * 0.7);

  const objective =
    state.clarity >= 98
      ? 'Basin Restored! Enjoy the clear waters.'
      : state.upgrades.outfallFilterOwned && !state.outfallFiltered
        ? 'Sail to the eastern storm drain to install the Bio-Filter'
        : state.cargo.weight >= state.cargo.maxWeight * 0.85
          ? 'Cargo nearly full — return to the Recycling Dock'
          : `Clean Polluted Cove (${state.trash.length} debris · ${state.oilSlicks.length} oil slicks)`;

  return (
    <div className="hud-layer">
      {/* Top Row */}
      <div className="hud-row">
        <div className="hud-card title-card">
          <div className="compass-badge" aria-hidden="true">
            <Compass size={22} />
          </div>
          <div>
            <h2 className="game-title">CLEARWATER BASIN</h2>
            <p className="objective-text">{objective}</p>
            <div style={{ marginTop: 6, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="wind-pill" title="Current breeze direction & drift">
                <Wind size={12} color="#5ec7b5" />
                <Navigation
                  size={11}
                  color="#e8b86b"
                  style={{ transform: `rotate(${windDeg}deg)`, transition: 'transform 200ms ease' }}
                />
                {windKnots} kn breeze
              </span>
            </div>
          </div>
        </div>

        <div className="hud-card metrics-card">
          <div>
            <div className="metric-header">
              <span>Zone Clarity</span>
              <span className="metric-value" style={{ color: '#5ec7b5' }}>
                {state.clarity}%
              </span>
            </div>
            <div className="bar-track">
              <div className="bar-fill bar-fill--clarity" style={{ width: `${state.clarity}%` }} />
            </div>
          </div>

          <div>
            <div className="metric-header">
              <span>Battery</span>
              <span className="metric-value">{batteryPct}%</span>
            </div>
            <div className="bar-track">
              <div className="bar-fill bar-fill--battery" style={{ width: `${batteryPct}%` }} />
            </div>
          </div>

          <div className="credits-row">
            <span className="credits-pill" title="Eco-Credits">
              <Coins size={15} />
              {state.credits}₵
            </span>
            <div className="icon-actions">
              <button
                type="button"
                className="icon-btn"
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                title={muted ? 'Unmute audio' : 'Mute audio'}
              >
                {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={onReset}
                aria-label="Reset basin"
                title="Reset basin progress"
              >
                <RotateCcw size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Center Action Prompts & Toast */}
      <div className="center-prompts">
        {state.lastEventMessage && <div className="toast-banner">{state.lastEventMessage}</div>}

        {state.boat.nearDock && (
          <button type="button" className="action-cta" onClick={onOpenDock}>
            <Anchor size={16} />
            {state.cargo.weight > 0.4
              ? `Dock & Sort Haul (${Math.round(state.cargo.weight)} kg) [E]`
              : 'Open Boathouse Workshop [E]'}
          </button>
        )}

        {state.boat.nearOutfall && state.upgrades.outfallFilterOwned && !state.outfallFiltered && (
          <button type="button" className="action-cta" onClick={onInstallFilter}>
            <ShieldCheck size={16} />
            Install Outfall Bio-Filter [E]
          </button>
        )}
      </div>

      {/* Bottom Row */}
      <div className="hud-row hud-row--bottom">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
          <button
            type="button"
            className={`boom-btn ${state.boat.boomDeploying ? 'boom-btn--active' : ''}`}
            onClick={onToggleBoom}
            title="Deploy floating containment boom to circle oil slicks"
          >
            <LifeBuoy size={15} />
            {state.boat.boomDeploying ? 'Retract Boom Lasso [B]' : 'Deploy Boom Lasso [B]'}
          </button>

          <div className="hud-card cargo-card">
            <div className="metric-header">
              <span>Cargo Hold</span>
              <span className="metric-value">
                {Math.round(state.cargo.weight)} / {state.cargo.maxWeight} kg
              </span>
            </div>
            <div className="bar-track">
              <div className="bar-fill bar-fill--cargo" style={{ width: `${Math.min(100, cargoPct)}%` }} />
            </div>
            <div className="cargo-breakdown">
              <span className="cargo-chip" title="Plastic">
                🧴 {state.cargo.plastic}
              </span>
              <span className="cargo-chip" title="Metal">
                🥫 {state.cargo.metal}
              </span>
              <span className="cargo-chip" title="Debris">
                🪵 {state.cargo.debris}
              </span>
              <span className="cargo-chip" title="Oil Skimmed">
                <Droplets size={13} color="#c476ce" /> {Math.round(state.cargo.oil)}L
              </span>
            </div>
          </div>
        </div>

        <div className="minimap-wrap">
          <Minimap state={state} />
          <div className="controls-hint">
            <span className="kbd">WASD</span> / Drag · <span className="kbd">SPACE</span> Skim &amp; Vacuum ·{' '}
            <span className="kbd">B</span> Boom Lasso · <span className="kbd">E</span> Dock
          </div>
        </div>
      </div>
    </div>
  );
}
