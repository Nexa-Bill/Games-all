import React from 'react';

interface TitleOverlayProps {
  onStart: () => void;
  bestCombo: number;
  coins: number;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  onStart,
  bestCombo,
  coins,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-12">
      {/* Subtle atmospheric top-left scrim for crisp WCAG AA legibility over sunlit snow */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 60% at 22% 38%, rgba(16, 26, 40, 0.72) 0%, rgba(16, 26, 40, 0.28) 58%, rgba(16, 26, 40, 0.08) 100%)',
        }}
      />

      {/* Quiet top meta */}
      <div className="relative z-10 flex items-center justify-between text-xs font-medium text-sky-100/85">
        <span>Alpine Valley · Winter Shift</span>
        {(coins > 0 || bestCombo > 1) && (
          <div className="flex items-center gap-3 font-mono-num">
            {coins > 0 && <span>${coins.toLocaleString()}</span>}
            {coins > 0 && bestCombo > 1 && <span aria-hidden="true">·</span>}
            {bestCombo > 1 && <span>Best x{bestCombo}</span>}
          </div>
        )}
      </div>

      {/* Main Title Lockup anchored cleanly on the left negative space */}
      <div className="relative z-10 my-auto max-w-lg">
        {/* Bespoke inline SVG Alpine Plow Crest */}
        <svg
          width="74"
          height="52"
          viewBox="0 0 74 52"
          fill="none"
          aria-hidden="true"
          className="mb-4"
        >
          <path
            d="M4 44L21 15L32 31L42 10L68 44H4Z"
            fill="#F5F9FF"
            fillOpacity="0.92"
          />
          <path d="M21 15L27 24L20 26L15 25L21 15Z" fill="#D13834" />
          <path d="M42 10L51 23L43 27L37 22L42 10Z" fill="#F5B83D" />
          <path
            d="M2 46H70"
            stroke="#F5B83D"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M52 38C56 38 60 35 61 31L66 32C65 39 59 44 52 44H44V38H52Z"
            fill="#D13834"
          />
        </svg>

        <h1
          className="font-display text-5xl font-extrabold tracking-tight text-white md:text-7xl"
          style={{ textWrap: 'balance', textShadow: '0 6px 24px rgba(10,18,30,0.55)' }}
        >
          Pinepeak Plow
        </h1>

        <p className="mt-3 max-w-md text-base leading-relaxed text-sky-50/90 md:text-lg">
          Carve fresh trails through a cozy mountain village, chain snowy drift combos, and upgrade your rig at the town garage.
        </p>

        <div className="pointer-events-auto mt-7 flex items-center gap-4">
          <button
            type="button"
            onClick={onStart}
            className="font-display cursor-pointer rounded-xl bg-amber-400 px-8 py-3.5 text-lg font-bold text-slate-950 shadow-lg transition-transform duration-150 hover:scale-[1.03] hover:bg-amber-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 whitespace-nowrap shrink-0"
          >
            Start Shift
          </button>
        </div>
      </div>

      {/* Single flat control-hint line */}
      <div className="relative z-10 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium tracking-wide text-sky-100/85">
        <span>WASD / Arrows Drive</span>
        <span aria-hidden="true">·</span>
        <span>Space Drift</span>
        <span aria-hidden="true">·</span>
        <span>Shift Boost</span>
        <span aria-hidden="true">·</span>
        <span>H Horn</span>
        <span aria-hidden="true">·</span>
        <span>B Garage</span>
        <span aria-hidden="true">·</span>
        <span>Esc Pause</span>
      </div>
    </div>
  );
};
