import { useEffect, useRef, useState } from 'react';
import { Award, Coins, ShieldCheck, Wrench, X } from 'lucide-react';
import { RELIC_CATALOG } from '../game/relics';
import type { OffloadReceipt } from '../game/simulation';
import type { GameState } from '../game/types';
import { OUTFALL_FILTER_COST, UPGRADE_DEFS, getUpgradeCost, type UpgradeKey } from '../game/upgrades';
import { SortingBelt } from '../minigames/SortingBelt';

interface DockShopProps {
  open: boolean;
  state: GameState;
  lastReceipt: OffloadReceipt | null;
  onClose: () => void;
  onCompleteOffload: (bonusMultiplier: number, rescuedRelicId: string | null) => void;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onBuyOutfallFilter: () => void;
}

export function DockShop({
  open,
  state,
  lastReceipt,
  onClose,
  onCompleteOffload,
  onBuyUpgrade,
  onBuyOutfallFilter,
}: DockShopProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [activeTab, setActiveTab] = useState<'workshop' | 'relics'>('workshop');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setActiveTab('workshop');
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Progressive fallback for browsers without native <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const handleClose = () => {
    if (dialogRef.current) {
      dialogRef.current.returnValue = '';
    }
    onClose();
  };

  const hasPendingCargo = state.cargo.weight > 0.4;

  return (
    <dialog
      ref={dialogRef}
      className="workshop-dialog"
      aria-labelledby="workshop-title"
      onClose={handleClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Wrench size={20} color="#e8b86b" />
          <h1 id="workshop-title" className="dialog-title">
            Boathouse Recycling &amp; Workshop
          </h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className="credits-pill">
            <Coins size={16} />
            {state.credits}₵
          </span>
          <button
            type="button"
            className="icon-btn"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close workshop"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Workshop / Relic Shelf Tabs */}
      <div className="dialog-tabs">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'workshop' ? 'tab-btn--active' : ''}`}
          onClick={() => setActiveTab('workshop')}
        >
          <Wrench size={14} /> Workshop &amp; Upgrades
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'relics' ? 'tab-btn--active' : ''}`}
          onClick={() => setActiveTab('relics')}
        >
          <Award size={14} /> Relic Shelf ({state.relics.length} / {RELIC_CATALOG.length})
        </button>
      </div>

      <div className="dialog-body">
        {activeTab === 'workshop' ? (
          <>
            {hasPendingCargo ? (
              <SortingBelt
                cargo={state.cargo}
                ownedRelics={state.relics}
                onComplete={onCompleteOffload}
                onAutoSort={() => onCompleteOffload(1, null)}
              />
            ) : lastReceipt && lastReceipt.totalCredits > 0 ? (
              <div className="receipt-box">
                <div>
                  <strong>Haul Recycled ({lastReceipt.weightCleared} kg)</strong>
                  <div style={{ fontSize: '0.76rem', color: '#b8d7d0', marginTop: 2 }}>
                    Plastic +{lastReceipt.plasticCredits}₵ · Metal +{lastReceipt.metalCredits}₵ · Debris +
                    {lastReceipt.debrisCredits}₵ · Oil +{lastReceipt.oilCredits}₵
                    {lastReceipt.containmentBonus > 0 ? ` · Boom Bonus +${lastReceipt.containmentBonus}₵` : ''}
                    {lastReceipt.sortBonusCredits > 0 ? ` · Sort Bonus +${lastReceipt.sortBonusCredits}₵` : ''}
                    {lastReceipt.rescuedRelicName
                      ? ` · Relic: ${lastReceipt.rescuedRelicName} (+${lastReceipt.relicBonusCredits}₵)`
                      : ''}
                  </div>
                </div>
                <strong style={{ color: '#e8b86b', fontSize: '1.05rem' }}>+{lastReceipt.totalCredits}₵</strong>
              </div>
            ) : (
              <div
                className="receipt-box"
                style={{ background: 'rgba(232,184,107,0.08)', borderColor: 'rgba(232,184,107,0.25)' }}
              >
                <span>Battery topped off to 100%. Spend Eco-Credits to upgrade your skimmer vessel.</span>
              </div>
            )}

            <div className="upgrade-grid">
              {UPGRADE_DEFS.map((def) => {
                const level = state.upgrades[def.key];
                const cost = getUpgradeCost(def.key, level);
                const maxed = cost === null;
                const canAfford = cost !== null && state.credits >= cost;

                return (
                  <div className="upgrade-card" key={def.key}>
                    <div>
                      <div className="upgrade-head">
                        <span className="upgrade-name">{def.name}</span>
                        <span className="upgrade-level">
                          Lv {level} / {def.maxLevel}
                        </span>
                      </div>
                      <p className="upgrade-desc">{def.description}</p>
                    </div>

                    <div className="upgrade-footer">
                      <span className="upgrade-stat">{def.statLabel(level)}</span>
                      <button
                        type="button"
                        className="buy-btn"
                        disabled={maxed || !canAfford}
                        onClick={() => onBuyUpgrade(def.key)}
                      >
                        {maxed ? 'Maxed' : `Upgrade · ${cost}₵`}
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Restoration Project: Outfall Bio-Filter */}
              <div className="upgrade-card upgrade-card--project">
                <div>
                  <div className="upgrade-head">
                    <span className="upgrade-name" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <ShieldCheck size={15} color="#5ec7b5" />
                      Outfall Bio-Filter Kit
                    </span>
                    <span className="upgrade-level">
                      {state.outfallFiltered
                        ? 'Installed'
                        : state.upgrades.outfallFilterOwned
                          ? 'Ready to Install'
                          : 'Project'}
                    </span>
                  </div>
                  <p className="upgrade-desc">
                    Install at the eastern storm drain to permanently stop new runoff from polluting the basin.
                  </p>
                </div>
                <div className="upgrade-footer">
                  <span className="upgrade-stat">
                    {state.outfallFiltered
                      ? 'Runoff stopped'
                      : state.upgrades.outfallFilterOwned
                        ? 'Sail east & press [E]'
                        : 'Stops respawning trash'}
                  </span>
                  <button
                    type="button"
                    className="buy-btn"
                    disabled={state.upgrades.outfallFilterOwned || state.credits < OUTFALL_FILTER_COST}
                    onClick={onBuyOutfallFilter}
                  >
                    {state.upgrades.outfallFilterOwned ? 'Owned' : `Purchase · ${OUTFALL_FILTER_COST}₵`}
                  </button>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="relic-grid">
            {RELIC_CATALOG.map((relic) => {
              const found = state.relics.includes(relic.id);
              return (
                <div className={`relic-card ${found ? 'relic-card--found' : ''}`} key={relic.id}>
                  <div className="upgrade-head">
                    <span className="upgrade-name">{found ? relic.name : 'Undiscovered Relic'}</span>
                    <span className="upgrade-level">{found ? relic.year : '???'}</span>
                  </div>
                  <p className="upgrade-desc">
                    {found
                      ? relic.caption
                      : 'Haul at least 24 kg of debris and run the Dockside Sorting Belt to uncover sunken lake history.'}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="dialog-footer">
        <span style={{ fontSize: '0.78rem', color: '#9eb0ac' }}>
          Total Recycled: <strong style={{ color: '#ece7d9' }}>{state.totalRecycledWeight} kg</strong> · Basin Clarity:{' '}
          <strong style={{ color: '#5ec7b5' }}>{state.clarity}%</strong>
        </span>
        <form method="dialog">
          <button type="submit" className="secondary-btn" autoFocus>
            Return to Basin
          </button>
        </form>
      </div>
    </dialog>
  );
}
