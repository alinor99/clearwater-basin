import { useCallback, useEffect, useMemo, useState } from 'react';
import { Sparkles, Zap } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { pickNextUndiscoveredRelic, type RelicDefinition } from '../game/relics';
import type { CargoHold } from '../game/types';

type BeltItemKind = 'plastic' | 'metal' | 'debris' | 'relic';

interface BeltItem {
  id: number;
  kind: BeltItemKind;
  label: string;
  icon: string;
  relic?: RelicDefinition;
}

interface SortingBeltProps {
  cargo: CargoHold;
  ownedRelics: string[];
  onComplete: (bonusMultiplier: number, rescuedRelicId: string | null) => void;
  onAutoSort: () => void;
}

function buildBeltQueue(cargo: CargoHold, ownedRelics: string[]): BeltItem[] {
  const pool: BeltItem[] = [];
  let id = 1;

  const pushKind = (kind: 'plastic' | 'metal' | 'debris', count: number) => {
    const meta = {
      plastic: { label: 'Plastic Bottle', icon: '🧴' },
      metal: { label: 'Rusted Tin', icon: '🥫' },
      debris: { label: 'Driftwood Scrap', icon: '🪵' },
    }[kind];
    for (let i = 0; i < count; i++) {
      pool.push({ id: id++, kind, label: meta.label, icon: meta.icon });
    }
  };

  pushKind('plastic', Math.min(4, cargo.plastic));
  pushKind('metal', Math.min(4, cargo.metal));
  pushKind('debris', Math.min(4, cargo.debris));

  // If the haul was mostly oil, populate a compact 6-item drum/canister sort queue
  if (pool.length < 4 && cargo.oil > 0) {
    pushKind('metal', 3);
    pushKind('plastic', 2);
    pushKind('debris', 1);
  }

  // Shuffle deterministically-light
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const trimmed = pool.slice(0, 9);

  // Inject an undiscovered Found Relic when hauling >= 24 kg
  const candidateRelic = cargo.weight >= 24 ? pickNextUndiscoveredRelic(ownedRelics) : null;
  if (candidateRelic && trimmed.length >= 3) {
    const insertAt = Math.min(trimmed.length - 1, Math.max(1, Math.floor(trimmed.length * 0.65)));
    trimmed.splice(insertAt, 0, {
      id: id++,
      kind: 'relic',
      label: candidateRelic.name,
      icon: '✨',
      relic: candidateRelic,
    });
  }

  return trimmed;
}

