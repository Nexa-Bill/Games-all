import * as THREE from 'three';

export interface ProceduralTextures {
  roadAlbedo: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  snowSparkle: THREE.CanvasTexture;
  snowBump: THREE.CanvasTexture;
  timberWall: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  shingleRoof: THREE.CanvasTexture;
  stoneBase: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  softGlow: THREE.CanvasTexture;
  snowflake: THREE.CanvasTexture;
  clockFace: THREE.CanvasTexture;
  iceSurface: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextures {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const all: THREE.Texture[] = [];

  // 1) Crisp alpine cobblestone / dark slate asphalt road
  const [roadCanvas, rCtx] = makeCanvas(256, 256);
  rCtx.fillStyle = '#3c434f';
  rCtx.fillRect(0, 0, 256, 256);
  const rows = 16;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 8;
    const colW = 256 / cols;
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const shade = 56 + ((r * 31 + c * 17) & 15) - 7;
      const blueTint = 10 + ((r + c) % 3) * 2;
      rCtx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + blueTint})`;
      rCtx.fillRect(c * colW + offset + 1, r * rowH + 1, colW - 2, rowH - 2);
    }
  }
  // Subtle salt-dust speckles
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const a = 0.04 + Math.random() * 0.08;
    rCtx.fillStyle = `rgba(215, 228, 245, ${a})`;
    rCtx.fillRect(x, y, 2, 2);
  }
  const roadAlbedo = configureTex(roadCanvas, true, maxAniso, 12, 12);
  all.push(roadAlbedo);

  const [roadBumpC, rbCtx] = makeCanvas(256, 256);
  rbCtx.fillStyle = '#505050';
  rbCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < rows; r++) {
    const cols = 8;
    const colW = 256 / cols;
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const v = 175 + Math.floor(Math.random() * 45);
      rbCtx.fillStyle = `rgb(${v},${v},${v})`;
      rbCtx.fillRect(c * colW + offset + 2, r * rowH + 2, colW - 4, rowH - 4);
    }
  }
  const roadBump = configureTex(roadBumpC, false, maxAniso, 12, 12);
  all.push(roadBump);

  // 2) Crisp sparkling snow surface
  const [snowC, sCtx] = makeCanvas(256, 256);
  sCtx.fillStyle = '#edf4fc';
  sCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 120; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const rad = 10 + Math.random() * 26;
    const g = sCtx.createRadialGradient(x, y, 1, x, y, rad);
    if (Math.random() > 0.4) {
      g.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    } else {
      g.addColorStop(0, 'rgba(182, 206, 232, 0.22)');
      g.addColorStop(1, 'rgba(182, 206, 232, 0)');
    }
    sCtx.fillStyle = g;
    sCtx.beginPath();
    sCtx.arc(x, y, rad, 0, Math.PI * 2);
    sCtx.fill();
  }
  // tiny sunlit crystal glints
  for (let i = 0; i < 240; i++) {
    sCtx.fillStyle = 'rgba(255,255,255,0.92)';
    sCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const snowSparkle = configureTex(snowC, true, maxAniso, 10, 10);
  all.push(snowSparkle);

  const [snowBC, sbCtx] = makeCanvas(256, 256);
  sbCtx.fillStyle = '#808080';
  sbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const rad = 6 + Math.random() * 22;
    const g = sbCtx.createRadialGradient(x, y, 0, x, y, rad);
    const val = Math.random() > 0.5 ? 215 : 95;
    g.addColorStop(0, `rgba(${val},${val},${val},0.45)`);
    g.addColorStop(1, 'rgba(128,128,128,0)');
    sbCtx.fillStyle = g;
    sbCtx.beginPath();
    sbCtx.arc(x, y, rad, 0, Math.PI * 2);
    sbCtx.fill();
  }
  const snowBump = configureTex(snowBC, false, maxAniso, 8, 8);
  all.push(snowBump);

  // 3) Warm alpine timber wall
  const [woodC, wCtx] = makeCanvas(128, 128);
  wCtx.fillStyle = '#a06a41';
  wCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    const d = (y * 7) % 18;
    wCtx.fillStyle = `rgb(${150 + d}, ${98 + d * 0.7}, ${60 + d * 0.4})`;
    wCtx.fillRect(0, y, 128, 14);
    wCtx.fillStyle = 'rgba(55, 32, 16, 0.45)';
    wCtx.fillRect(0, y + 14, 128, 2);
  }
  const timberWall = configureTex(woodC, true, maxAniso, 2, 2);
  all.push(timberWall);

  // 4) Snow plow hazard stripe
  const [hazC, hCtx] = makeCanvas(128, 64);
  hCtx.fillStyle = '#f2b824';
  hCtx.fillRect(0, 0, 128, 64);
  hCtx.fillStyle = '#20242c';
  for (let x = -64; x < 192; x += 32) {
    hCtx.beginPath();
    hCtx.moveTo(x, 0);
    hCtx.lineTo(x + 16, 0);
    hCtx.lineTo(x - 16, 64);
    hCtx.lineTo(x - 32, 64);
    hCtx.closePath();
    hCtx.fill();
  }
  const hazardStripe = configureTex(hazC, true, maxAniso, 1, 1);
  all.push(hazardStripe);

  // 5) Chalet roof shingles
  const [shinC, shCtx] = makeCanvas(128, 128);
  shCtx.fillStyle = '#5c4b47';
  shCtx.fillRect(0, 0, 128, 128);
  for (let r = 0; r < 8; r++) {
    const off = r % 2 === 0 ? 0 : 12;
    for (let c = -1; c < 6; c++) {
      const lum = (r * 13 + c * 9) % 14;
      shCtx.fillStyle = `rgb(${84 + lum}, ${66 + lum}, ${62 + lum})`;
      shCtx.fillRect(c * 24 + off + 1, r * 16 + 1, 22, 14);
    }
  }
  const shingleRoof = configureTex(shinC, true, maxAniso, 2, 2);
  all.push(shingleRoof);

  // 6) Stone foundation
  const [stC, stCtx] = makeCanvas(128, 128);
  stCtx.fillStyle = '#737982';
  stCtx.fillRect(0, 0, 128, 128);
  for (let r = 0; r < 6; r++) {
    const off = r % 2 === 0 ? 0 : 16;
    for (let c = -1; c < 5; c++) {
      const l = 104 + ((r * 19 + c * 23) % 34);
      stCtx.fillStyle = `rgb(${l}, ${l + 2}, ${l + 6})`;
      stCtx.fillRect(c * 32 + off + 2, r * 22 + 2, 28, 18);
    }
  }
  const stoneBase = configureTex(stC, true, maxAniso, 2, 1);
  all.push(stoneBase);

  // 7) Soft radial contact shadow
  const [csC, csCtx] = makeCanvas(128, 128);
  const csg = csCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  csg.addColorStop(0, 'rgba(18, 28, 48, 0.56)');
  csg.addColorStop(0.55, 'rgba(18, 28, 48, 0.25)');
  csg.addColorStop(1, 'rgba(18, 28, 48, 0)');
  csCtx.fillStyle = csg;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csC);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  all.push(contactShadow);

  // 8) Soft amber glow halo
  const [glC, glCtx] = makeCanvas(64, 64);
  const gg = glCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  gg.addColorStop(0, 'rgba(255, 224, 150, 0.95)');
  gg.addColorStop(0.4, 'rgba(255, 180, 75, 0.35)');
  gg.addColorStop(1, 'rgba(255, 160, 60, 0)');
  glCtx.fillStyle = gg;
  glCtx.fillRect(0, 0, 64, 64);
  const softGlow = new THREE.CanvasTexture(glC);
  softGlow.colorSpace = THREE.SRGBColorSpace;
  all.push(softGlow);

  // 9) Fluffy snowflake sprite
  const [sfC, sfCtx] = makeCanvas(32, 32);
  const sfg = sfCtx.createRadialGradient(16, 16, 1, 16, 16, 15);
  sfg.addColorStop(0, 'rgba(255, 255, 255, 1)');
  sfg.addColorStop(0.45, 'rgba(235, 245, 255, 0.85)');
  sfg.addColorStop(1, 'rgba(220, 238, 255, 0)');
  sfCtx.fillStyle = sfg;
  sfCtx.fillRect(0, 0, 32, 32);
  const snowflake = new THREE.CanvasTexture(sfC);
  snowflake.colorSpace = THREE.SRGBColorSpace;
  all.push(snowflake);

  // 10) Town Clock face
  const [clC, clCtx] = makeCanvas(128, 128);
  clCtx.fillStyle = '#fff9ec';
  clCtx.beginPath();
  clCtx.arc(64, 64, 60, 0, Math.PI * 2);
  clCtx.fill();
  clCtx.strokeStyle = '#3d2c24';
  clCtx.lineWidth = 6;
  clCtx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    clCtx.strokeStyle = '#2c221d';
    clCtx.lineWidth = i % 3 === 0 ? 4 : 2;
    clCtx.beginPath();
    clCtx.moveTo(64 + Math.cos(a) * 42, 64 + Math.sin(a) * 42);
    clCtx.lineTo(64 + Math.cos(a) * 51, 64 + Math.sin(a) * 51);
    clCtx.stroke();
  }
  clCtx.lineCap = 'round';
  clCtx.strokeStyle = '#1f1814';
  clCtx.lineWidth = 5;
  clCtx.beginPath();
  clCtx.moveTo(64, 64);
  clCtx.lineTo(64 + 18, 64 - 16);
  clCtx.stroke();
  clCtx.lineWidth = 3.5;
  clCtx.beginPath();
  clCtx.moveTo(64, 64);
  clCtx.lineTo(64, 64 - 36);
  clCtx.stroke();
  const clockFace = new THREE.CanvasTexture(clC);
  clockFace.colorSpace = THREE.SRGBColorSpace;
  clockFace.anisotropy = maxAniso;
  all.push(clockFace);

  // 11) Frozen alpine creek ice
  const [iceC, iCtx] = makeCanvas(256, 256);
  iCtx.fillStyle = '#8ac4e2';
  iCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 18; i++) {
    iCtx.strokeStyle = 'rgba(235, 248, 255, 0.35)';
    iCtx.lineWidth = 2 + Math.random() * 4;
    iCtx.beginPath();
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    iCtx.moveTo(x, y);
    iCtx.lineTo(x + (Math.random() - 0.5) * 90, y + (Math.random() - 0.5) * 40);
    iCtx.stroke();
  }
  const iceSurface = configureTex(iceC, true, maxAniso, 3, 2);
  all.push(iceSurface);

  return {
    roadAlbedo,
    roadBump,
    snowSparkle,
    snowBump,
    timberWall,
    hazardStripe,
    shingleRoof,
    stoneBase,
    contactShadow,
    softGlow,
    snowflake,
    clockFace,
    iceSurface,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
