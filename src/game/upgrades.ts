import { PaintDef, PaintKey, PlayerSaveData, ShiftConfig, UpgradeDef, UpgradeLevels } from './types';

export const UPGRADE_DEFS: UpgradeDef[] = [
  {
    key: 'bladeWidth',
    label: 'Plow Blade',
    effect: 'Wider curved steel blade clears bigger swaths',
    maxLevel: 5,
    baseCost: 75,
    costMult: 1.75,
    unitLabel: (lv) => `${(3.1 + (lv - 1) * 0.65).toFixed(1)} m`,
  },
  {
    key: 'engine',
    label: 'Turbo Engine',
    effect: 'Higher top speed and snappier launch torque',
    maxLevel: 5,
    baseCost: 90,
    costMult: 1.8,
    unitLabel: (lv) => `${Math.round(48 + (lv - 1) * 8)} km/h`,
  },
  {
    key: 'driftChains',
    label: 'Snow Chains',
    effect: 'Tighter carving grip and faster drift combos',
    maxLevel: 4,
    baseCost: 110,
    costMult: 1.85,
    unitLabel: (lv) => `x${(1.0 + (lv - 1) * 0.28).toFixed(2)}`,
  },
  {
    key: 'saltSpreader',
    label: 'Salt Spreader',
    effect: 'Melts extra bonus snow behind the truck',
    maxLevel: 4,
    baseCost: 130,
    costMult: 1.9,
    unitLabel: (lv) => (lv === 0 ? 'Off' : `Lv ${lv}`),
  },
  {
    key: 'coinBonus',
    label: 'Town Tip Jar',
    effect: 'Increases coin payout per snow bank cleared',
    maxLevel: 4,
    baseCost: 100,
    costMult: 1.85,
    unitLabel: (lv) => `+${(lv - 1) * 25}%`,
  },
  {
    key: 'nitroTank',
    label: 'Exhaust Boost',
    effect: 'Longer Shift boost and faster recharge',
    maxLevel: 4,
    baseCost: 120,
    costMult: 1.8,
    unitLabel: (lv) => `${(2.0 + (lv - 1) * 0.7).toFixed(1)} s`,
  },
];

export const PAINT_DEFS: PaintDef[] = [
  { key: 'crimson', label: 'Rescue Red', hex: '#d13834', accentHex: '#f5b83d', cost: 0 },
  { key: 'alpineTeal', label: 'Glacier Teal', hex: '#1e8a9c', accentHex: '#ffd166', cost: 80 },
  { key: 'sunburstGold', label: 'Timber Gold', hex: '#e29a21', accentHex: '#fff3d1', cost: 140 },
  { key: 'pineGreen', label: 'Spruce Green', hex: '#2e7d52', accentHex: '#f4c95d', cost: 200 },
  { key: 'berryPlum', label: 'Alpine Plum', hex: '#8b3e6d', accentHex: '#f8d275', cost: 260 },
];

export const SHIFT_CONFIGS: ShiftConfig[] = [
  {
    id: 0,
    name: 'Morning Flurry',
    subtitle: 'Crisp sunrise powder across the square',
    targetPct: 70,
    snowDepth: 1.0,
    skyTop: 0x6ea8d6,
    skyHorizon: 0xdfeaf5,
    fogDensity: 0.0082,
    sunColor: 0xfff0d4,
    sunIntensity: 2.35,
    sunPos: [38, 46, 30],
    hemiSky: 0xaad4ff,
    hemiGround: 0x6e85a3,
    hemiIntensity: 1.15,
    windowGlow: 1.35,
    lampGlow: 1.2,
    snowfallRate: 0.65,
    ambientBonus: 180,
  },
  {
    id: 1,
    name: 'Golden Hour',
    subtitle: 'Long amber shadows and deeper drifts',
    targetPct: 76,
    snowDepth: 1.25,
    skyTop: 0x5c7eb0,
    skyHorizon: 0xf4cfb0,
    fogDensity: 0.009,
    sunColor: 0xffc682,
    sunIntensity: 2.45,
    sunPos: [48, 28, 22],
    hemiSky: 0x95b4e8,
    hemiGround: 0x826c62,
    hemiIntensity: 1.05,
    windowGlow: 2.2,
    lampGlow: 2.0,
    snowfallRate: 0.9,
    ambientBonus: 280,
  },
  {
    id: 2,
    name: 'Lantern Dusk',
    subtitle: 'Warm chalet windows against twilight blue',
    targetPct: 82,
    snowDepth: 1.45,
    skyTop: 0x26395f,
    skyHorizon: 0x627399,
    fogDensity: 0.0105,
    sunColor: 0x99b8ff,
    sunIntensity: 1.45,
    sunPos: [-32, 34, 34],
    hemiSky: 0x4c689e,
    hemiGround: 0x3b445e,
    hemiIntensity: 0.95,
    windowGlow: 3.4,
    lampGlow: 3.2,
    snowfallRate: 1.15,
    ambientBonus: 380,
  },
  {
    id: 3,
    name: 'Alpine Blizzard',
    subtitle: 'Heavy festival snow—earn massive combo tips',
    targetPct: 86,
    snowDepth: 1.75,
    skyTop: 0x4d6b8a,
    skyHorizon: 0xc2d4e4,
    fogDensity: 0.0125,
    sunColor: 0xeaf4ff,
    sunIntensity: 1.95,
    sunPos: [28, 52, 24],
    hemiSky: 0x98badb,
    hemiGround: 0x5c728a,
    hemiIntensity: 1.25,
    windowGlow: 2.9,
    lampGlow: 2.8,
    snowfallRate: 1.85,
    ambientBonus: 520,
  },
];

export function getUpgradeCost(def: UpgradeDef, currentLevel: number): number {
  const effectiveLevel = def.key === 'saltSpreader' ? currentLevel : currentLevel - 1;
  return Math.round(def.baseCost * Math.pow(def.costMult, Math.max(0, effectiveLevel)));
}

export function getDefaultSave(): PlayerSaveData {
  return {
    coins: 0,
    upgrades: {
      bladeWidth: 1,
      engine: 1,
      driftChains: 1,
      saltSpreader: 0,
      coinBonus: 1,
      nitroTank: 1,
    },
    paint: 'crimson',
    unlockedPaints: ['crimson'],
    bestShift: 0,
    bestComboEver: 1,
  };
}

const SAVE_KEY = 'pinepeak_plow_save_v1';

export function loadSaveData(): PlayerSaveData {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return getDefaultSave();
    const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;
    const def = getDefaultSave();
    return {
      coins: typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) ? Math.max(0, Math.floor(parsed.coins)) : 0,
      upgrades: { ...def.upgrades, ...(parsed.upgrades ?? {}) } as UpgradeLevels,
      paint: (parsed.paint && PAINT_DEFS.some((p) => p.key === parsed.paint) ? parsed.paint : 'crimson') as PaintKey,
      unlockedPaints: Array.isArray(parsed.unlockedPaints) && parsed.unlockedPaints.length > 0
        ? parsed.unlockedPaints
        : ['crimson'],
      bestShift: typeof parsed.bestShift === 'number' ? parsed.bestShift : 0,
      bestComboEver: typeof parsed.bestComboEver === 'number' ? parsed.bestComboEver : 1,
    };
  } catch {
    return getDefaultSave();
  }
}

export function persistSaveData(data: PlayerSaveData): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors in private mode
  }
}
