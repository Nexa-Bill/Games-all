import React from 'react';
import { Star } from 'lucide-react';
import { HudSnapshot } from '../game/types';
import { SHIFT_CONFIGS } from '../game/upgrades';

interface PauseModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onOpenShop: () => void;
  onRestart: () => void;
  onSelectShift: (index: number) => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  hud,
  onResume,
  onOpenShop,
  onRestart,
  onSelectShift,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(10, 16, 26, 0.72)' }}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="modal-enter w-full max-w-md rounded-2xl border border-white/15 p-6 text-white shadow-2xl"
        style={{ backgroundColor: '#1a2536' }}
      >
        <h2 className="font-display text-2xl font-bold">Paused</h2>
        <p className="mt-1 text-xs text-sky-100/75">
          {hud.shiftName} · {Math.floor(hud.clearPct)}% cleared · ${hud.coins.toLocaleString()}
        </p>

        <div className="mt-5 space-y-2">
          <button
            type="button"
            onClick={onResume}
            className="font-display w-full cursor-pointer rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300"
          >
            Resume
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenShop}
              className="cursor-pointer rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
            >
              Garage Shop
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="cursor-pointer rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
            >
              Restart Shift
            </button>
          </div>
        </div>

        <div className="mt-6 border-t border-white/10 pt-4">
          <div className="text-xs font-semibold text-sky-100/80">Choose Shift Weather</div>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            {SHIFT_CONFIGS.map((cfg, idx) => (
              <button
                key={cfg.id}
                type="button"
                onClick={() => onSelectShift(idx)}
                className={`cursor-pointer rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                  idx === hud.shiftIndex
                    ? 'border-amber-300 bg-amber-400/15 text-amber-200'
                    : 'border-white/10 bg-white/5 text-sky-100/85 hover:bg-white/10'
                }`}
              >
                <div className="truncate">{cfg.name}</div>
                <div className="mt-0.5 font-mono-num text-[10px] text-sky-100/60">
                  Goal {cfg.targetPct}%
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

interface VictoryModalProps {
  hud: HudSnapshot;
  onNextShift: () => void;
  onKeepPlowing: () => void;
  onOpenShop: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  hud,
  onNextShift,
  onKeepPlowing,
  onOpenShop,
}) => {
  const isFinal = hud.shiftIndex === SHIFT_CONFIGS.length - 1;
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(10, 16, 26, 0.72)' }}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="modal-enter w-full max-w-md rounded-2xl border border-amber-300/35 p-6 text-center text-white shadow-2xl"
        style={{ backgroundColor: '#1a2536' }}
      >
        <div className="flex items-center justify-center gap-2">
          {[1, 2, 3].map((n) => (
            <Star
              key={n}
              className="h-8 w-8"
              fill={n <= hud.starsEarned ? '#fbbf24' : 'transparent'}
              stroke={n <= hud.starsEarned ? '#fbbf24' : '#475569'}
              strokeWidth={2}
            />
          ))}
        </div>

        <h2 className="font-display mt-3 text-3xl font-extrabold tracking-tight text-amber-300">
          Roads Cleared!
        </h2>
        <p className="mt-1 text-sm text-sky-100/80">
          {hud.shiftName} complete — town bonus awarded
        </p>

        <div className="mt-5 grid grid-cols-3 gap-2 border-y border-white/10 py-4 font-mono-num">
          <div>
            <div className="text-[11px] text-sky-100/65">Cleared</div>
            <div className="mt-0.5 text-lg font-bold">{Math.floor(hud.clearPct)}%</div>
          </div>
          <div>
            <div className="text-[11px] text-sky-100/65">Best Drift</div>
            <div className="mt-0.5 text-lg font-bold text-amber-300">x{hud.bestCombo}</div>
          </div>
          <div>
            <div className="text-[11px] text-sky-100/65">Earned</div>
            <div className="mt-0.5 text-lg font-bold text-emerald-300">+${hud.shiftCoinsEarned}</div>
          </div>
        </div>

        <div className="mt-5 space-y-2">
          <button
            type="button"
            onClick={onNextShift}
            className="font-display w-full cursor-pointer rounded-xl bg-amber-400 py-3 text-sm font-bold text-slate-950 hover:bg-amber-300"
          >
            {isFinal ? 'Replay from Morning' : 'Next Shift'}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenShop}
              className="cursor-pointer rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
            >
              Upgrade Rig
            </button>
            <button
              type="button"
              onClick={onKeepPlowing}
              className="cursor-pointer rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
            >
              Keep Plowing
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
