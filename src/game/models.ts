import * as THREE from 'three';
import { ProceduralTextures } from './textures';
import { PaintKey, UpgradeLevels } from './types';
import { PAINT_DEFS } from './upgrades';

export interface TruckVisualRefs {
  root: THREE.Group;
  bodyGroup: THREE.Group; // squashes/stretches & pitches/rolls on accel/drift/bonk
  cabPaintMat: THREE.MeshPhysicalMaterial;
  accentMat: THREE.MeshStandardMaterial;
  bladePivot: THREE.Group;
  bladeScaleGroup: THREE.Group;
  frontWheelL: THREE.Group;
  frontWheelR: THREE.Group;
  wheelMeshes: THREE.Mesh[];
  beaconGroup: THREE.Group;
  beaconLight: THREE.PointLight | null;
  headlightGlows: THREE.Mesh[];
  tailLightMat: THREE.MeshStandardMaterial;
  spreaderGroup: THREE.Group;
  exhaustStacks: THREE.Group;
  roofFloodBar: THREE.Group;
  chainsRingMeshes: THREE.Mesh[];
  applyUpgrades: (upgrades: UpgradeLevels, paint: PaintKey) => void;
}

export interface BuildingRefs {
  group: THREE.Group;
  windowMats: THREE.MeshStandardMaterial[];
  chimneyTop: THREE.Vector3;
}

function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

function addContactShadow(
  parent: THREE.Object3D,
  tex: THREE.CanvasTexture,
  w: number,
  d: number,
  opacity = 0.48,
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, d);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 0.03;
  m.renderOrder = 2;
  parent.add(m);
  return m;
}

/**
 * Hero Snow-Plow Truck — composite 14+ part procedural model
 * Forward direction is +Z (or -Z? We'll use +Z as forward consistently!).
 */
