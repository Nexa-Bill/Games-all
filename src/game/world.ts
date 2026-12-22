import * as THREE from 'three';
import {
  buildChalet,
  buildGoldenPickup,
  buildLampPost,
  buildSnowman,
  BuildingRefs,
} from './models';
import { ProceduralTextures } from './textures';
import { ObstacleCircle, RoadBox, ShiftConfig } from './types';

export const WORLD_HALF = 36; // playable town sits within -36..+36 (72x72m)
export const SNOW_GRID_SIZE = 128; // logical accuracy grid for % cleared
export const SNOW_CANVAS_SIZE = 256; // visual alpha/ridge canvas (bilinear smooth)

export const GARAGE_POS = new THREE.Vector3(0, 0, 27);
export const GARAGE_TRIGGER_RADIUS = 5.4;

export interface SnowmanState {
  x: number;
  z: number;
  group: THREE.Group;
  bonked: boolean;
  respawnAnim: number;
}

export interface PickupState {
  x: number;
  z: number;
  group: THREE.Group;
  collected: boolean;
}

export interface VillageWorld {
  group: THREE.Group;
  obstacles: ObstacleCircle[];
  snowmen: SnowmanState[];
  pickups: PickupState[];
  chimneyPositions: THREE.Vector3[];
  windowMats: THREE.MeshStandardMaterial[];
  lampBulbMats: THREE.MeshStandardMaterial[];
  lampHalos: THREE.Mesh[];
  garageBeaconRing: THREE.Mesh;
  // Snow system
  snowCanvas: HTMLCanvasElement;
  snowCtx: CanvasRenderingContext2D;
  snowTexture: THREE.CanvasTexture;
  snowGrid: Float32Array; // 1 = unplowed snow, 0 = clean asphalt
  roadMask: Uint8Array; // 1 = drivable road cell (counted in %)
  totalRoadCells: number;
  clearedRoadCells: number;
  // Mini-map helper
  radarCanvas: HTMLCanvasElement;
  radarDirty: boolean;
  // Methods
  isOnRoad: (x: number, z: number) => boolean;
  clearSnowStroke: (
    cx: number,
    cz: number,
    heading: number,
    bladeWidth: number,
    depthBoost?: number,
  ) => number;
  meltCircle: (cx: number, cz: number, radius: number, strength: number) => number;
  resetSnow: (depthMultiplier: number) => void;
  getClearPercent: () => number;
  applyShiftMood: (shift: ShiftConfig) => void;
  updateDecor: (elapsed: number, cameraQuat: THREE.Quaternion) => void;
  drawRadar: (
    targetCanvas: HTMLCanvasElement,
    truckX: number,
    truckZ: number,
    truckHeading: number,
  ) => void;
  dispose: () => void;
}

// Road network: clean, wide connected loops designed for silky isometric drifting!
const ROAD_BOXES: RoadBox[] = [
  // Outer Scenic Ring Road (wide 8m sweeping lanes!)
  { x: 0, z: -22, w: 50, d: 8.6 }, // North avenue
  { x: 0, z: 20, w: 50, d: 8.6 }, // South avenue
  { x: -23, z: -1, w: 8.6, d: 46 }, // West pine boulevard
  { x: 23, z: -1, w: 8.6, d: 46 }, // East creek boulevard
  // Cross connectors forming figure-eight / town square around central plaza
  { x: 0, z: -9, w: 26, d: 7.4 }, // Square north side
  { x: 0, z: 9, w: 26, d: 7.4 }, // Square south side
  { x: -11, z: 0, w: 7.4, d: 22 }, // Square west side
  { x: 11, z: 0, w: 7.4, d: 22 }, // Square east side
  // Connector spokes to outer ring
  { x: 0, z: -15.5, w: 7.2, d: 10 }, // North clock spoke
  { x: 0, z: 14.5, w: 7.2, d: 10 }, // South spoke
  { x: -17, z: -1, w: 10, d: 7.2 }, // West spoke
  { x: 17, z: -1, w: 10, d: 7.2 }, // East spoke
  // Garage courtyard apron (South)
  { x: 0, z: 26.5, w: 13.5, d: 7.5 },
];