export function SortingBelt({ cargo, ownedRelics, onComplete, onAutoSort }: SortingBeltProps) {
  const queue = useMemo(() => buildBeltQueue(cargo, ownedRelics), [cargo, ownedRelics]);
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [hits, setHits] = useState(0);
  const [streak, setStreak] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [rescuedRelicId, setRescuedRelicId] = useState<string | null>(null);

  const currentItem = queue[index] ?? null;
  const totalCount = queue.length;

  const handleSortChoice = useCallback(
    (choice: BeltItemKind) => {
      if (!started || !currentItem) return;

      const isMatch = currentItem.kind === choice;
      let nextHits = hits;
      let nextRelic = rescuedRelicId;

      if (isMatch) {
        nextHits += 1;
        setHits(nextHits);
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        if (currentItem.kind === 'relic' && currentItem.relic) {
          nextRelic = currentItem.relic.id;
          setRescuedRelicId(nextRelic);
          soundEngine.playRelicFound();
          setFeedback(`Relic Rescued: ${currentItem.relic.name}! (+${currentItem.relic.bonusCredits}₵)`);
        } else {
          soundEngine.playSortMatch(nextStreak);
          setFeedback(nextStreak >= 3 ? `Clean Sort! ${nextStreak}× Streak` : 'Sorted!');
        }
      } else {
        setStreak(0);
        soundEngine.playSortMiss();
        setFeedback('Wrong chute — sent to general bin');
      }

      const nextIndex = index + 1;
      if (nextIndex >= totalCount) {
        const accuracy = totalCount > 0 ? nextHits / totalCount : 0;
        const multiplier = Number((1 + accuracy * 0.5).toFixed(2));
        onComplete(multiplier, nextRelic);
      } else {
        setIndex(nextIndex);
      }
    },
    [currentItem, hits, index, onComplete, rescuedRelicId, started, streak, totalCount],
  );

  // Keyboard shortcuts 1 / 2 / 3 / 4 (or Space for Relic)
  useEffect(() => {
    if (!started) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '1') handleSortChoice('plastic');
      if (e.key === '2') handleSortChoice('metal');
      if (e.key === '3') handleSortChoice('debris');
      if (e.key === '4' || e.key === ' ') {
        e.preventDefault();
        handleSortChoice('relic');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleSortChoice, started]);

  if (!started) {
    return (
      <div className="sorting-intro">
        <div>
          <strong style={{ color: '#f4eedc', fontSize: '0.96rem' }}>
            Haul Ready for Sorting ({Math.round(cargo.weight)} kg)
          </strong>
          <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: '#a8bbb6' }}>
            Run the Dockside Sorting Belt to earn up to <strong>+50% Bonus Eco-Credits</strong> and rescue sunken
            lake relics, or Auto-Sort immediately for base value.
          </p>
        </div>
        <div className="sorting-intro-actions">
          <button type="button" className="buy-btn" onClick={() => setStarted(true)}>
            Run Sorting Belt ({totalCount} items)
          </button>
          <button type="button" className="secondary-btn" onClick={onAutoSort}>
            Auto-Sort (Base 100%)
          </button>
        </div>
      </div>
    );
  }

  const accuracyPct = index > 0 ? Math.round((hits / index) * 100) : 100;
  const liveBonusPct = Math.round(((hits / Math.max(1, totalCount)) * 50));

  return (
    <div className="sorting-belt-panel">
      <div className="sorting-belt-head">
        <span>
          Item <strong>{index + 1}</strong> / {totalCount}
        </span>
        <span style={{ color: '#5ec7b5' }}>
          <Zap size={13} style={{ verticalAlign: '-2px', marginRight: 3 }} />
          Bonus: +{liveBonusPct}% ({accuracyPct}% accurate)
        </span>
      </div>

      {/* Conveyor Track */}
      <div className="conveyor-track">
        <div className="conveyor-gate">
          {currentItem && (
            <div className={`belt-item ${currentItem.kind === 'relic' ? 'belt-item--relic' : ''}`}>
              <span className="belt-item-icon">{currentItem.icon}</span>
              <span className="belt-item-label">{currentItem.label}</span>
            </div>
          )}
        </div>
        <div className="conveyor-upcoming">
          {queue.slice(index + 1, index + 4).map((item) => (
            <span
              key={item.id}
              className={`belt-chip ${item.kind === 'relic' ? 'belt-chip--relic' : ''}`}
              title={item.label}
            >
              {item.icon}
            </span>
          ))}
        </div>
      </div>

      <div className="sorting-feedback">{feedback ?? 'Route the item in the gate to its matching chute'}</div>

      {/* Chute Buttons */}
      <div className="chute-grid">
        <button type="button" className="chute-btn chute-btn--plastic" onClick={() => handleSortChoice('plastic')}>
          <span className="kbd">1</span> 🧴 Plastic
        </button>
        <button type="button" className="chute-btn chute-btn--metal" onClick={() => handleSortChoice('metal')}>
          <span className="kbd">2</span> 🥫 Metal
        </button>
        <button type="button" className="chute-btn chute-btn--debris" onClick={() => handleSortChoice('debris')}>
          <span className="kbd">3</span> 🪵 Debris
        </button>
        <button type="button" className="chute-btn chute-btn--relic" onClick={() => handleSortChoice('relic')}>
          <span className="kbd">4</span> <Sparkles size={13} /> Save Relic
        </button>
      </div>
    </div>
  );
}