export function buildPlowTruck(
  tex: ProceduralTextures,
  isSoftwareGl: boolean,
): TruckVisualRefs {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  addContactShadow(root, tex.contactShadow, 3.8, 5.2, 0.52);

  // Materials with strong roughness/metalness contrast
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x262c36,
    roughness: 0.65,
    metalness: 0.55,
  });
  const cabPaintMat = new THREE.MeshPhysicalMaterial({
    color: 0xd13834,
    roughness: 0.28,
    metalness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xf5b83d,
    roughness: 0.35,
    metalness: 0.45,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x2b4560,
    roughness: 0.08,
    metalness: 0.65,
    envMapIntensity: 1.4,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x1e2126,
    roughness: 0.92,
    metalness: 0.04,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xd2d8e2,
    roughness: 0.24,
    metalness: 0.85,
  });
  const bladeSteelMat = new THREE.MeshStandardMaterial({
    color: 0x454e5d,
    roughness: 0.4,
    metalness: 0.72,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: tex.hazardStripe,
    roughness: 0.55,
    metalness: 0.15,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xc82424,
    emissive: 0xff2b2b,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });
  const woodBedMat = new THREE.MeshStandardMaterial({
    map: tex.timberWall,
    roughness: 0.86,
    metalness: 0.02,
  });

  // 1) Heavy steel chassis frame rails
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.32, 3.6), chassisMat);
  frame.position.set(0, 0.58, -0.1);
  frame.castShadow = true;
  frame.receiveShadow = true;
  bodyGroup.add(frame);

  // Rear heavy bumper
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.26, 0.24), chassisMat);
  rearBumper.position.set(0, 0.54, -1.94);
  rearBumper.castShadow = true;
  bodyGroup.add(rearBumper);

  // 2) Beveled hood / engine bay
  const hoodShape = makeRoundedRectShape(1.74, 1.32, 0.22);
  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
    depth: 0.62,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.09,
    bevelSegments: 2,
  });
  hoodGeo.rotateX(-Math.PI / 2);
  const hood = new THREE.Mesh(hoodGeo, cabPaintMat);
  hood.position.set(0, 0.76, 0.92);
  hood.castShadow = true;
  hood.receiveShadow = true;
  bodyGroup.add(hood);

  // Front grille with chrome slats
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.48, 0.1), chassisMat);
  grille.position.set(0, 1.05, 1.66);
  bodyGroup.add(grille);
  for (let i = -1; i <= 1; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.06, 0.12), alloyMat);
    slat.position.set(0, 1.05 + i * 0.14, 1.67);
    bodyGroup.add(slat);
  }

  // 3) Beveled cozy cab shell
  const cabShape = makeRoundedRectShape(1.72, 1.38, 0.2);
  const cabGeo = new THREE.ExtrudeGeometry(cabShape, {
    depth: 1.08,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  cabGeo.rotateX(-Math.PI / 2);
  const cab = new THREE.Mesh(cabGeo, cabPaintMat);
  cab.position.set(0, 0.85, 0.08);
  cab.castShadow = true;
  cab.receiveShadow = true;
  bodyGroup.add(cab);

  // Cab roof cap stripe
  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 1.08), accentMat);
  roofTrim.position.set(0, 2.02, 0.08);
  bodyGroup.add(roofTrim);

  // Windshield + side windows + rear window
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.48, 0.08), glassMat);
  windshield.position.set(0, 1.62, 0.83);
  windshield.rotation.x = -0.14;
  bodyGroup.add(windshield);

  const sideWinGeo = new THREE.BoxGeometry(0.08, 0.44, 0.92);
  const winL = new THREE.Mesh(sideWinGeo, glassMat);
  winL.position.set(-0.91, 1.62, 0.1);
  bodyGroup.add(winL);
  const winR = new THREE.Mesh(sideWinGeo, glassMat);
  winR.position.set(0.91, 1.62, 0.1);
  bodyGroup.add(winR);

  const rearWin = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.42, 0.08), glassMat);
  rearWin.position.set(0, 1.62, -0.68);
  bodyGroup.add(rearWin);

  // Dual side mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.18, 0.28, 0.08);
  const mirrorL = new THREE.Mesh(mirrorGeo, chassisMat);
  mirrorL.position.set(-1.02, 1.48, 0.56);
  bodyGroup.add(mirrorL);
  const mirrorR = new THREE.Mesh(mirrorGeo, chassisMat);
  mirrorR.position.set(1.02, 1.48, 0.56);
  bodyGroup.add(mirrorR);

  // 4) Rear wooden cargo bed with side rails
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.16, 1.56), woodBedMat);
  bedFloor.position.set(0, 0.8, -1.16);
  bedFloor.castShadow = true;
  bedFloor.receiveShadow = true;
  bodyGroup.add(bedFloor);

  const bedSideGeo = new THREE.BoxGeometry(0.14, 0.46, 1.58);
  const bedL = new THREE.Mesh(bedSideGeo, cabPaintMat);
  bedL.position.set(-0.88, 1.06, -1.16);
  bedL.castShadow = true;
  bodyGroup.add(bedL);
  const bedR = new THREE.Mesh(bedSideGeo, cabPaintMat);
  bedR.position.set(0.88, 1.06, -1.16);
  bedR.castShadow = true;
  bodyGroup.add(bedR);

  const bedTail = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.42, 0.14), hazardMat);
  bedTail.position.set(0, 1.04, -1.9);
  bedTail.castShadow = true;
  bodyGroup.add(bedTail);

  // Tail lights
  const tailGeo = new THREE.BoxGeometry(0.28, 0.14, 0.08);
  const tlL = new THREE.Mesh(tailGeo, tailLightMat);
  tlL.position.set(-0.68, 0.72, -1.98);
  bodyGroup.add(tlL);
  const tlR = new THREE.Mesh(tailGeo, tailLightMat);
  tlR.position.set(0.68, 0.72, -1.98);
  bodyGroup.add(tlR);

  // 5) Headlights + subtle glow cones
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffe49e,
    emissiveIntensity: 2.2,
    roughness: 0.1,
  });
  const headlightGlows: THREE.Mesh[] = [];
  [-0.64, 0.64].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 14), headlightMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(x, 1.08, 1.66);
    bodyGroup.add(hl);

    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.95),
      new THREE.MeshBasicMaterial({
        map: tex.softGlow,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    halo.position.set(x, 1.08, 1.78);
    bodyGroup.add(halo);
    headlightGlows.push(halo);
  });

  // 6) Spinning rooftop amber beacon lightbar
  const beaconBar = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.1, 0.24), chassisMat);
  beaconBar.position.set(0, 2.09, 0.12);
  bodyGroup.add(beaconBar);

  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(0, 2.2, 0.12);
  const domeMat = new THREE.MeshStandardMaterial({
    color: 0xffa824,
    emissive: 0xff9200,
    emissiveIntensity: 2.4,
    roughness: 0.15,
    transparent: true,
    opacity: 0.92,
  });
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.2, 12), domeMat);
  beaconGroup.add(dome);
  const beaconArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.08, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xffc64d }),
  );
  beaconArm.visible = false;
  beaconGroup.add(beaconArm);
  bodyGroup.add(beaconGroup);

  const beaconLight = isSoftwareGl
    ? null
    : new THREE.PointLight(0xffa928, 1.6, 8, 2);
  if (beaconLight) {
    beaconLight.position.set(0, 2.6, 0.12);
    bodyGroup.add(beaconLight);
  }

  // Upgrade-unlocked Roof Floodlight Bar
  const roofFloodBar = new THREE.Group();
  roofFloodBar.position.set(0, 2.1, 0.56);
  const floodFrame = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 0.12), chassisMat);
  roofFloodBar.add(floodFrame);
  [-0.45, -0.15, 0.15, 0.45].forEach((fx) => {
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.14), headlightMat);
    bulb.position.set(fx, 0.0, 0.03);
    roofFloodBar.add(bulb);
  });
  roofFloodBar.visible = false;
  bodyGroup.add(roofFloodBar);

  // Upgrade-unlocked Twin Exhaust Stacks
  const exhaustStacks = new THREE.Group();
  [-0.96, 0.96].forEach((ex) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.38, 10), alloyMat);
    pipe.position.set(ex, 1.56, -0.58);
    pipe.castShadow = true;
    exhaustStacks.add(pipe);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.18, 10), chassisMat);
    tip.position.set(ex, 2.28, -0.62);
    tip.rotation.x = -0.35;
    exhaustStacks.add(tip);
  });
  exhaustStacks.visible = false;
  bodyGroup.add(exhaustStacks);

  // Upgrade-unlocked Yellow Salt Spreader Hopper in bed
  const spreaderGroup = new THREE.Group();
  spreaderGroup.position.set(0, 1.05, -1.25);
  const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.36, 0.72, 4), accentMat);
  hopper.rotation.y = Math.PI / 4;
  hopper.position.y = 0.28;
  hopper.castShadow = true;
  spreaderGroup.add(hopper);
  const saltMound = new THREE.Mesh(
    new THREE.ConeGeometry(0.56, 0.32, 8),
    new THREE.MeshStandardMaterial({ color: 0xf0f6ff, roughness: 0.95 }),
  );
  saltMound.position.y = 0.72;
  spreaderGroup.add(saltMound);
  spreaderGroup.visible = false;
  bodyGroup.add(spreaderGroup);

  // 7) 4 chunky tires with steering front knuckles + optional snow chains
  const wheelMeshes: THREE.Mesh[] = [];
  const chainsRingMeshes: THREE.Mesh[] = [];
  const tireGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.44, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.46, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const chainGeo = new THREE.TorusGeometry(0.525, 0.038, 6, 14);
  chainGeo.rotateY(Math.PI / 2);

  function buildWheel(x: number, z: number): THREE.Group {
    const knuckle = new THREE.Group();
    knuckle.position.set(x, 0.52, z);
    const tire = new THREE.Mesh(tireGeo, rubberMat);
    tire.castShadow = true;
    tire.receiveShadow = true;
    const rim = new THREE.Mesh(rimGeo, alloyMat);
    tire.add(rim);
    const chain = new THREE.Mesh(chainGeo, alloyMat);
    chain.visible = false;
    tire.add(chain);
    chainsRingMeshes.push(chain);
    knuckle.add(tire);
    wheelMeshes.push(tire);
    root.add(knuckle);
    return knuckle;
  }

  const frontWheelL = buildWheel(-1.02, 1.08);
  const frontWheelR = buildWheel(1.02, 1.08);
  buildWheel(-1.02, -1.16);
  buildWheel(1.02, -1.16);

  // 8) Heavy-duty curved Snow Plow Blade (ExtrudeGeometry arc!) mounted on hydraulic arms
  const bladePivot = new THREE.Group();
  bladePivot.position.set(0, 0.14, 1.72);
  root.add(bladePivot);

  // Hydraulic push frame
  [-0.5, 0.5].forEach((hx) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.85), chassisMat);
    arm.position.set(hx, 0.42, 0.28);
    bladePivot.add(arm);
  });

  const bladeScaleGroup = new THREE.Group();
  bladeScaleGroup.position.set(0, 0, 0.68);
  bladePivot.add(bladeScaleGroup);

  // Curved C-profile snow moldboard
  const arcShape = new THREE.Shape();
  arcShape.moveTo(0, 0);
  arcShape.quadraticCurveTo(0.28, 0.36, 0.02, 0.88);
  arcShape.lineTo(-0.14, 0.86);
  arcShape.quadraticCurveTo(0.1, 0.36, -0.16, 0.02);
  arcShape.closePath();

  const bladeLen = 2.95;
  const bladeGeo = new THREE.ExtrudeGeometry(arcShape, {
    depth: bladeLen,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 10,
  });
  bladeGeo.translate(0, 0, -bladeLen / 2);
  bladeGeo.rotateY(Math.PI / 2);

  const moldboard = new THREE.Mesh(bladeGeo, accentMat);
  moldboard.position.set(0, 0.04, 0.0);
  moldboard.castShadow = true;
  moldboard.receiveShadow = true;
  bladeScaleGroup.add(moldboard);

  // Steel bottom cutting edge
  const cuttingEdge = new THREE.Mesh(new THREE.BoxGeometry(bladeLen + 0.08, 0.12, 0.14), bladeSteelMat);
  cuttingEdge.position.set(0, 0.06, 0.18);
  bladeScaleGroup.add(cuttingEdge);

  // Upper rubber snow deflector flap with hazard stripes
  const topFlap = new THREE.Mesh(new THREE.BoxGeometry(bladeLen + 0.04, 0.18, 0.08), hazardMat);
  topFlap.position.set(0, 0.94, 0.02);
  topFlap.rotation.x = 0.25;
  bladeScaleGroup.add(topFlap);

  // Wing marker flags
  [-bladeLen / 2 - 0.04, bladeLen / 2 + 0.04].forEach((wx) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6), alloyMat);
    pole.position.set(wx, 1.18, 0.05);
    bladeScaleGroup.add(pole);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), cabPaintMat);
    tip.position.set(wx, 1.54, 0.05);
    bladeScaleGroup.add(tip);
  });

  // Back snow-clearing salt ring shimmer helper (invisible geometry replaced by particles)

  const applyUpgrades = (upgrades: UpgradeLevels, paint: PaintKey) => {
    const paintDef = PAINT_DEFS.find((p) => p.key === paint) ?? PAINT_DEFS[0];
    cabPaintMat.color.set(paintDef.hex);
    accentMat.color.set(paintDef.accentHex);

    // Visually scale blade width!
    const widthScale = 1.0 + (upgrades.bladeWidth - 1) * 0.19;
    bladeScaleGroup.scale.set(widthScale, 1 + (upgrades.bladeWidth - 1) * 0.04, 1);

    // Salt spreader appears in bed once unlocked
    spreaderGroup.visible = upgrades.saltSpreader > 0;

    // Snow chains appear on tires at level 2+
    chainsRingMeshes.forEach((c) => {
      c.visible = upgrades.driftChains >= 2;
    });

    // Twin chrome exhaust stacks appear at Engine Lv 2+ or Nitro Lv 2+
    exhaustStacks.visible = upgrades.engine >= 2 || upgrades.nitroTank >= 2;

    // Roof floodlight bar appears at Engine Lv 3+ or Coin Bonus Lv 2+
    roofFloodBar.visible = upgrades.coinBonus >= 2 || upgrades.engine >= 3;
  };

  return {
    root,
    bodyGroup,
    cabPaintMat,
    accentMat,
    bladePivot,
    bladeScaleGroup,
    frontWheelL,
    frontWheelR,
    wheelMeshes,
    beaconGroup,
    beaconLight,
    headlightGlows,
    tailLightMat,
    spreaderGroup,
    exhaustStacks,
    roofFloodBar,
    chainsRingMeshes,
    applyUpgrades,
  };
}

