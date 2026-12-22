export type GameMode = 'title' | 'playing' | 'paused' | 'shop' | 'victory';

export type UpgradeKey =
  | 'bladeWidth'
  | 'engine'
  | 'driftChains'
  | 'saltSpreader'
  | 'coinBonus'
  | 'nitroTank';

export type PaintKey =
  | 'crimson'
  | 'alpineTeal'
  | 'sunburstGold'
  | 'pineGreen'
  | 'berryPlum';

export interface UpgradeLevels {
  bladeWidth: number;
  engine: number;
  driftChains: number;
  saltSpreader: number;
  coinBonus: number;
  nitroTank: number;
}

export interface UpgradeDef {
  key: UpgradeKey;
  label: string;
  effect: string;
  maxLevel: number;
  baseCost: number;
  costMult: number;
  unitLabel: (level: number) => string;
}

export interface PaintDef {
  key: PaintKey;
  label: string;
  hex: string;
  accentHex: string;
  cost: number;
}

export interface ShiftConfig {
  id: number;
  name: string;
  subtitle: string;
  targetPct: number;
  snowDepth: number; // multiplier on snow thickness / payout
  skyTop: number;
  skyHorizon: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  windowGlow: number;
  lampGlow: number;
  snowfallRate: number;
  ambientBonus: number;
}

export interface FloatingPopup {
  id: number;
  text: string;
  subtext?: string;
  x: number; // screen % or px
  y: number;
  color: string;
  scale?: number;
}

export interface HudSnapshot {
  mode: GameMode;
  shiftIndex: number;
  shiftName: string;
  shiftSubtitle: string;
  targetPct: number;
  clearPct: number;
  coins: number;
  shiftCoinsEarned: number;
  elapsedSeconds: number;
  speedKmh: number;
  isDrifting: boolean;
  driftMultiplier: number;
  driftPendingCoins: number;
  driftCharge: number; // 0..1 to next multiplier
  driftGrace: number; // 0..1 remaining time before bank
  bestCombo: number;
  nitro: number; // 0..1
  isBoosting: boolean;
  snowmenBonked: number;
  snowmenTotal: number;
  pickupsCollected: number;
  pickupsTotal: number;
  nearGarage: boolean;
  muted: boolean;
  upgrades: UpgradeLevels;
  paint: PaintKey;
  unlockedPaints: PaintKey[];
  targetReached: boolean;
  freePlow: boolean;
  starsEarned: number;
  popups: FloatingPopup[];
}

export interface PlayerSaveData {
  coins: number;
  upgrades: UpgradeLevels;
  paint: PaintKey;
  unlockedPaints: PaintKey[];
  bestShift: number;
  bestComboEver: number;
}

export interface ObstacleCircle {
  x: number;
  z: number;
  r: number;
  kind: 'building' | 'tree' | 'pole' | 'rock' | 'snowman' | 'crate';
  hittable?: boolean;
  hitCooldown?: number;
  meshIndex?: number;
}

export interface RoadBox {
  x: number;
  z: number;
  w: number;
  d: number;
  rot?: number;
  radius?: number;
}
