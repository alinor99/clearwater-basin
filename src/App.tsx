import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { clearSavedState, loadSavedState, saveGameState } from './game/save';
import {
  installOutfallFilter,
  offloadCargoAtDock,
  purchaseOutfallFilter,
  purchaseUpgrade,
  stepSimulation,
  toggleBoomDeploy,
  type OffloadReceipt,
} from './game/simulation';
import type { GameState, InputState } from './game/types';
import { getBaseSpeed, type UpgradeKey } from './game/upgrades';
import { createInitialGameState } from './game/world';
import { renderGameFrame, screenToWorld, updateCamera, type CameraState } from './render/renderer';
import { DockShop } from './ui/DockShop';
import { Hud } from './ui/Hud';

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<GameState>(loadSavedState(createInitialGameState()));
  const cameraRef = useRef<CameraState>({
    x: stateRef.current.boat.x,
    y: stateRef.current.boat.y,
    zoom: 0.95,
  });
  const inputRef = useRef<InputState>({
    forward: false,
    backward: false,
    left: false,
    right: false,
    action: false,
    pointerTarget: null,
  });

  const [hudState, setHudState] = useState<GameState>(() => ({ ...stateRef.current }));
  const [shopOpen, setShopOpen] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<OffloadReceipt | null>(null);
  const [muted, setMuted] = useState(false);

  const shopOpenRef = useRef(shopOpen);
  shopOpenRef.current = shopOpen;

  const syncHud = useCallback(() => {
    const s = stateRef.current;
    setHudState({
      ...s,
      boat: { ...s.boat },
      cargo: { ...s.cargo },
      upgrades: { ...s.upgrades },
      relics: [...s.relics],
      trash: s.trash,
      oilSlicks: s.oilSlicks,
    });
  }, []);

  const handleOpenDock = useCallback(() => {
    const s = stateRef.current;
    if (!s.boat.nearDock) return;
    s.boat.battery = s.boat.maxBattery;
    s.boat.boomDeploying = false;
    s.boomTrail = [];
    if (s.cargo.weight <= 0.4) {
      setLastReceipt(null);
    }
    soundEngine.playDockChime();
    setShopOpen(true);
    syncHud();
  }, [syncHud]);

  const handleCompleteOffload = useCallback(
    (bonusMultiplier: number, rescuedRelicId: string | null) => {
      const s = stateRef.current;
      const receipt = offloadCargoAtDock(s, bonusMultiplier, rescuedRelicId);
      setLastReceipt(receipt);
      soundEngine.playDockChime();
      saveGameState(s);
      syncHud();
    },
    [syncHud],
  );

  const handleToggleBoom = useCallback(() => {
    const s = stateRef.current;
    toggleBoomDeploy(s);
    syncHud();
  }, [syncHud]);

  const handleInstallFilter = useCallback(() => {
    const s = stateRef.current;
    if (installOutfallFilter(s)) {
      soundEngine.playOilCleared();
      saveGameState(s);
      syncHud();
    }
  }, [syncHud]);

  const handleBuyUpgrade = useCallback(
    (key: UpgradeKey) => {
      const s = stateRef.current;
      if (purchaseUpgrade(s, key)) {
        soundEngine.playDockChime();
        saveGameState(s);
        syncHud();
      }
    },
    [syncHud],
  );

  const handleBuyOutfallFilter = useCallback(() => {
    const s = stateRef.current;
    if (purchaseOutfallFilter(s)) {
      soundEngine.playDockChime();
      saveGameState(s);
      syncHud();
    }
  }, [syncHud]);

  const handleReset = useCallback(() => {
    clearSavedState();
    stateRef.current = createInitialGameState();
    cameraRef.current.x = stateRef.current.boat.x;
    cameraRef.current.y = stateRef.current.boat.y;
    setLastReceipt(null);
    setShopOpen(false);
    syncHud();
  }, [syncHud]);

  const handleToggleMute = useCallback(() => {
    setMuted(soundEngine.toggleMute());
  }, []);

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (shopOpenRef.current) return;
      const key = e.key.toLowerCase();
      if (key === 'w' || key === 'arrowup') inputRef.current.forward = true;
      if (key === 's' || key === 'arrowdown') inputRef.current.backward = true;
      if (key === 'a' || key === 'arrowleft') inputRef.current.left = true;
      if (key === 'd' || key === 'arrowright') inputRef.current.right = true;
      if (key === ' ' || key === 'shift') {
        e.preventDefault();
        inputRef.current.action = true;
      }
      if (key === 'b' && !e.repeat) {
        handleToggleBoom();
      }
      if (key === 'e' && !e.repeat) {
        const s = stateRef.current;
        if (s.boat.nearDock) {
          handleOpenDock();
        } else if (s.boat.nearOutfall && s.upgrades.outfallFilterOwned && !s.outfallFiltered) {
          handleInstallFilter();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 'w' || key === 'arrowup') inputRef.current.forward = false;
      if (key === 's' || key === 'arrowdown') inputRef.current.backward = false;
      if (key === 'a' || key === 'arrowleft') inputRef.current.left = false;
      if (key === 'd' || key === 'arrowright') inputRef.current.right = false;
      if (key === ' ' || key === 'shift') inputRef.current.action = false;
    };

    const onBlur = () => {
      inputRef.current.forward = false;
      inputRef.current.backward = false;
      inputRef.current.left = false;
      inputRef.current.right = false;
      inputRef.current.action = false;
      inputRef.current.pointerTarget = null;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [handleInstallFilter, handleOpenDock, handleToggleBoom]);

  // Main 60fps simulation & render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();
    let hudTimer = 0;
    let saveTimer = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const s = stateRef.current;
      if (!shopOpenRef.current) {
        const events = stepSimulation(s, inputRef.current, dt);
        if (events.scoopedTrash) soundEngine.playScoop();
        if (events.vacuumedOil) soundEngine.playVacuumPulse();
        if (events.boomContained) soundEngine.playBoomSnap();
        if (events.oilCleared) soundEngine.playOilCleared();
        if (events.milestoneAwarded) soundEngine.playDockChime();

        const speed = Math.hypot(s.boat.vx, s.boat.vy);
        const speedRatio = speed / getBaseSpeed(s.upgrades.motor);
        soundEngine.updateAmbience(speedRatio, s.clarity, dt);
      } else {
        soundEngine.updateAmbience(0, s.clarity, dt);
      }

      const viewW = canvas.clientWidth;
      const viewH = canvas.clientHeight;
      updateCamera(cameraRef.current, s, viewW, viewH, dt);
      renderGameFrame(ctx, s, cameraRef.current, viewW, viewH);

      hudTimer += dt;
      if (hudTimer >= 0.1) {
        hudTimer = 0;
        syncHud();
      }

      saveTimer += dt;
      if (saveTimer >= 6) {
        saveTimer = 0;
        saveGameState(s);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [syncHud]);

  // Pointer / touch steering on canvas
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    inputRef.current.pointerTarget = screenToWorld(
      e.clientX - rect.left,
      e.clientY - rect.top,
      cameraRef.current,
      rect.width,
      rect.height,
    );
    inputRef.current.action = true;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!inputRef.current.pointerTarget) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    inputRef.current.pointerTarget = screenToWorld(
      e.clientX - rect.left,
      e.clientY - rect.top,
      cameraRef.current,
      rect.width,
      rect.height,
    );
  };

  const handlePointerUp = () => {
    inputRef.current.pointerTarget = null;
    inputRef.current.action = false;
  };

  return (
    <main className="game-shell">
      <canvas
        ref={canvasRef}
        className="game-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />

      <Hud
        state={hudState}
        muted={muted}
        onToggleMute={handleToggleMute}
        onToggleBoom={handleToggleBoom}
        onOpenDock={handleOpenDock}
        onInstallFilter={handleInstallFilter}
        onReset={handleReset}
      />

      <DockShop
        open={shopOpen}
        state={hudState}
        lastReceipt={lastReceipt}
        onClose={() => setShopOpen(false)}
        onCompleteOffload={handleCompleteOffload}
        onBuyUpgrade={handleBuyUpgrade}
        onBuyOutfallFilter={handleBuyOutfallFilter}
      />
    </main>
  );
}

export default App;