export function buildVillageWorld(
  tex: ProceduralTextures,
  renderer: THREE.WebGLRenderer,
): VillageWorld {
  const group = new THREE.Group();
  const obstacles: ObstacleCircle[] = [];
  const snowmen: SnowmanState[] = [];
  const pickups: PickupState[] = [];
  const chimneyPositions: THREE.Vector3[] = [];
  const windowMats: THREE.MeshStandardMaterial[] = [];
  const lampBulbMats: THREE.MeshStandardMaterial[] = [];
  const lampHalos: THREE.Mesh[] = [];
  const buildings: BuildingRefs[] = [];

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // 1) Vast continuous snowy alpine terrain (zero floating box edges!)
  const terrainGeo = new THREE.PlaneGeometry(260, 260, 32, 32);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const distFromTown = Math.max(Math.abs(x) - 31, Math.abs(z) - 31, 0);
    // Gently rising rolling snowdrifts outside the village flat valley
    const hill =
      distFromTown > 0
        ? Math.min(22, Math.pow(distFromTown * 0.09, 1.55) * (1.2 + 0.35 * Math.sin(x * 0.07) * Math.cos(z * 0.07)))
        : 0;
    posAttr.setY(i, hill - 0.02);
  }
  terrainGeo.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({
    map: tex.snowSparkle,
    bumpMap: tex.snowBump,
    bumpScale: 0.09,
    color: 0xf0f6ff,
    roughness: 0.92,
    metalness: 0.02,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // 2) Frozen alpine creek curving softly on the East outskirts
  const creekGeo = new THREE.PlaneGeometry(14, 100);
  creekGeo.rotateX(-Math.PI / 2);
  const creekMat = new THREE.MeshPhysicalMaterial({
    map: tex.iceSurface,
    color: 0x99d2f2,
    roughness: 0.14,
    metalness: 0.15,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });
  const creek = new THREE.Mesh(creekGeo, creekMat);
  creek.position.set(35.5, 0.03, 0);
  creek.receiveShadow = true;
  group.add(creek);

  // 3) Crisp cobblestone road segments underneath the snow blanket
  const roadMat = new THREE.MeshStandardMaterial({
    map: tex.roadAlbedo,
    bumpMap: tex.roadBump,
    bumpScale: 0.06,
    roughness: 0.62,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0x9aa9bd,
    roughness: 0.82,
    metalness: 0.04,
  });

  ROAD_BOXES.forEach((rb) => {
    const rMesh = new THREE.Mesh(new THREE.BoxGeometry(rb.w, 0.06, rb.d), roadMat);
    rMesh.position.set(rb.x, 0.01, rb.z);
    rMesh.receiveShadow = true;
    group.add(rMesh);
  });

  // Subtle decorative curb stones framing the central plaza island
  const plazaIsland = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.24, 11.4), curbMat);
  plazaIsland.position.set(0, 0.08, 0);
  plazaIsland.receiveShadow = true;
  group.add(plazaIsland);
  const plazaSnowTop = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.2, 11.0), terrainMat);
  plazaSnowTop.position.set(0, 0.18, 0);
  plazaSnowTop.receiveShadow = true;
  group.add(plazaSnowTop);

  // 4) Dynamic Snow Coverage Canvas + Grid sitting right above the roads (y=0.075)
  const snowCanvas = document.createElement('canvas');
  snowCanvas.width = SNOW_CANVAS_SIZE;
  snowCanvas.height = SNOW_CANVAS_SIZE;
  const snowCtx = snowCanvas.getContext('2d')!;

  const radarCanvas = document.createElement('canvas');
  radarCanvas.width = 96;
  radarCanvas.height = 96;

  const snowTexture = new THREE.CanvasTexture(snowCanvas);
  snowTexture.colorSpace = THREE.SRGBColorSpace;
  snowTexture.anisotropy = maxAniso;
  snowTexture.needsUpdate = true;

  const snowOverlayGeo = new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2);
  snowOverlayGeo.rotateX(-Math.PI / 2);
  const snowOverlayMat = new THREE.MeshStandardMaterial({
    map: snowTexture,
    bumpMap: tex.snowBump,
    bumpScale: 0.055,
    transparent: true,
    roughness: 0.9,
    metalness: 0.02,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const snowOverlay = new THREE.Mesh(snowOverlayGeo, snowOverlayMat);
  snowOverlay.position.y = 0.075;
  snowOverlay.receiveShadow = true;
  snowOverlay.renderOrder = 1;
  group.add(snowOverlay);

  const snowGrid = new Float32Array(SNOW_GRID_SIZE * SNOW_GRID_SIZE);
  const roadMask = new Uint8Array(SNOW_GRID_SIZE * SNOW_GRID_SIZE);
  let totalRoadCells = 0;
  let clearedRoadCells = 0;
  let radarDirty = true;

  const isOnRoad = (x: number, z: number): boolean => {
    for (let i = 0; i < ROAD_BOXES.length; i++) {
      const rb = ROAD_BOXES[i];
      if (Math.abs(x - rb.x) <= rb.w / 2 && Math.abs(z - rb.z) <= rb.d / 2) {
        return true;
      }
    }
    return false;
  };

  // Precompute road mask for accurate % cleared tracking
  for (let gz = 0; gz < SNOW_GRID_SIZE; gz++) {
    for (let gx = 0; gx < SNOW_GRID_SIZE; gx++) {
      const wx = ((gx + 0.5) / SNOW_GRID_SIZE) * (WORLD_HALF * 2) - WORLD_HALF;
      const wz = ((gz + 0.5) / SNOW_GRID_SIZE) * (WORLD_HALF * 2) - WORLD_HALF;
      const idx = gz * SNOW_GRID_SIZE + gx;
      if (isOnRoad(wx, wz)) {
        roadMask[idx] = 1;
        totalRoadCells++;
      } else {
        roadMask[idx] = 0;
      }
    }
  }

  const worldToCanvas = (wx: number, wz: number): [number, number] => [
    ((wx + WORLD_HALF) / (WORLD_HALF * 2)) * SNOW_CANVAS_SIZE,
    ((wz + WORLD_HALF) / (WORLD_HALF * 2)) * SNOW_CANVAS_SIZE,
  ];

  const resetSnow = (depthMultiplier: number) => {
    clearedRoadCells = 0;
    snowGrid.fill(1);
    snowCtx.clearRect(0, 0, SNOW_CANVAS_SIZE, SNOW_CANVAS_SIZE);

    // Paint thick sparkling snow strictly on drivable road masks with gentle drift shade variation
    snowCtx.save();
    ROAD_BOXES.forEach((rb) => {
      const [x1, y1] = worldToCanvas(rb.x - rb.w / 2, rb.z - rb.d / 2);
      const [x2, y2] = worldToCanvas(rb.x + rb.w / 2, rb.z + rb.d / 2);
      snowCtx.fillStyle = '#eff5fd';
      snowCtx.fillRect(x1 - 1, y1 - 1, x2 - x1 + 2, y2 - y1 + 2);
    });

    // Add soft blue-white snowdrift billows over roads so depth reads immediately
    for (let i = 0; i < 160; i++) {
      const wx = (Math.random() - 0.5) * 56;
      const wz = (Math.random() - 0.5) * 54;
      if (!isOnRoad(wx, wz)) continue;
      const [cx, cy] = worldToCanvas(wx, wz);
      const rad = 8 + Math.random() * 14 * Math.min(1.5, depthMultiplier);
      const grad = snowCtx.createRadialGradient(cx, cy, 1, cx, cy, rad);
      if (Math.random() > 0.45) {
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      } else {
        grad.addColorStop(0, 'rgba(182, 208, 238, 0.45)');
        grad.addColorStop(1, 'rgba(182, 208, 238, 0)');
      }
      snowCtx.fillStyle = grad;
      snowCtx.beginPath();
      snowCtx.arc(cx, cy, rad, 0, Math.PI * 2);
      snowCtx.fill();
    }

    // Keep snow strictly clipped over roads so plaza edge looks crisp
    snowCtx.globalCompositeOperation = 'destination-in';
    snowCtx.fillStyle = '#ffffff';
    ROAD_BOXES.forEach((rb) => {
      const [x1, y1] = worldToCanvas(rb.x - rb.w / 2, rb.z - rb.d / 2);
      const [x2, y2] = worldToCanvas(rb.x + rb.w / 2, rb.z + rb.d / 2);
      snowCtx.fillRect(x1, y1, x2 - x1, y2 - y1);
    });
    snowCtx.restore();

    // Small welcoming cleared apron right in front of the garage bay!
    meltCircle(GARAGE_POS.x, GARAGE_POS.z - 0.6, 3.3, 1);

    snowTexture.needsUpdate = true;
    radarDirty = true;
  };

  // Clears a blade-wide oriented rectangle on both visual canvas & logical grid
  const clearSnowStroke = (
    cx: number,
    cz: number,
    heading: number,
    bladeWidth: number,
  ): number => {
    const [px, py] = worldToCanvas(cx, cz);
    const pxPerMeter = SNOW_CANVAS_SIZE / (WORLD_HALF * 2);
    const bwPx = bladeWidth * pxPerMeter;
    const bhPx = 1.9 * pxPerMeter;

    // 1) Faint bluish-white piled ridge just outside the cleared edge
    snowCtx.save();
    snowCtx.translate(px, py);
    snowCtx.rotate(-heading);
    snowCtx.globalCompositeOperation = 'source-atop';
    snowCtx.fillStyle = 'rgba(202, 224, 248, 0.55)';
    snowCtx.fillRect(-bwPx * 0.5 - 3, -bhPx * 0.5 - 1, 4, bhPx + 2);
    snowCtx.fillRect(bwPx * 0.5 - 1, -bhPx * 0.5 - 1, 4, bhPx + 2);

    // 2) Crisp asphalt cutout right behind the blade
    snowCtx.globalCompositeOperation = 'destination-out';
    snowCtx.fillStyle = 'rgba(0, 0, 0, 1)';
    snowCtx.beginPath();
    if (typeof snowCtx.roundRect === 'function') {
      snowCtx.roundRect(-bwPx * 0.5, -bhPx * 0.5, bwPx, bhPx, bhPx * 0.35);
    } else {
      snowCtx.rect(-bwPx * 0.5, -bhPx * 0.5, bwPx, bhPx);
    }
    snowCtx.fill();
    snowCtx.restore();

    // Update logical grid
    const halfW = bladeWidth * 0.5;
    const halfD = 0.95;
    const cosH = Math.cos(heading);
    const sinH = Math.sin(heading);
    const bound = Math.max(halfW, halfD) + 0.4;
    const gxMin = Math.max(0, Math.floor(((cx - bound + WORLD_HALF) / (WORLD_HALF * 2)) * SNOW_GRID_SIZE));
    const gxMax = Math.min(SNOW_GRID_SIZE - 1, Math.ceil(((cx + bound + WORLD_HALF) / (WORLD_HALF * 2)) * SNOW_GRID_SIZE));
    const gzMin = Math.max(0, Math.floor(((cz - bound + WORLD_HALF) / (WORLD_HALF * 2)) * SNOW_GRID_SIZE));
    const gzMax = Math.min(SNOW_GRID_SIZE - 1, Math.ceil(((cz + bound + WORLD_HALF) / (WORLD_HALF * 2)) * SNOW_GRID_SIZE));

    let clearedThisCall = 0;
    for (let gz = gzMin; gz <= gzMax; gz++) {
      const wz = ((gz + 0.5) / SNOW_GRID_SIZE) * (WORLD_HALF * 2) - WORLD_HALF;
      for (let gx = gxMin; gx <= gxMax; gx++) {
        const idx = gz * SNOW_GRID_SIZE + gx;
        if (roadMask[idx] === 0 || snowGrid[idx] <= 0) continue;
        const wx = ((gx + 0.5) / SNOW_GRID_SIZE) * (WORLD_HALF * 2) - WORLD_HALF;
        const dx = wx - cx;
        const dz = wz - cz;
        const lx = dx * cosH - dz * sinH;
        const lz = dx * sinH + dz * cosH;
        if (Math.abs(lx) <= halfW && Math.abs(lz) <= halfD) {
          clearedThisCall += snowGrid[idx];
          snowGrid[idx] = 0;
          clearedRoadCells++;
        }
      }
    }

    if (clearedThisCall > 0) {
      snowTexture.needsUpdate = true;
      radarDirty = true;
    }
    return clearedThisCall;
  };

  const meltCircle = (cx: number, cz: number, radius: number, strength: number): number => {
    const [px, py] = worldToCanvas(cx, cz);
    const pxPerMeter = SNOW_CANVAS_SIZE / (WORLD_HALF * 2);
    const rPx = radius * pxPerMeter;

    snowCtx.save();
    snowCtx.globalCompositeOperation = 'destination-out';
    const grad = snowCtx.createRadialGradient(px, py, rPx * 0.25, px, py, rPx);
    grad.addColorStop(0, `rgba(0,0,0,${Math.min(1, strength)})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    snowCtx.fillStyle = grad;
    snowCtx.beginPath();
    snowCtx.arc(px, py, rPx, 0, Math.PI * 2);
    snowCtx.fill();
    snowCtx.restore();

    const gxMin = Math.max(0, Math.floor(((cx - radius + WORLD_HALF) / (WORLD_HALF * 2)) * SNOW_GRID_SIZE));
    const gxMax = Math.min(SNOW_GRID_SIZE - 1, Math.ceil(((cx + radius + WORLD_HALF) / (WORLD_HALF * 2)) * SNOW_GRID_SIZE));
    const gzMin = Math.max(0, Math.floor(((cz - radius + WORLD_HALF) / (WORLD_HALF * 2)) * SNOW_GRID_SIZE));
    const gzMax = Math.min(SNOW_GRID_SIZE - 1, Math.ceil(((cz + radius + WORLD_HALF) / (WORLD_HALF * 2)) * SNOW_GRID_SIZE));
    const rSq = radius * radius;
    let clearedThisCall = 0;
    for (let gz = gzMin; gz <= gzMax; gz++) {
      const wz = ((gz + 0.5) / SNOW_GRID_SIZE) * (WORLD_HALF * 2) - WORLD_HALF;
      for (let gx = gxMin; gx <= gxMax; gx++) {
        const idx = gz * SNOW_GRID_SIZE + gx;
        if (roadMask[idx] === 0 || snowGrid[idx] <= 0) continue;
        const wx = ((gx + 0.5) / SNOW_GRID_SIZE) * (WORLD_HALF * 2) - WORLD_HALF;
        const dSq = (wx - cx) * (wx - cx) + (wz - cz) * (wz - cz);
        if (dSq <= rSq) {
          clearedThisCall += snowGrid[idx];
          snowGrid[idx] = 0;
          clearedRoadCells++;
        }
      }
    }
    if (clearedThisCall > 0) {
      snowTexture.needsUpdate = true;
      radarDirty = true;
    }
    return clearedThisCall;
  };

  // 5) Central Town Square Clock Tower!
  const clockTower = buildChalet(tex, {
    w: 5.4,
    d: 5.4,
    h: 8.6,
    wallColor: 0xeee5d5,
    roofColor: 0x455a75,
    hasClock: true,
  });
  clockTower.group.position.set(0, 0.25, 0);
  group.add(clockTower.group);
  buildings.push(clockTower);
  obstacles.push({ x: 0, z: 0, r: 4.1, kind: 'building' });

  // Cozy chalets framing the town blocks & perimeter (never blocking roads!)
  const buildingSpecs: Array<{
    x: number;
    z: number;
    rot?: number;
    w: number;
    d: number;
    h: number;
    wallColor: number;
    roofColor: number;
    hasAwning?: boolean;
    awningColor?: number;
    hasBay?: boolean;
  }> = [
    // South Town Garage Shop (facing North onto Garage apron!)
    { x: 0, z: 33.4, rot: Math.PI, w: 9.2, d: 6.2, h: 4.6, wallColor: 0x8f5b3a, roofColor: 0x3b4859, hasBay: true },
    // North Bakery & Cafe
    { x: -9.5, z: -29.8, rot: 0, w: 8.6, d: 5.8, h: 4.2, wallColor: 0xf4dec6, roofColor: 0x8e3a38, hasAwning: true, awningColor: 0xd13834 },
    { x: 9.5, z: -29.8, rot: 0, w: 7.4, d: 5.6, h: 4.8, wallColor: 0xe6e0d2, roofColor: 0x3c5c52, hasAwning: true, awningColor: 0x2f7d5b },
    // West chalets
    { x: -31.8, z: -11, rot: Math.PI / 2, w: 7.2, d: 5.4, h: 4.4, wallColor: 0xede2d4, roofColor: 0x7c4638 },
    { x: -31.8, z: 9, rot: Math.PI / 2, w: 7.8, d: 5.6, h: 4.0, wallColor: 0xd8e1e8, roofColor: 0x455366, hasAwning: true, awningColor: 0x2e6e96 },
    // South-West & South-East cabins
    { x: -16, z: 29.8, rot: Math.PI, w: 7.0, d: 5.4, h: 3.8, wallColor: 0xc28e64, roofColor: 0x5c3f34 },
    { x: 16, z: 29.8, rot: Math.PI, w: 7.2, d: 5.4, h: 4.2, wallColor: 0xeee3cf, roofColor: 0x883b36 },
    // Inner quadrant cozy kiosks / cottages tucked neatly inside the blocks!
    { x: -17, z: -15.5, rot: 0, w: 4.6, d: 4.2, h: 3.2, wallColor: 0xf0d9c2, roofColor: 0x8f3e3b, hasAwning: true, awningColor: 0xe09626 },
    { x: 17, z: -15.5, rot: 0, w: 4.6, d: 4.2, h: 3.4, wallColor: 0xdce6ed, roofColor: 0x3d5469 },
    { x: -17, z: 14.5, rot: Math.PI, w: 4.5, d: 4.0, h: 3.1, wallColor: 0xcfa47a, roofColor: 0x49614e },
    { x: 17, z: 14.5, rot: Math.PI, w: 4.5, d: 4.0, h: 3.1, wallColor: 0xede0d3, roofColor: 0x7b423a },
  ];

  buildingSpecs.forEach((spec) => {
    const b = buildChalet(tex, spec);
    b.group.position.set(spec.x, 0, spec.z);
    if (spec.rot) b.group.rotation.y = spec.rot;
    group.add(b.group);
    buildings.push(b);
    b.windowMats.forEach((m) => windowMats.push(m));
    // Transform chimney top to world coordinates
    const ct = b.chimneyTop.clone();
    if (spec.rot) ct.applyAxisAngle(new THREE.Vector3(0, 1, 0), spec.rot);
    ct.x += spec.x;
    ct.z += spec.z;
    chimneyPositions.push(ct);
    obstacles.push({
      x: spec.x,
      z: spec.z,
      r: Math.max(spec.w, spec.d) * 0.48,
      kind: 'building',
    });
  });

  // Glowing golden Garage trigger pad right in front of the bay!
  const garagePadRingGeo = new THREE.RingGeometry(2.6, 3.15, 32);
  garagePadRingGeo.rotateX(-Math.PI / 2);
  const garageBeaconRing = new THREE.Mesh(
    garagePadRingGeo,
    new THREE.MeshBasicMaterial({
      color: 0xffc64b,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  garageBeaconRing.position.set(GARAGE_POS.x, 0.14, GARAGE_POS.z);
  garageBeaconRing.renderOrder = 3;
  group.add(garageBeaconRing);

  // 6) Warm street lamps lining the town square corners
  const lampCoords: Array<[number, number]> = [
    [-6.6, -4.8],
    [6.6, -4.8],
    [-6.6, 4.8],
    [6.6, 4.8],
    [-20, -26.5],
    [0, -26.5],
    [20, -26.5],
    [-7.2, 24.5],
    [7.2, 24.5],
  ];
  lampCoords.forEach(([lx, lz]) => {
    const lamp = buildLampPost(tex);
    lamp.group.position.set(lx, 0, lz);
    group.add(lamp.group);
    lampBulbMats.push(lamp.bulbMat);
    lampHalos.push(lamp.halo);
    obstacles.push({ x: lx, z: lz, r: 0.55, kind: 'pole' });
  });

  // 7) Instanced Pine Forest Groves + distant Alpine Peaks!
  const pinePositions: Array<{ x: number; z: number; scale: number; rot: number }> = [];
  // Inner plaza accent pines
  [
    [-5.2, 0, 1.05],
    [5.2, 0, 1.0],
  ].forEach(([px, pz, sc]) => {
    pinePositions.push({ x: px, z: pz, scale: sc, rot: Math.random() * Math.PI * 2 });
  });

  // Natural perimeter forest ring (outside roads, leaving East creek view clean)
  for (let i = 0; i < 190; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 33 + Math.random() * 44;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;
    // Skip right on the creek ice or garage
    if (tx > 28 && tx < 42 && Math.abs(tz) < 48) continue;
    if (Math.abs(tx) < 12 && tz > 25 && tz < 38) continue;
    if (Math.abs(tx) < 30 && Math.abs(tz) < 28) continue;
    pinePositions.push({
      x: tx,
      z: tz,
      scale: 0.85 + Math.random() * 0.55,
      rot: Math.random() * Math.PI * 2,
    });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 1.8, 7);
  trunkGeo.translate(0, 0.9, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3e2a, roughness: 0.92 });
  const tier1Geo = new THREE.ConeGeometry(2.1, 3.0, 7);
  tier1Geo.translate(0, 2.5, 0);
  const tier2Geo = new THREE.ConeGeometry(1.55, 2.6, 7);
  tier2Geo.translate(0, 4.1, 0);
  const tier3Geo = new THREE.ConeGeometry(0.95, 2.0, 7);
  tier3Geo.translate(0, 5.4, 0);
  const snowTipGeo = new THREE.ConeGeometry(0.75, 1.05, 7);
  snowTipGeo.translate(0, 6.0, 0);

  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0x2d5e48,
    roughness: 0.88,
    metalness: 0.02,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    roughness: 0.92,
  });

  const count = pinePositions.length;
  const trunksIM = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const tier1IM = new THREE.InstancedMesh(tier1Geo, foliageMat, count);
  const tier2IM = new THREE.InstancedMesh(tier2Geo, foliageMat, count);
  const tier3IM = new THREE.InstancedMesh(tier3Geo, foliageMat, count);
  const tipsIM = new THREE.InstancedMesh(snowTipGeo, snowCapMat, count);

  tier1IM.castShadow = true;
  tier2IM.castShadow = true;
  tier3IM.castShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  pinePositions.forEach((p, idx) => {
    const distFromTown = Math.max(Math.abs(p.x) - 31, Math.abs(p.z) - 31, 0);
    const yBase =
      distFromTown > 0
        ? Math.min(22, Math.pow(distFromTown * 0.09, 1.55) * (1.2 + 0.35 * Math.sin(p.x * 0.07) * Math.cos(p.z * 0.07)))
        : 0;
    dummy.position.set(p.x, yBase, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    trunksIM.setMatrixAt(idx, dummy.matrix);
    tier1IM.setMatrixAt(idx, dummy.matrix);
    tier2IM.setMatrixAt(idx, dummy.matrix);
    tier3IM.setMatrixAt(idx, dummy.matrix);
    tipsIM.setMatrixAt(idx, dummy.matrix);

    // Subtle pine shade variation
    const hueShift = ((idx * 17) % 10) / 10;
    tint.setHSL(0.41 + (hueShift - 0.5) * 0.04, 0.36, 0.25 + hueShift * 0.08);
    tier1IM.setColorAt(idx, tint);
    tier2IM.setColorAt(idx, tint);
    tier3IM.setColorAt(idx, tint);
  });
  [trunksIM, tier1IM, tier2IM, tier3IM, tipsIM].forEach((im) => {
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    group.add(im);
  });

  // Distant snow-capped alpine mountain ring around the valley horizon!
  const peakMat = new THREE.MeshStandardMaterial({
    color: 0x768ca8,
    roughness: 0.94,
    flatShading: true,
  });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.14;
    const dist = 88 + (i % 3) * 14;
    const h = 28 + (i % 4) * 12;
    const r = 20 + (i % 3) * 6;
    const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), peakMat);
    peak.position.set(Math.cos(a) * dist, h * 0.36, Math.sin(a) * dist);
    peak.rotation.y = i * 0.7;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.44, h * 0.44, 6), snowCapMat);
    cap.position.y = h * 0.29;
    peak.add(cap);
    group.add(peak);
  }

  // 8) Interactive bonkable Snowmen on road shoulders & square corners!
  const snowmanCoords: Array<[number, number]> = [
    [-19.2, -19.2],
    [19.2, -19.2],
    [-19.2, 16.5],
    [19.2, 16.5],
    [-8.5, -13.5],
    [8.5, -13.5],
    [-25.5, 4.5],
    [25.5, -7.5],
  ];
  snowmanCoords.forEach(([sx, sz], idx) => {
    const sm = buildSnowman(tex);
    sm.position.set(sx, 0, sz);
    sm.rotation.y = Math.atan2(-sx, -sz);
    group.add(sm);
    snowmen.push({ x: sx, z: sz, group: sm, bonked: false, respawnAnim: 1 });
    obstacles.push({ x: sx, z: sz, r: 0.9, kind: 'snowman', hittable: true, meshIndex: idx });
  });

  // 9) Glowing Golden Pickups placed around sweet drift corners
  const pickupCoords: Array<[number, number]> = [
    [0, -22],
    [-23, -1],
    [23, -1],
    [0, 9],
    [-11, -9],
    [11, 9],
  ];
  pickupCoords.forEach(([px, pz]) => {
    const p = buildGoldenPickup(tex);
    p.position.set(px, 0, pz);
    group.add(p);
    pickups.push({ x: px, z: pz, group: p, collected: false });
  });

  // Apply initial snow
  resetSnow(1.0);

  const applyShiftMood = (shift: ShiftConfig) => {
    windowMats.forEach((m) => {
      m.emissiveIntensity = shift.windowGlow;
    });
    lampBulbMats.forEach((m) => {
      m.emissiveIntensity = shift.lampGlow;
    });
    lampHalos.forEach((h) => {
      (h.material as THREE.MeshBasicMaterial).opacity = Math.min(0.68, 0.22 + shift.lampGlow * 0.14);
    });
  };

  const updateDecor = (elapsed: number, cameraQuat: THREE.Quaternion) => {
    // Softly rotate & bob golden pickups
    pickups.forEach((p, idx) => {
      if (p.collected) return;
      p.group.position.y = Math.sin(elapsed * 2.6 + idx) * 0.2;
      p.group.rotation.y = elapsed * 1.6 + idx;
    });

    // Billboard warm lamp halos toward isometric camera
    lampHalos.forEach((h) => {
      h.quaternion.copy(cameraQuat);
    });

    // Gentle scale pulse on Garage bay marker ring
    const s = 1 + Math.sin(elapsed * 2.4) * 0.045;
    garageBeaconRing.scale.set(s, s, 1);

    // Pop snowmen back up smoothly when shift resets
    snowmen.forEach((sm) => {
      if (sm.bonked) {
        sm.group.visible = false;
      } else {
        sm.group.visible = true;
        if (sm.respawnAnim < 1) {
          sm.respawnAnim = Math.min(1, sm.respawnAnim + 0.08);
          sm.group.scale.setScalar(sm.respawnAnim);
        }
      }
    });
  };

  const drawRadar = (
    targetCanvas: HTMLCanvasElement,
    truckX: number,
    truckZ: number,
    truckHeading: number,
  ) => {
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;
    const w = targetCanvas.width;
    const h = targetCanvas.height;

    if (radarDirty) {
      const rCtx = radarCanvas.getContext('2d')!;
      rCtx.clearRect(0, 0, radarCanvas.width, radarCanvas.height);
      rCtx.fillStyle = 'rgba(20, 30, 44, 0.88)';
      rCtx.fillRect(0, 0, 96, 96);

      // Draw every road cell: crisp slate if cleared, frosty sky-white if snow remains
      const cellPx = 96 / SNOW_GRID_SIZE;
      const step = 2;
      for (let gz = 0; gz < SNOW_GRID_SIZE; gz += step) {
        for (let gx = 0; gx < SNOW_GRID_SIZE; gx += step) {
          const idx = gz * SNOW_GRID_SIZE + gx;
          if (roadMask[idx] === 0) continue;
          rCtx.fillStyle = snowGrid[idx] > 0.1 ? '#dceaff' : '#4a607a';
          rCtx.fillRect(gx * cellPx, gz * cellPx, cellPx * step + 0.5, cellPx * step + 0.5);
        }
      }
      // Garage bay golden dot
      const [gx, gy] = [
        ((GARAGE_POS.x + WORLD_HALF) / (WORLD_HALF * 2)) * 96,
        ((GARAGE_POS.z + WORLD_HALF) / (WORLD_HALF * 2)) * 96,
      ];
      rCtx.fillStyle = '#ffc64b';
      rCtx.beginPath();
      rCtx.arc(gx, gy, 3.6, 0, Math.PI * 2);
      rCtx.fill();
      radarDirty = false;
    }

    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(radarCanvas, 0, 0, w, h);

    // Draw uncollected golden pickups
    ctx.fillStyle = '#ffd24c';
    pickups.forEach((p) => {
      if (p.collected) return;
      const px = ((p.x + WORLD_HALF) / (WORLD_HALF * 2)) * w;
      const pz = ((p.z + WORLD_HALF) / (WORLD_HALF * 2)) * h;
      ctx.beginPath();
      ctx.arc(px, pz, 2.3, 0, Math.PI * 2);
      ctx.fill();
    });

    // Draw player truck chevron
    const tx = ((truckX + WORLD_HALF) / (WORLD_HALF * 2)) * w;
    const tz = ((truckZ + WORLD_HALF) / (WORLD_HALF * 2)) * h;
    ctx.save();
    ctx.translate(tx, tz);
    ctx.rotate(-truckHeading + Math.PI);
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(4, 4);
    ctx.lineTo(0, 2.2);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  return {
    group,
    obstacles,
    snowmen,
    pickups,
    chimneyPositions,
    windowMats,
    lampBulbMats,
    lampHalos,
    garageBeaconRing,
    snowCanvas,
    snowCtx,
    snowTexture,
    snowGrid,
    roadMask,
    totalRoadCells,
    clearedRoadCells,
    radarCanvas,
    radarDirty,
    isOnRoad,
    clearSnowStroke,
    meltCircle,
    resetSnow,
    getClearPercent: () => (totalRoadCells === 0 ? 100 : Math.min(100, (clearedRoadCells / totalRoadCells) * 100)),
    applyShiftMood,
    updateDecor,
    drawRadar,
    dispose: () => {
      snowTexture.dispose();
    },
  };
}
