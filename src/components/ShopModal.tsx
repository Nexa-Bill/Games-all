import React from 'react';
import { Check, X } from 'lucide-react';
import { HudSnapshot, PaintKey, UpgradeKey } from '../game/types';
import { getUpgradeCost, PAINT_DEFS, UPGRADE_DEFS } from '../game/upgrades';

interface ShopModalProps {
  hud: HudSnapshot;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onSelectPaint: (key: PaintKey) => void;
  onClose: () => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  hud,
  onBuyUpgrade,
  onSelectPaint,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(10, 16, 26, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="garage-title"
    >
      <div
        className="modal-enter flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 text-white shadow-2xl"
        style={{ backgroundColor: '#1a2536' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 id="garage-title" className="font-display text-2xl font-bold tracking-tight">
              Town Garage
            </h2>
            <p className="mt-0.5 text-xs text-sky-100/75">
              Upgrade your plow truck — changes appear live in the village
            </p>
          </div>
          <div className="flex items-center gap-4">
            <span className="font-mono-num text-xl font-bold text-amber-300">
              ${hud.coins.toLocaleString()}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close garage"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-white/15 text-sky-100 hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="overflow-y-auto px-6 py-5 space-y-6">
          {/* Upgrades Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {UPGRADE_DEFS.map((def) => {
              const level = hud.upgrades[def.key];
              const isMax = level >= def.maxLevel;
              const cost = getUpgradeCost(def, level);
              const canAfford = hud.coins >= cost && !isMax;

              return (
                <div
                  key={def.key}
                  className="flex flex-col justify-between rounded-xl border border-white/10 p-4"
                  style={{ backgroundColor: '#223045' }}
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-base font-bold text-white">
                        {def.label}
                      </span>
                      <span className="font-mono-num text-xs text-amber-300">
                        {def.unitLabel(level)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-sky-100/75">
                      {def.effect}
                    </p>

                    {/* Level segments */}
                    <div className="mt-3 flex items-center gap-1">
                      {Array.from({ length: def.maxLevel }).map((_, i) => (
                        <div
                          key={i}
                          className="h-1.5 flex-1 rounded-full"
                          style={{
                            backgroundColor:
                              i < level ? '#fbbf24' : 'rgba(148, 163, 184, 0.25)',
                          }}
                        />
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onBuyUpgrade(def.key)}
                    className={`mt-4 flex w-full items-center justify-center rounded-lg px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                      isMax
                        ? 'cursor-default bg-emerald-500/20 text-emerald-300'
                        : canAfford
                        ? 'cursor-pointer bg-amber-400 text-slate-950 hover:bg-amber-300'
                        : 'cursor-not-allowed bg-slate-700/60 text-slate-400'
                    }`}
                  >
                    {isMax ? 'Maxed' : `Upgrade · $${cost.toLocaleString()}`}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Paint Finishes */}
          <div className="border-t border-white/10 pt-5">
            <h3 className="font-display text-sm font-bold text-sky-100/90">
              Cab Paint Finish
            </h3>
            <div className="mt-3 flex flex-wrap gap-2.5">
              {PAINT_DEFS.map((p) => {
                const owned = hud.unlockedPaints.includes(p.key);
                const selected = hud.paint === p.key;
                const affordable = hud.coins >= p.cost;

                return (
                  <button
                    key={p.key}
                    type="button"
                    disabled={!owned && !affordable}
                    onClick={() => onSelectPaint(p.key)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      selected
                        ? 'cursor-default border-amber-300 bg-white/10 text-white'
                        : owned || affordable
                        ? 'cursor-pointer border-white/15 bg-white/5 text-sky-100 hover:bg-white/10'
                        : 'cursor-not-allowed border-white/10 bg-white/5 text-slate-400 opacity-65'
                    }`}
                  >
                    <span
                      className="h-4 w-4 rounded-sm border border-white/30"
                      style={{ backgroundColor: p.hex }}
                    />
                    <span>{p.label}</span>
                    {selected ? (
                      <Check className="h-3.5 w-3.5 text-amber-300" />
                    ) : !owned ? (
                      <span className="font-mono-num text-amber-300">${p.cost}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-white/10 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="font-display cursor-pointer rounded-xl bg-amber-400 px-6 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300 whitespace-nowrap"
          >
            Drive On
          </button>
        </div>
      </div>
    </div>
  );
};