/**
 * Cozy Alpine Chalet / Bakery / Lodge (8-12 distinct parts)
 */
export function buildChalet(
  tex: ProceduralTextures,
  opts: {
    w: number;
    d: number;
    h: number;
    wallColor: number;
    roofColor: number;
    hasAwning?: boolean;
    awningColor?: number;
    hasClock?: boolean;
    hasBay?: boolean;
  },
): BuildingRefs {
  const group = new THREE.Group();
  const windowMats: THREE.MeshStandardMaterial[] = [];

  addContactShadow(group, tex.contactShadow, opts.w + 2.4, opts.d + 2.4, 0.42);

  // 1) Stone foundation plinth
  const stoneMat = new THREE.MeshStandardMaterial({
    map: tex.stoneBase,
    roughness: 0.9,
    metalness: 0.05,
  });
  const baseH = 0.72;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(opts.w + 0.25, baseH, opts.d + 0.25), stoneMat);
  plinth.position.y = baseH / 2;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2) Main plaster/timber walls
  const wallMat = new THREE.MeshStandardMaterial({
    color: opts.wallColor,
    roughness: 0.88,
    metalness: 0.02,
  });
  const walls = new THREE.Mesh(new THREE.BoxGeometry(opts.w, opts.h, opts.d), wallMat);
  walls.position.y = baseH + opts.h / 2;
  walls.castShadow = true;
  walls.receiveShadow = true;
  group.add(walls);

  // 3) Dark alpine timber corner framing beams
  const beamMat = new THREE.MeshStandardMaterial({
    map: tex.timberWall,
    color: 0x61412b,
    roughness: 0.85,
    metalness: 0.04,
  });
  const beamGeo = new THREE.BoxGeometry(0.28, opts.h + 0.05, 0.28);
  [-1, 1].forEach((sx) => {
    [-1, 1].forEach((sz) => {
      const b = new THREE.Mesh(beamGeo, beamMat);
      b.position.set(sx * (opts.w / 2 - 0.04), baseH + opts.h / 2, sz * (opts.d / 2 - 0.04));
      group.add(b);
    });
  });

  // 4) Steep gabled roof + thick puffy snow cap
  const roofH = opts.hasClock ? opts.h * 0.65 : Math.min(opts.w, opts.d) * 0.56 + 0.8;
  const overhang = 0.65;
  const rShape = new THREE.Shape();
  rShape.moveTo(-(opts.w / 2 + overhang), 0);
  rShape.lineTo(0, roofH);
  rShape.lineTo(opts.w / 2 + overhang, 0);
  rShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(rShape, {
    depth: opts.d + overhang * 2,
    bevelEnabled: false,
  });
  roofGeo.translate(0, 0, -(opts.d / 2 + overhang));
  const roofMat = new THREE.MeshStandardMaterial({
    map: tex.shingleRoof,
    color: opts.roofColor,
    roughness: 0.85,
    metalness: 0.05,
  });
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = baseH + opts.h - 0.08;
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // Thick sunlit snow cap blanket atop the gable
  const snowMat = new THREE.MeshStandardMaterial({
    map: tex.snowSparkle,
    color: 0xf4f8ff,
    roughness: 0.94,
    metalness: 0.02,
  });
  const capShape = new THREE.Shape();
  capShape.moveTo(-(opts.w / 2 + overhang + 0.08), -0.05);
  capShape.lineTo(0, roofH + 0.24);
  capShape.lineTo(opts.w / 2 + overhang + 0.08, -0.05);
  capShape.lineTo(opts.w / 2 + overhang - 0.3, -0.22);
  capShape.lineTo(0, roofH - 0.25);
  capShape.lineTo(-(opts.w / 2 + overhang - 0.3), -0.22);
  capShape.closePath();

  const capGeo = new THREE.ExtrudeGeometry(capShape, {
    depth: opts.d + overhang * 2 + 0.14,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  capGeo.translate(0, 0, -(opts.d / 2 + overhang + 0.07));
  const snowCap = new THREE.Mesh(capGeo, snowMat);
  snowCap.position.y = baseH + opts.h + 0.1;
  snowCap.castShadow = true;
  snowCap.receiveShadow = true;
  group.add(snowCap);

  // 5) Stone chimney + snow rim
  const chimX = opts.w * 0.28;
  const chimZ = -opts.d * 0.22;
  const chimH = roofH * 0.8 + 1.1;
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.95, chimH, 0.95), stoneMat);
  chimney.position.set(chimX, baseH + opts.h + chimH * 0.35, chimZ);
  chimney.castShadow = true;
  group.add(chimney);
  const chimLip = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.22, 1.16), snowMat);
  chimLip.position.set(chimX, baseH + opts.h + chimH * 0.85, chimZ);
  group.add(chimLip);
  const chimneyTop = new THREE.Vector3(chimX, baseH + opts.h + chimH * 0.98, chimZ);

  // 6) Warm glowing windows on front/back/sides
  const makeWindow = (x: number, y: number, z: number, ry: number, w = 1.05, h = 1.15) => {
    const winGroup = new THREE.Group();
    winGroup.position.set(x, y, z);
    winGroup.rotation.y = ry;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, h + 0.2, 0.14), beamMat);
    winGroup.add(frame);
    const paneMat = new THREE.MeshStandardMaterial({
      color: 0xffd78a,
      emissive: 0xffae3d,
      emissiveIntensity: 1.5,
      roughness: 0.18,
    });
    windowMats.push(paneMat);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), paneMat);
    winGroup.add(pane);
    // Cross mullion bars
    const mV = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 0.19), beamMat);
    const mH = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.19), beamMat);
    winGroup.add(mV, mH);
    // Snow sill
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.16, 0.28), snowMat);
    sill.position.set(0, -h / 2 - 0.08, 0.08);
    winGroup.add(sill);
    group.add(winGroup);
  };

  if (opts.hasBay) {
    // Cozy glowing garage bay opening on +Z side
    const bayMat = new THREE.MeshStandardMaterial({
      color: 0xffe2a3,
      emissive: 0xffaa38,
      emissiveIntensity: 1.4,
      roughness: 0.4,
    });
    windowMats.push(bayMat);
    const bay = new THREE.Mesh(new THREE.BoxGeometry(opts.w * 0.56, opts.h * 0.72, 0.2), bayMat);
    bay.position.set(0, baseH + opts.h * 0.36, opts.d / 2 + 0.02);
    group.add(bay);
    // Bay wooden arch header
    const header = new THREE.Mesh(new THREE.BoxGeometry(opts.w * 0.64, 0.35, 0.42), beamMat);
    header.position.set(0, baseH + opts.h * 0.74, opts.d / 2 + 0.1);
    group.add(header);
  } else {
    // Front door
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.0, 0.18), beamMat);
    door.position.set(0, baseH + 1.0, opts.d / 2 + 0.04);
    group.add(door);

    if (opts.w >= 5.5) {
      makeWindow(-opts.w * 0.3, baseH + opts.h * 0.48, opts.d / 2 + 0.04, 0);
      makeWindow(opts.w * 0.3, baseH + opts.h * 0.48, opts.d / 2 + 0.04, 0);
    }
    makeWindow(-opts.w * 0.26, baseH + opts.h * 0.52, -opts.d / 2 - 0.04, Math.PI);
    makeWindow(opts.w * 0.26, baseH + opts.h * 0.52, -opts.d / 2 - 0.04, Math.PI);
    makeWindow(opts.w / 2 + 0.04, baseH + opts.h * 0.52, 0, Math.PI / 2);
    makeWindow(-opts.w / 2 - 0.04, baseH + opts.h * 0.52, 0, -Math.PI / 2);
  }

  // Optional striped bakery awning
  if (opts.hasAwning) {
    const awningMat = new THREE.MeshStandardMaterial({
      color: opts.awningColor ?? 0xcf3a36,
      roughness: 0.75,
    });
    const awning = new THREE.Mesh(new THREE.BoxGeometry(opts.w * 0.85, 0.18, 1.35), awningMat);
    awning.position.set(0, baseH + 2.45, opts.d / 2 + 0.58);
    awning.rotation.x = 0.36;
    awning.castShadow = true;
    group.add(awning);
  }

  // Optional Town Hall Clock faces!
  if (opts.hasClock) {
    const faceMat = new THREE.MeshStandardMaterial({
      map: tex.clockFace,
      emissive: 0xffe0a6,
      emissiveIntensity: 0.55,
      emissiveMap: tex.clockFace,
      roughness: 0.35,
    });
    windowMats.push(faceMat);
    const faceGeo = new THREE.CylinderGeometry(1.12, 1.12, 0.14, 24);
    const f1 = new THREE.Mesh(faceGeo, faceMat);
    f1.rotation.x = Math.PI / 2;
    f1.position.set(0, baseH + opts.h * 0.84, opts.d / 2 + 0.08);
    const f2 = f1.clone();
    f2.position.z = -(opts.d / 2 + 0.08);
    const f3 = new THREE.Mesh(faceGeo, faceMat);
    f3.rotation.z = Math.PI / 2;
    f3.position.set(opts.w / 2 + 0.08, baseH + opts.h * 0.84, 0);
    const f4 = f3.clone();
    f4.position.x = -(opts.w / 2 + 0.08);
    group.add(f1, f2, f3, f4);
  }

  return { group, windowMats, chimneyTop };
}

