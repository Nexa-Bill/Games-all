import React, { useEffect, useRef } from 'react';
import { Pause, Volume2, VolumeX, Wrench, Megaphone } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onPause: () => void;
  onOpenShop: () => void;
  onToggleMute: () => void;
  onHonk: () => void;
  onAttachRadar: (canvas: HTMLCanvasElement | null) => void;
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onPause,
  onOpenShop,
  onToggleMute,
  onHonk,
  onAttachRadar,
}) => {
  const radarRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    onAttachRadar(radarRef.current);
    return () => onAttachRadar(null);
  }, [onAttachRadar]);

  const pctRounded = Math.floor(hud.clearPct);
  const pctWidth = Math.min(100, Math.max(0, hud.clearPct));

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Floating world-projected popups */}
      {hud.popups.map((p) => (
        <div
          key={p.id}
          className="popup-float pointer-events-none fixed flex flex-col items-center whitespace-nowrap"
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            color: p.color,
            textShadow: '0 2px 10px rgba(10, 18, 32, 0.85)',
          }}
        >
          <span
            className="font-display font-extrabold tracking-tight"
            style={{ fontSize: `${1.15 * (p.scale ?? 1)}rem` }}
          >
            {p.text}
          </span>
          {p.subtext && (
            <span className="font-mono-num text-[11px] font-bold tracking-wider text-white">
              {p.subtext}
            </span>
          )}
        </div>
      ))}

      {/* Top-Left: Shift & Road Clearance Progress */}
      <div
        className="pointer-events-none fixed left-4 top-4 w-[240px] rounded-xl border border-white/15 px-4 py-3 text-white shadow-lg"
        style={{ backgroundColor: 'rgba(18, 28, 44, 0.86)' }}
      >
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-display text-sm font-bold tracking-tight text-amber-300 whitespace-nowrap truncate">
            {hud.shiftName}
          </span>
          <span className="font-mono-num text-xs text-sky-100/80 whitespace-nowrap shrink-0">
            {formatClock(hud.elapsedSeconds)}
          </span>
        </div>

        <div className="mt-2 flex items-baseline justify-between">
          <span className="font-mono-num text-2xl font-bold leading-none">
            {pctRounded}%
          </span>
          <span className="text-[11px] text-sky-100/75 whitespace-nowrap">
            {hud.freePlow ? 'Free Plow' : `Goal ${hud.targetPct}%`}
          </span>
        </div>

        <div className="relative mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-700/80">
          <div
            className="h-full rounded-full transition-transform duration-100 origin-left"
            style={{
              backgroundColor: hud.clearPct >= hud.targetPct ? '#34d399' : '#fbbf24',
              width: '100%',
              transform: `scaleX(${pctWidth / 100})`,
            }}
          />
          {!hud.freePlow && (
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-white"
              style={{ left: `${hud.targetPct}%` }}
              aria-hidden="true"
            />
          )}
        </div>

        <div className="mt-2 flex items-center gap-2 text-[11px] text-sky-100/75 font-mono-num">
          <span>Snowmen {hud.snowmenBonked}/{hud.snowmenTotal}</span>
          <span aria-hidden="true">·</span>
          <span>Stars {hud.pickupsCollected}/{hud.pickupsTotal}</span>
        </div>
      </div>

      {/* Top-Right: Coins + Action Icons */}
      <div className="pointer-events-auto fixed right-4 top-4 flex items-center gap-2">
        <div
          className="flex h-11 items-center gap-1.5 rounded-xl border border-white/15 px-3.5 text-white shadow-lg"
          style={{ backgroundColor: 'rgba(18, 28, 44, 0.86)' }}
        >
          <span className="font-mono-num text-base font-bold text-amber-300">
            ${hud.coins.toLocaleString()}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenShop}
          title="Garage Shop (B)"
          className="flex h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-300/40 px-3.5 text-xs font-semibold text-amber-200 shadow-lg transition-colors hover:bg-amber-400/20 focus-visible:outline-2 focus-visible:outline-amber-300 whitespace-nowrap shrink-0"
          style={{ backgroundColor: 'rgba(18, 28, 44, 0.88)' }}
        >
          <Wrench className="h-4 w-4" />
          <span>Shop</span>
        </button>

        <button
          type="button"
          onClick={onHonk}
          title="Honk Horn (H)"
          aria-label="Honk Horn"
          className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-white/15 text-sky-100 shadow-lg transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-sky-200 shrink-0"
          style={{ backgroundColor: 'rgba(18, 28, 44, 0.86)' }}
        >
          <Megaphone className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          title={hud.muted ? 'Unmute (M)' : 'Mute (M)'}
          aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
          className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-white/15 text-sky-100 shadow-lg transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-sky-200 shrink-0"
          style={{ backgroundColor: 'rgba(18, 28, 44, 0.86)' }}
        >
          {hud.muted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onPause}
          title="Pause (Esc)"
          aria-label="Pause game"
          className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-white/15 text-sky-100 shadow-lg transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-sky-200 shrink-0"
          style={{ backgroundColor: 'rgba(18, 28, 44, 0.86)' }}
        >
          <Pause className="h-4 w-4" />
        </button>
      </div>

      {/* Bottom-Left: Speedometer & Boost Bar */}
      <div
        className="pointer-events-none fixed bottom-4 left-4 flex items-center gap-4 rounded-xl border border-white/15 px-4 py-2.5 text-white shadow-lg"
        style={{ backgroundColor: 'rgba(18, 28, 44, 0.86)' }}
      >
        <div className="flex items-baseline gap-1">
          <span className="font-mono-num text-xl font-bold leading-none">
            {hud.speedKmh}
          </span>
          <span className="text-[11px] text-sky-100/70">km/h</span>
        </div>

        <div className="h-5 w-px bg-white/15" aria-hidden="true" />

        <div className="w-24">
          <div className="flex items-center justify-between text-[10px] text-sky-100/75">
            <span>Boost</span>
            <span>Shift</span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-700/80">
            <div
              className="h-full rounded-full origin-left"
              style={{
                width: '100%',
                transform: `scaleX(${hud.nitro})`,
                backgroundColor: hud.isBoosting ? '#fb923c' : '#38bdf8',
              }}
            />
          </div>
        </div>
      </div>

      {/* Bottom-Center: Dynamic Drift Combo Counter OR Garage Proximity Prompt */}
      <div className="pointer-events-none fixed bottom-5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
        {(hud.isDrifting || hud.driftPendingCoins >= 8) && (
          <div
            className="flex items-center gap-3 rounded-xl border border-amber-300/50 px-5 py-2 text-white shadow-lg"
            style={{ backgroundColor: 'rgba(24, 30, 44, 0.9)' }}
          >
            <span className="font-display text-2xl font-extrabold text-amber-300">
              x{hud.driftMultiplier}
            </span>
            <div className="flex flex-col">
              <span className="font-mono-num text-sm font-bold leading-tight">
                +${hud.driftPendingCoins}
              </span>
              <div className="mt-1 h-1 w-20 overflow-hidden rounded-full bg-slate-700">
                <div
                  className="h-full rounded-full bg-amber-300 origin-left"
                  style={{
                    width: '100%',
                    transform: `scaleX(${hud.isDrifting ? hud.driftCharge : hud.driftGrace})`,
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {hud.nearGarage && (
          <button
            type="button"
            onClick={onOpenShop}
            className="pointer-events-auto cursor-pointer rounded-xl border border-amber-300/60 bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg hover:bg-amber-300 whitespace-nowrap"
          >
            Press B to open Garage Shop
          </button>
        )}
      </div>

      {/* Bottom-Right: Live Snow Coverage Mini-Radar */}
      <div
        className="pointer-events-none fixed bottom-4 right-4 overflow-hidden rounded-xl border border-white/20 p-1 shadow-lg"
        style={{ backgroundColor: 'rgba(18, 28, 44, 0.88)' }}
      >
        <canvas
          ref={radarRef}
          width={96}
          height={96}
          className="block h-[96px] w-[96px] rounded-lg"
        />
      </div>
    </div>
  );
};
