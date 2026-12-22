import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { PauseModal, VictoryModal } from './components/GameModals';
import { ShopModal } from './components/ShopModal';
import { TitleOverlay } from './components/TitleOverlay';
import { SnowPlowEngine } from './game/engine';
import { HudSnapshot, PaintKey, UpgradeKey } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SnowPlowEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new SnowPlowEngine(el, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleAttachRadar = useCallback((canvas: HTMLCanvasElement | null) => {
    engineRef.current?.setRadarCanvas(canvas);
  }, []);

  const handleStart = useCallback(() => engineRef.current?.startGame(), []);
  const handlePause = useCallback(() => engineRef.current?.togglePause(), []);
  const handleOpenShop = useCallback(() => engineRef.current?.openShop(), []);
  const handleCloseShop = useCallback(() => engineRef.current?.closeShop(), []);
  const handleToggleMute = useCallback(() => engineRef.current?.toggleMute(), []);
  const handleHonk = useCallback(() => engineRef.current?.honkHorn(), []);
  const handleRestart = useCallback(() => engineRef.current?.restartShift(), []);
  const handleNextShift = useCallback(() => engineRef.current?.nextShift(), []);
  const handleKeepPlowing = useCallback(() => engineRef.current?.continueFreePlow(), []);
  const handleSelectShift = useCallback((i: number) => engineRef.current?.selectShift(i), []);
  const handleBuyUpgrade = useCallback((k: UpgradeKey) => {
    engineRef.current?.buyUpgrade(k);
  }, []);
  const handleSelectPaint = useCallback((k: PaintKey) => {
    engineRef.current?.selectOrBuyPaint(k);
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#162235]">
      {/* Isolated full-bleed WebGL canvas container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {hud?.mode === 'title' && (
        <TitleOverlay
          onStart={handleStart}
          bestCombo={hud.bestCombo}
          coins={hud.coins}
        />
      )}

      {hud?.mode === 'playing' && (
        <GameHud
          hud={hud}
          onPause={handlePause}
          onOpenShop={handleOpenShop}
          onToggleMute={handleToggleMute}
          onHonk={handleHonk}
          onAttachRadar={handleAttachRadar}
        />
      )}

      {hud?.mode === 'shop' && (
        <ShopModal
          hud={hud}
          onBuyUpgrade={handleBuyUpgrade}
          onSelectPaint={handleSelectPaint}
          onClose={handleCloseShop}
        />
      )}

      {hud?.mode === 'paused' && (
        <PauseModal
          hud={hud}
          onResume={handlePause}
          onOpenShop={handleOpenShop}
          onRestart={handleRestart}
          onSelectShift={handleSelectShift}
        />
      )}

      {hud?.mode === 'victory' && (
        <VictoryModal
          hud={hud}
          onNextShift={handleNextShift}
          onKeepPlowing={handleKeepPlowing}
          onOpenShop={handleOpenShop}
        />
      )}
    </main>
  );
}