/**
 * Interactive bumpable Snowman (3 stacked snowballs, carrot nose, scarf, top hat!)
 */
export function buildSnowman(tex: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, tex.contactShadow, 1.8, 1.8, 0.42);

  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.9, metalness: 0.02 });
  const coalMat = new THREE.MeshStandardMaterial({ color: 0x1d2026, roughness: 0.7 });
  const carrotMat = new THREE.MeshStandardMaterial({ color: 0xf07126, roughness: 0.65 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xcf3232, roughness: 0.85 });

  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 12), snowMat);
  b1.position.y = 0.52;
  b1.castShadow = true;
  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 12), snowMat);
  b2.position.y = 1.24;
  b2.castShadow = true;
  const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), snowMat);
  b3.position.y = 1.84;
  b3.castShadow = true;
  g.add(b1, b2, b3);

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.085, 8, 14), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.56;
  g.add(scarf);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.34, 8), carrotMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.84, 0.38);
  g.add(nose);

  [-0.1, 0.1].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), coalMat);
    eye.position.set(ex, 1.94, 0.27);
    g.add(eye);
  });

  // Top hat
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 12), coalMat);
  brim.position.y = 2.1;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.36, 12), coalMat);
  top.position.y = 2.28;
  g.add(brim, top);

  return g;
}

/**
 * Cast-iron warm village street lamp
 */
export function buildLampPost(tex: ProceduralTextures): {
  group: THREE.Group;
  bulbMat: THREE.MeshStandardMaterial;
  halo: THREE.Mesh;
} {
  const group = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x26303d, roughness: 0.5, metalness: 0.65 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.5, 8), ironMat);
  base.position.y = 0.25;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 3.8, 8), ironMat);
  pole.position.y = 2.2;
  pole.castShadow = true;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.28, 8), ironMat);
  cap.position.y = 4.46;
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c4,
    emissive: 0xffb347,
    emissiveIntensity: 2.0,
    roughness: 0.15,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 10), bulbMat);
  bulb.position.y = 4.18;

  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 3.2),
    new THREE.MeshBasicMaterial({
      map: tex.softGlow,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  halo.position.y = 4.18;

  group.add(base, pole, bulb, cap, halo);
  return { group, bulbMat, halo };
}

/**
 * Glowing golden collectible star-token hovering over tricky drift corners
 */
export function buildGoldenPickup(tex: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xffd24c,
    emissive: 0xffa812,
    emissiveIntensity: 0.75,
    roughness: 0.18,
    metalness: 0.85,
  });
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), goldMat);
  gem.position.y = 1.25;
  gem.scale.set(1, 1.25, 1);
  gem.castShadow = true;
  g.add(gem);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.06, 8, 24), goldMat);
  ring.position.y = 1.25;
  g.add(ring);

  const groundHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 2.4),
    new THREE.MeshBasicMaterial({
      map: tex.softGlow,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  groundHalo.rotation.x = -Math.PI / 2;
  groundHalo.position.y = 0.08;
  g.add(groundHalo);
  return g;
}
