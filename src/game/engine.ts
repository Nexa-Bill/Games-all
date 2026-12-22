import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import { buildPlowTruck, TruckVisualRefs } from './models';
import { createProceduralTextures, ProceduralTextures } from './textures';
import {
  FloatingPopup,
  GameMode,
  HudSnapshot,
  PaintKey,
  PlayerSaveData,
  UpgradeKey,
} from './types';
import {
  getUpgradeCost,
  loadSaveData,
  PAINT_DEFS,
  persistSaveData,
  SHIFT_CONFIGS,
  UPGRADE_DEFS,
} from './upgrades';
import {
  buildVillageWorld,
  GARAGE_POS,
  GARAGE_TRIGGER_RADIUS,
  VillageWorld,
} from './world';

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  size: number;
  kind: 'snow' | 'gold' | 'smoke' | 'salt' | 'ember';
  color: THREE.Color;
}

const MAX_PARTICLES = 280;
const SNOWFLAKE_COUNT = 340;
const ISO_OFFSET_DIR = new THREE.Vector3(1, 0.92, 1).normalize();

// Scratch objects outside animation loop (zero per-frame GC!)
const _v3a = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _color = new THREE.Color();

export class SnowPlowEngine {
  private container: HTMLElement;
  private radarCanvasRef: HTMLCanvasElement | null = null;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;
  private textures: ProceduralTextures;
  private world: VillageWorld;
  private truck: TruckVisualRefs;
  private sound: SoundEngine;

  // Lights
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;

  // Particles
  private particleMesh: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private particleCursor = 0;

  // Falling snowflakes
  private snowPoints: THREE.Points;
  private snowPosAttr: THREE.BufferAttribute;
  private snowVelArr: Float32Array;

  // Loop state
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private hudTimer = 0;
  private smokeTimer = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;

  // Game & save state
  private mode: GameMode = 'title';
  private shiftIndex = 0;
  private save: PlayerSaveData;
  private shiftCoinsEarned = 0;
  private elapsedSeconds = 0;
  private targetReached = false;
  private freePlow = false;
  private starsEarned = 0;
  private snowmenBonked = 0;
  private pickupsCollected = 0;

  // Truck physics (isometric driving + drift model)
  private truckPos = new THREE.Vector3(0, 0, 20);
  private truckVel = new THREE.Vector3(0, 0, 0);
  private truckHeading = Math.PI; // facing North (-Z) from South avenue initially
  private steerVisual = 0;
  private wheelSpin = 0;
  private squashAmt = 0; // positive = squash wider, negative = stretch

  // Drift & combo system
  private isDrifting = false;
  private driftMultiplier = 1;
  private driftCharge = 0;
  private driftPendingCoins = 0;
  private driftGraceTimer = 0;
  private driftTimeTotal = 0;
  private bestCombo = 1;

  // Nitro boost
  private nitro = 1;
  private isBoosting = false;

  // Floating popups
  private popups: Array<FloatingPopup & { worldPos: THREE.Vector3; age: number }> = [];
  private nextPopupId = 1;

  // Camera damping
  private camFocus = new THREE.Vector3(0, 0, 14);
  private camZoomSize = 20.5;
  private targetZoomOffset = 0;

  // Input state
  private keys = new Set<string>();
  private touchDrive = { up: false, down: false, left: false, right: false, drift: false, boost: false };
  private garageCooldown = 0;

  // Stored listener references
  private resizeObserver: ResizeObserver;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;
  private boundWheel: (e: WheelEvent) => void;
  private boundContextLost: (e: Event) => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.save = loadSaveData();
    this.sound = new SoundEngine();

    // Mandatory software-WebGL detection from GPU renderer string
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.boundContextLost = (e: Event) => {
      e.preventDefault();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost, false);

    // Scene & Studio Environment reflections (on every device)
    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xdfeaf5, 0.0082);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0xdfeaf5);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.pmrem.dispose();

    // Isometric OrthographicCamera
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const aspect = width / height;
    const f = this.camZoomSize;
    this.camera = new THREE.OrthographicCamera(
      -f * aspect,
      f * aspect,
      f,
      -f,
      1,
      260,
    );
    this.renderer.setSize(width, height, false);

    // Balanced warm/cool lighting rig (1 shadow caster!)
    this.hemiLight = new THREE.HemisphereLight(0xaad4ff, 0x6e85a3, 1.15);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0d4, 2.35);
    this.sunLight.position.set(38, 46, 30);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const d = 44;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 140;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Procedural textures & village world
    this.textures = createProceduralTextures(this.renderer);
    this.world = buildVillageWorld(this.textures, this.renderer);
    this.scene.add(this.world.group);

    // Hero Snow-Plow Truck
    this.truck = buildPlowTruck(this.textures, this.isSoftwareGl);
    this.truck.applyUpgrades(this.save.upgrades, this.save.paint);
    this.scene.add(this.truck.root);
    this.truck.root.position.copy(this.truckPos);
    this.truck.root.rotation.y = this.truckHeading;

    // Pooled InstancedMesh particle system (snow spray, gold bursts, smoke, salt)
    const partGeo = new THREE.DodecahedronGeometry(0.28, 0);
    const partMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.06,
    });
    this.particleMesh = new THREE.InstancedMesh(partGeo, partMat, MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        life: 1,
        size: 1,
        kind: 'snow',
        color: new THREE.Color(0xffffff),
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.set(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Falling atmospheric snowflakes
    const sfGeo = new THREE.BufferGeometry();
    const sfArr = new Float32Array(SNOWFLAKE_COUNT * 3);
    this.snowVelArr = new Float32Array(SNOWFLAKE_COUNT);
    for (let i = 0; i < SNOWFLAKE_COUNT; i++) {
      sfArr[i * 3] = (Math.random() - 0.5) * 90;
      sfArr[i * 3 + 1] = Math.random() * 28;
      sfArr[i * 3 + 2] = (Math.random() - 0.5) * 90;
      this.snowVelArr[i] = 1.9 + Math.random() * 2.1;
    }
    this.snowPosAttr = new THREE.BufferAttribute(sfArr, 3);
    sfGeo.setAttribute('position', this.snowPosAttr);
    const sfMat = new THREE.PointsMaterial({
      size: 5.5,
      map: this.textures.snowflake,
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      sizeAttenuation: false,
    });
    this.snowPoints = new THREE.Points(sfGeo, sfMat);
    this.snowPoints.frustumCulled = false;
    this.scene.add(this.snowPoints);

    // Apply initial shift mood
    this.applyShift(this.shiftIndex, false);

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Event bindings
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.boundKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);
    this.boundKeyUp = (e: KeyboardEvent) => this.handleKeyUp(e);
    this.boundBlur = () => {
      this.keys.clear();
      this.sound.updateContinuous(false, 0, 0, 0, false);
    };
    this.boundWheel = (e: WheelEvent) => {
      if (this.mode !== 'playing') return;
      this.targetZoomOffset = THREE.MathUtils.clamp(this.targetZoomOffset + e.deltaY * 0.008, -5.5, 9.0);
    };

    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
    this.renderer.domElement.addEventListener('wheel', this.boundWheel, { passive: true });

    // Start loop
    this.lastTime = performance.now();
    this.emitHud();
    this.tick();
  }

  public setRadarCanvas(canvas: HTMLCanvasElement | null): void {
    this.radarCanvasRef = canvas;
  }

  public setTouchInput(partial: Partial<typeof this.touchDrive>): void {
    Object.assign(this.touchDrive, partial);
  }

  public startGame(): void {
    this.sound.unlock();
    this.sound.playHorn();
    if (this.mode === 'title') {
      this.mode = 'playing';
      this.applyShift(this.shiftIndex, true);
      this.emitHud();
    } else if (this.mode === 'paused' || this.mode === 'shop') {
      this.mode = 'playing';
      this.emitHud();
    }
  }

  public togglePause(): void {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.keys.clear();
      this.sound.updateContinuous(false, 0, 0, 0, false);
      this.emitHud();
    } else if (this.mode === 'paused') {
      this.mode = 'playing';
      this.emitHud();
    }
  }

  public openShop(): void {
    if (this.mode === 'playing' || this.mode === 'paused' || this.mode === 'victory') {
      this.sound.unlock();
      this.mode = 'shop';
      this.keys.clear();
      this.sound.updateContinuous(false, 0, 0, 0, false);
      this.emitHud();
    }
  }

  public closeShop(): void {
    if (this.mode === 'shop') {
      this.mode = 'playing';
      this.garageCooldown = 2.6;
      this.emitHud();
    }
  }

  public continueFreePlow(): void {
    this.freePlow = true;
    this.mode = 'playing';
    this.emitHud();
  }

  public nextShift(): void {
    this.shiftIndex = (this.shiftIndex + 1) % SHIFT_CONFIGS.length;
    if (this.shiftIndex > this.save.bestShift) {
      this.save.bestShift = this.shiftIndex;
      persistSaveData(this.save);
    }
    this.applyShift(this.shiftIndex, true);
    this.mode = 'playing';
    this.sound.playHorn();
    this.emitHud();
  }

  public restartShift(): void {
    this.applyShift(this.shiftIndex, true);
    this.mode = 'playing';
    this.emitHud();
  }

  public selectShift(index: number): void {
    this.shiftIndex = Math.max(0, Math.min(SHIFT_CONFIGS.length - 1, index));
    this.applyShift(this.shiftIndex, true);
    this.mode = 'playing';
    this.emitHud();
  }

  public honkHorn(): void {
    this.sound.playHorn();
    this.squashAmt = 0.14;
    this.spawnPopup('HONK!', undefined, this.truckPos, '#ffd24c');
  }

  public toggleMute(): void {
    this.sound.unlock();
    this.sound.setMuted(!this.sound.isMuted());
    this.emitHud();
  }

  public buyUpgrade(key: UpgradeKey): boolean {
    const def = UPGRADE_DEFS.find((d) => d.key === key);
    if (!def) return false;
    const current = this.save.upgrades[key];
    if (current >= def.maxLevel) return false;
    const cost = getUpgradeCost(def, current);
    if (this.save.coins < cost) return false;

    this.save.coins -= cost;
    this.save.upgrades[key] = current + 1;
    persistSaveData(this.save);
    this.truck.applyUpgrades(this.save.upgrades, this.save.paint);
    this.sound.playUpgrade();
    this.squashAmt = 0.2;
    this.emitBurst(this.truckPos.x, 1.4, this.truckPos.z, 16, 'gold');
    this.emitHud();
    return true;
  }

  public selectOrBuyPaint(key: PaintKey): boolean {
    const def = PAINT_DEFS.find((p) => p.key === key);
    if (!def) return false;
    if (!this.save.unlockedPaints.includes(key)) {
      if (this.save.coins < def.cost) return false;
      this.save.coins -= def.cost;
      this.save.unlockedPaints.push(key);
    }
    this.save.paint = key;
    persistSaveData(this.save);
    this.truck.applyUpgrades(this.save.upgrades, this.save.paint);
    this.sound.playUpgrade();
    this.emitBurst(this.truckPos.x, 1.6, this.truckPos.z, 12, 'gold');
    this.emitHud();
    return true;
  }

  private applyShift(index: number, resetRun: boolean): void {
    const cfg = SHIFT_CONFIGS[index];
    this.scene.background = new THREE.Color(cfg.skyHorizon);
    this.fog.color.setHex(cfg.skyHorizon);
    this.fog.density = cfg.fogDensity;

    this.sunLight.color.setHex(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity;
    this.sunLight.position.set(cfg.sunPos[0], cfg.sunPos[1], cfg.sunPos[2]);

    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;

    this.world.applyShiftMood(cfg);

    if (resetRun) {
      this.world.resetSnow(cfg.snowDepth);
      this.world.snowmen.forEach((s) => {
        s.bonked = false;
        s.respawnAnim = 0.05;
        s.group.visible = true;
      });
      this.world.pickups.forEach((p) => {
        p.collected = false;
        p.group.visible = true;
      });
      this.truckPos.set(0, 0, 20);
      this.truckVel.set(0, 0, 0);
      this.truckHeading = Math.PI * 0.5; // Ready to drift East down South Avenue!
      this.shiftCoinsEarned = 0;
      this.elapsedSeconds = 0;
      this.targetReached = false;
      this.freePlow = false;
      this.starsEarned = 0;
      this.snowmenBonked = 0;
      this.pickupsCollected = 0;
      this.isDrifting = false;
      this.driftMultiplier = 1;
      this.driftCharge = 0;
      this.driftPendingCoins = 0;
      this.driftGraceTimer = 0;
      this.driftTimeTotal = 0;
      this.bestCombo = 1;
      this.nitro = 1;
      this.popups = [];
      this.garageCooldown = 1.5;
    }
  }

  private handleResize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;
    const f = this.camZoomSize;
    this.camera.left = -f * aspect;
    this.camera.right = f * aspect;
    this.camera.top = f;
    this.camera.bottom = -f;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }

    if (this.mode === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startGame();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.mode === 'shop') this.closeShop();
      else if (this.mode === 'playing' || this.mode === 'paused') this.togglePause();
      return;
    }

    if (code === 'KeyB' || code === 'Tab') {
      e.preventDefault();
      if (this.mode === 'shop') this.closeShop();
      else if (this.mode === 'playing') this.openShop();
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (code === 'KeyH' && this.mode === 'playing') {
      this.honkHorn();
      return;
    }

    if (code === 'KeyR' && this.mode === 'playing') {
      this.restartShift();
      return;
    }

    this.keys.add(code);
    this.sound.unlock();
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private spawnPopup(
    text: string,
    subtext: string | undefined,
    worldPos: THREE.Vector3,
    color: string,
    scale = 1,
  ): void {
    if (this.popups.length > 8) this.popups.shift();
    this.popups.push({
      id: this.nextPopupId++,
      text,
      subtext,
      worldPos: worldPos.clone().add(new THREE.Vector3(0, 2.8, 0)),
      age: 0,
      x: 50,
      y: 50,
      color,
      scale,
    });
  }

  private emitParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number,
    kind: Particle['kind'],
    hexColor: number,
  ): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.pos.set(x, y, z);
    p.vel.set(vx, vy, vz);
    p.age = 0;
    p.life = life;
    p.size = size;
    p.kind = kind;
    p.color.setHex(hexColor);
  }

  private emitBurst(x: number, y: number, z: number, count: number, kind: Particle['kind']): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 2.5 + Math.random() * 5.8;
      const vy = 3.2 + Math.random() * 5.5;
      const col = kind === 'gold' ? (Math.random() > 0.3 ? 0xffd24c : 0xfff3c4) : 0xf2f7ff;
      this.emitParticle(
        x + (Math.random() - 0.5) * 0.6,
        y + Math.random() * 0.4,
        z + (Math.random() - 0.5) * 0.6,
        Math.cos(a) * sp,
        vy,
        Math.sin(a) * sp,
        kind === 'gold' ? 0.65 + Math.random() * 0.45 : 0.9 + Math.random() * 0.95,
        kind === 'gold' ? 0.6 + Math.random() * 0.35 : 0.55 + Math.random() * 0.4,
        kind,
        col,
      );
    }
  }

  private stepSimulation(dt: number): void {
    this.elapsed += dt;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    const shift = SHIFT_CONFIGS[this.shiftIndex];

    // 1) Falling snowflakes around the camera focus
    const sfArr = this.snowPosAttr.array as Float32Array;
    for (let i = 0; i < SNOWFLAKE_COUNT; i++) {
      const i3 = i * 3;
      sfArr[i3 + 1] -= this.snowVelArr[i] * shift.snowfallRate * dt;
      sfArr[i3] += Math.sin(this.elapsed * 0.8 + i) * 1.1 * dt;
      sfArr[i3 + 2] += Math.cos(this.elapsed * 0.6 + i * 0.5) * 0.9 * dt;
      if (sfArr[i3 + 1] < 0) {
        sfArr[i3] = this.camFocus.x + (Math.random() - 0.5) * 86;
        sfArr[i3 + 1] = 24 + Math.random() * 6;
        sfArr[i3 + 2] = this.camFocus.z + (Math.random() - 0.5) * 86;
      }
    }
    this.snowPosAttr.needsUpdate = true;

    // 2) Cozy chimney smoke rising gently
    this.smokeTimer += dt;
    if (this.smokeTimer > 0.28) {
      this.smokeTimer = 0;
      const idx = Math.floor(Math.random() * this.world.chimneyPositions.length);
      const cp = this.world.chimneyPositions[idx];
      if (cp) {
        this.emitParticle(
          cp.x,
          cp.y,
          cp.z,
          0.35 + (Math.random() - 0.5) * 0.3,
          1.4 + Math.random() * 0.7,
          (Math.random() - 0.5) * 0.3,
          1.25 + Math.random() * 0.5,
          2.6,
          'smoke',
          0xe9eef4,
        );
      }
    }

    // 3) Spin beacon light always for cozy diorama life
    this.truck.beaconGroup.rotation.y += dt * 7.5;
    if (this.truck.beaconLight) {
      this.truck.beaconLight.intensity = 1.2 + Math.sin(this.elapsed * 10) * 0.7;
    }

    // 4) Driving physics when in 'playing'
    let clearedNow = 0;
    if (this.mode === 'playing') {
      this.elapsedSeconds += dt;
      if (this.garageCooldown > 0) this.garageCooldown -= dt;

      const u = this.save.upgrades;
      const maxSpeed = 14.5 + (u.engine - 1) * 2.4;
      const accel = 24 + (u.engine - 1) * 4.5;
      const nitroCapacitySec = 2.0 + (u.nitroTank - 1) * 0.7;
      const bladeWidthWorld = 3.1 + (u.bladeWidth - 1) * 0.65;
      const chainGripBonus = 1 + (u.driftChains - 1) * 0.22;
      const coinMult = (1 + (u.coinBonus - 1) * 0.25) * shift.snowDepth;

      // Read raw inputs (camera-relative OR tank-intuitive? For isometric town driving, car-relative W=forward/S=reverse/A-D=steer feels classic & tight!)
      const throttleInput =
        (this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touchDrive.up ? 1 : 0) -
        (this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchDrive.down ? 1 : 0);
      const steerInput =
        (this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touchDrive.left ? 1 : 0) -
        (this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touchDrive.right ? 1 : 0);
      const driftHeld = this.keys.has('Space') || this.touchDrive.drift;
      const boostHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchDrive.boost;

      // Nitro boost handling
      this.isBoosting = boostHeld && throttleInput >= 0 && this.nitro > 0.04;
      if (this.isBoosting) {
        this.nitro = Math.max(0, this.nitro - dt / nitroCapacitySec);
        if (Math.random() < 0.75) {
          const backX = this.truckPos.x - Math.sin(this.truckHeading) * 1.9;
          const backZ = this.truckPos.z - Math.cos(this.truckHeading) * 1.9;
          this.emitParticle(backX, 0.8, backZ, (Math.random() - 0.5) * 1.5, 0.6, (Math.random() - 0.5) * 1.5, 0.7, 0.32, 'ember', 0xff9b2f);
        }
      } else {
        this.nitro = Math.min(1, this.nitro + dt / (nitroCapacitySec * 2.15));
      }

      // Current forward/right vectors
      const fwdX = Math.sin(this.truckHeading);
      const fwdZ = Math.cos(this.truckHeading);
      const rightX = Math.cos(this.truckHeading);
      const rightZ = -Math.sin(this.truckHeading);

      let fwdVel = this.truckVel.x * fwdX + this.truckVel.z * fwdZ;
      let latVel = this.truckVel.x * rightX + this.truckVel.z * rightZ;

      // Smooth steering proportional to speed (feels super nimble and arcade!)
      const speedMag = Math.hypot(fwdVel, latVel);
      const dirSign = fwdVel >= -0.4 ? 1 : -1;
      const steerFactor = Math.min(1, speedMag / 3.4);
      const turnRate = (driftHeld ? 3.55 : 2.75) * (0.9 + (u.driftChains - 1) * 0.08);
      this.truckHeading += steerInput * turnRate * steerFactor * dirSign * dt;

      // Smooth front wheel & plow blade pivot visual feedback
      this.steerVisual = THREE.MathUtils.damp(this.steerVisual, steerInput * 0.48, 12, dt);
      this.truck.frontWheelL.rotation.y = this.steerVisual;
      this.truck.frontWheelR.rotation.y = this.steerVisual;
      this.truck.bladePivot.rotation.y = THREE.MathUtils.damp(
        this.truck.bladePivot.rotation.y,
        steerInput * 0.24,
        10,
        dt,
      );

      // Re-project velocity onto new basis for silky lateral drift slip!
      const nFwdX = Math.sin(this.truckHeading);
      const nFwdZ = Math.cos(this.truckHeading);
      const nRightX = Math.cos(this.truckHeading);
      const nRightZ = -Math.sin(this.truckHeading);

      fwdVel = this.truckVel.x * nFwdX + this.truckVel.z * nFwdZ;
      latVel = this.truckVel.x * nRightX + this.truckVel.z * nRightZ;

      // Apply acceleration
      const boostMul = this.isBoosting ? 1.48 : 1.0;
      if (throttleInput !== 0) {
        const power = throttleInput > 0 ? accel * boostMul : accel * 0.65;
        fwdVel += throttleInput * power * dt;
      } else {
        // Gentle rolling snow resistance
        fwdVel *= Math.exp(-3.1 * dt);
      }

      // Clamp forward / reverse speed
      fwdVel = THREE.MathUtils.clamp(fwdVel, -maxSpeed * 0.55, maxSpeed * boostMul);

      // Lateral grip: super grippy when cruising, delightfully slippery when drifting!
      const latGrip = driftHeld ? 1.95 * chainGripBonus * 0.72 : 6.4 * chainGripBonus;
      latVel *= Math.exp(-latGrip * dt);

      // Reconstruct world velocity
      this.truckVel.set(
        nFwdX * fwdVel + nRightX * latVel,
        0,
        nFwdZ * fwdVel + nRightZ * latVel,
      );

      // Apply movement
      this.truckPos.x += this.truckVel.x * dt;
      this.truckPos.z += this.truckVel.z * dt;

      // Soft outer town bounds (natural snowbanks so you can never drive off into space)
      const maxX = 29.8;
      const maxZ = 29.2;
      if (this.truckPos.x < -maxX) { this.truckPos.x = -maxX; this.truckVel.x = Math.abs(this.truckVel.x) * 0.35; }
      if (this.truckPos.x > maxX) { this.truckPos.x = maxX; this.truckVel.x = -Math.abs(this.truckVel.x) * 0.35; }
      if (this.truckPos.z < -maxZ) { this.truckPos.z = -maxZ; this.truckVel.z = Math.abs(this.truckVel.z) * 0.35; }
      if (this.truckPos.z > maxZ) { this.truckPos.z = maxZ; this.truckVel.z = -Math.abs(this.truckVel.z) * 0.35; }

      // Obstacle & interactive Snowman collisions
      const truckRadius = 1.48;
      for (let i = 0; i < this.world.obstacles.length; i++) {
        const ob = this.world.obstacles[i];
        if (ob.kind === 'snowman') {
          const sm = this.world.snowmen[ob.meshIndex!];
          if (sm.bonked) continue;
          const dx = this.truckPos.x - ob.x;
          const dz = this.truckPos.z - ob.z;
          const dist = Math.hypot(dx, dz);
          if (dist < truckRadius + ob.r) {
            sm.bonked = true;
            sm.group.visible = false;
            this.snowmenBonked++;
            const bonus = Math.round(45 * coinMult);
            this.addCoins(bonus);
            this.sound.playSnowmanBonk();
            this.emitBurst(ob.x, 1.2, ob.z, 22, 'snow');
            this.emitBurst(ob.x, 1.5, ob.z, 6, 'gold');
            this.spawnPopup(`+${bonus}`, 'BONK!', _v3b.set(ob.x, 0, ob.z), '#ffe082');
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.25);
            this.squashAmt = 0.22;
            continue;
          }
        }

        const dx = this.truckPos.x - ob.x;
        const dz = this.truckPos.z - ob.z;
        const minDist = truckRadius + ob.r;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          const push = minDist - dist;
          this.truckPos.x += nx * push;
          this.truckPos.z += nz * push;

          const vn = this.truckVel.x * nx + this.truckVel.z * nz;
          if (vn < 0) {
            const impactSpeed = -vn;
            this.truckVel.x -= nx * vn * 1.35;
            this.truckVel.z -= nz * vn * 1.35;
            this.truckVel.multiplyScalar(0.65);

            if (impactSpeed > 4.2) {
              this.sound.playBump(Math.min(1, impactSpeed / 12));
              this.shakeIntensity = Math.max(this.shakeIntensity, Math.min(0.45, impactSpeed * 0.04));
              this.hitstopTimer = impactSpeed > 9 ? 0.042 : 0.022;
              this.squashAmt = 0.25;
              // Hard crash breaks unbanked drift combo!
              if (this.driftPendingCoins > 12 && impactSpeed > 7.5) {
                this.spawnPopup('OOPS!', 'Combo lost', this.truckPos, '#ff8577');
                this.resetDriftCombo();
              }
            }
          }
        }
      }

      // Golden Coin / Drift Corner Pickups
      for (let i = 0; i < this.world.pickups.length; i++) {
        const p = this.world.pickups[i];
        if (p.collected) continue;
        const dist = Math.hypot(this.truckPos.x - p.x, this.truckPos.z - p.z);
        if (dist < 2.8) {
          p.collected = true;
          p.group.visible = false;
          this.pickupsCollected++;
          const bonus = Math.round(75 * coinMult);
          this.addCoins(bonus);
          this.nitro = Math.min(1, this.nitro + 0.5);
          this.sound.playPickup();
          this.emitBurst(p.x, 1.4, p.z, 18, 'gold');
          this.spawnPopup(`+${bonus}`, 'NITRO!', _v3b.set(p.x, 0, p.z), '#ffd24c', 1.12);
        }
      }

      // Plow Blade Snow Clearing (positioned right ahead of the truck nose!)
      const bladeX = this.truckPos.x + nFwdX * 2.25;
      const bladeZ = this.truckPos.z + nFwdZ * 2.25;
      clearedNow = this.world.clearSnowStroke(bladeX, bladeZ, this.truckHeading + this.truck.bladePivot.rotation.y, bladeWidthWorld);

      // Bonus Salt Spreader melting aura behind truck!
      if (u.saltSpreader > 0 && speedMag > 1.2) {
        const backX = this.truckPos.x - nFwdX * 1.9;
        const backZ = this.truckPos.z - nFwdZ * 1.9;
        const saltR = 1.65 + u.saltSpreader * 0.52;
        clearedNow += this.world.meltCircle(backX, backZ, saltR, 0.9);
        if (Math.random() < 0.45) {
          this.emitParticle(
            backX + (Math.random() - 0.5) * 1.4,
            0.35,
            backZ + (Math.random() - 0.5) * 1.4,
            (Math.random() - 0.5) * 2.2,
            1.1,
            (Math.random() - 0.5) * 2.2,
            0.32,
            0.42,
            'salt',
            0xffe7a8,
          );
        }
      }

      // Curled snow rooster-tail spray off BOTH ends of the plow blade!
      if (clearedNow > 0 && speedMag > 1.0) {
        const sprayCount = Math.min(5, Math.ceil(clearedNow * 0.25 + speedMag * 0.14));
        for (let s = 0; s < sprayCount; s++) {
          const side = s % 2 === 0 ? 1 : -1;
          const endX = bladeX + nRightX * side * (bladeWidthWorld * 0.46);
          const endZ = bladeZ + nRightZ * side * (bladeWidthWorld * 0.46);
          this.emitParticle(
            endX,
            0.45,
            endZ,
            nRightX * side * (2.6 + Math.random() * 2.6) + nFwdX * speedMag * 0.15,
            2.2 + Math.random() * 2.6,
            nRightZ * side * (2.6 + Math.random() * 2.6) + nFwdZ * speedMag * 0.15,
            0.65 + Math.random() * 0.72,
            0.46 + Math.random() * 0.34,
            'snow',
            0xf6fbff,
          );
        }
      }

      // Drift detection & Combo Meter
      const slipRatio = speedMag > 3.2 ? Math.abs(latVel) / speedMag : 0;
      const activelyDrifting = (driftHeld && speedMag > 4.2 && Math.abs(steerInput) > 0.1) || slipRatio > 0.22;

      if (activelyDrifting) {
        this.isDrifting = true;
        this.driftGraceTimer = 1.05;
        this.driftTimeTotal += dt;

        // Extra side snow rooster tail when drifting hard
        if (Math.random() < 0.72) {
          this.emitParticle(
            this.truckPos.x - nFwdX * 1.1 - nRightX * Math.sign(latVel || 1) * 1.1,
            0.35,
            this.truckPos.z - nFwdZ * 1.1 - nRightZ * Math.sign(latVel || 1) * 1.1,
            -nRightX * Math.sign(latVel || 1) * (2.4 + Math.random() * 2),
            1.8 + Math.random() * 1.6,
            -nRightZ * Math.sign(latVel || 1) * (2.4 + Math.random() * 2),
            0.78,
            0.45,
            'snow',
            0xffffff,
          );
        }

        // Charge combo multiplier faster when simultaneously plowing fresh snow!
        const chargeSpeed = (0.45 + (clearedNow > 0 ? 0.55 : 0)) * (1 + (u.driftChains - 1) * 0.22);
        this.driftCharge += dt * chargeSpeed;
        if (this.driftCharge >= 1.0 && this.driftMultiplier < 8) {
          this.driftCharge -= 1.0;
          this.driftMultiplier++;
          this.bestCombo = Math.max(this.bestCombo, this.driftMultiplier);
          if (this.bestCombo > this.save.bestComboEver) {
            this.save.bestComboEver = this.bestCombo;
          }
          this.sound.playDriftTick(this.driftMultiplier);
          this.spawnPopup(`DRIFT x${this.driftMultiplier}!`, undefined, this.truckPos, '#ffd24c', 1.1);
        }
        // Passive drift style coin drip!
        this.driftPendingCoins += (6.5 + clearedNow * 1.6) * dt * this.driftMultiplier * coinMult;
      } else if (this.driftPendingCoins > 0) {
        this.driftGraceTimer -= dt;
        if (this.driftGraceTimer <= 0) {
          this.bankDriftCombo();
        }
      }

      // Direct coins earned from snow cleared immediately (even when not drifting)
      if (clearedNow > 0) {
        const directCoins = clearedNow * 0.65 * coinMult;
        if (this.isDrifting) {
          this.driftPendingCoins += directCoins * (this.driftMultiplier - 0.5);
          this.addCoins(directCoins * 0.6);
        } else {
          this.addCoins(directCoins);
        }
      }

      // Visual truck wheel spin, tail brake glow, and juicy spring squash/tilt!
      this.wheelSpin += fwdVel * dt * 1.7;
      this.truck.wheelMeshes.forEach((wm) => {
        wm.rotation.x = this.wheelSpin;
      });
      this.truck.tailLightMat.emissiveIntensity = throttleInput < 0 || driftHeld ? 2.8 : 0.75;

      this.squashAmt = THREE.MathUtils.damp(this.squashAmt, 0, 12, dt);
      const sq = this.squashAmt;
      this.truck.bodyGroup.scale.set(1 + sq * 0.25, 1 - sq * 0.22, 1 + sq * 0.14);
      this.truck.bodyGroup.rotation.z = THREE.MathUtils.damp(
        this.truck.bodyGroup.rotation.z,
        THREE.MathUtils.clamp(-latVel * 0.025, -0.14, 0.14),
        10,
        dt,
      );
      this.truck.bodyGroup.rotation.x = THREE.MathUtils.damp(
        this.truck.bodyGroup.rotation.x,
        -throttleInput * 0.038 + (this.isBoosting ? -0.03 : 0),
        9,
        dt,
      );

      // Update continuous engine / snow crunch / drift audio
      this.sound.updateContinuous(
        true,
        speedMag / maxSpeed,
        clearedNow > 0 ? Math.min(1, clearedNow * 0.18 + 0.22) : 0,
        activelyDrifting ? Math.min(1, 0.35 + slipRatio * 1.4) : 0,
        this.isBoosting,
      );

      // Auto-prompt / check Shift Target Completion
      const pct = this.world.getClearPercent();
      if (!this.targetReached && !this.freePlow && pct >= shift.targetPct) {
        this.targetReached = true;
        const speedStar = this.elapsedSeconds < 110 ? 1 : 0;
        const comboStar = this.bestCombo >= 3 ? 1 : 0;
        this.starsEarned = 1 + speedStar + comboStar;
        this.addCoins(shift.ambientBonus);
        this.sound.playVictory();
        this.emitBurst(this.truckPos.x, 1.8, this.truckPos.z, 32, 'gold');
        this.mode = 'victory';
        persistSaveData(this.save);
        this.emitHud();
      }
    } else {
      this.sound.updateContinuous(false, 0, 0, 0, false);
    }

    // Apply truck transform
    this.truck.root.position.copy(this.truckPos);
    this.truck.root.rotation.y = this.truckHeading;

    // 5) Update world decor (pickups, lamp halos, garage beacon)
    this.world.updateDecor(this.elapsed, this.camera.quaternion);

    // 6) Update pooled particles
    let anyDirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        anyDirty = true;
        continue;
      }
      const t = p.age / p.life;
      if (p.kind === 'smoke') {
        p.vel.y *= Math.exp(-0.2 * dt);
        p.pos.addScaledVector(p.vel, dt);
        const s = p.size * (0.6 + t * 1.4) * (1 - t * 0.45);
        _scale.setScalar(Math.max(0.01, s));
      } else {
        p.vel.y -= (p.kind === 'ember' ? 2 : 12.5) * dt;
        p.pos.addScaledVector(p.vel, dt);
        if (p.pos.y < 0.14 && p.kind !== 'ember') {
          p.pos.y = 0.14;
          p.vel.y *= -0.2;
          p.vel.x *= 0.65;
          p.vel.z *= 0.65;
        }
        const s = p.size * (1 - t * t);
        _scale.setScalar(Math.max(0.01, s));
      }
      _quat.identity();
      _mat4.compose(p.pos, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, p.color);
      anyDirty = true;
    }
    if (anyDirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }

    // 7) Damped Isometric Camera choreography
    if (this.mode === 'title') {
      // Cozy slow orbiting alpine village diorama pan on Title Screen!
      const angle = Math.PI * 0.25 + Math.sin(this.elapsed * 0.18) * 0.42;
      _v3a.set(Math.cos(angle) * 58, 42, Math.sin(angle) * 58);
      this.camFocus.set(0, 2.2, 2);
      this.camera.position.lerp(_v3a, 1 - Math.exp(-3.5 * dt));
      this.camera.lookAt(this.camFocus);
    } else {
      const leadX = this.truckPos.x + this.truckVel.x * 0.28;
      const leadZ = this.truckPos.z + this.truckVel.z * 0.28;
      this.camFocus.x = THREE.MathUtils.damp(this.camFocus.x, leadX, 6.2, dt);
      this.camFocus.z = THREE.MathUtils.damp(this.camFocus.z, leadZ, 6.2, dt);
      this.camFocus.y = 0.6;

      // Subtle dynamic zoom-out when flying fast on nitro!
      const speedZoom = Math.min(2.8, this.truckVel.length() * 0.12);
      const desiredZoom = 18.8 + speedZoom + this.targetZoomOffset;
      if (Math.abs(this.camZoomSize - desiredZoom) > 0.05) {
        this.camZoomSize = THREE.MathUtils.damp(this.camZoomSize, desiredZoom, 4.5, dt);
        this.handleResize();
      }

      // Decaying screen shake
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 12, dt);
      const sx = (Math.random() - 0.5) * this.shakeIntensity * 2.2;
      const sz = (Math.random() - 0.5) * this.shakeIntensity * 2.2;

      this.camera.position.set(
        this.camFocus.x + ISO_OFFSET_DIR.x * 68 + sx,
        this.camFocus.y + ISO_OFFSET_DIR.y * 68,
        this.camFocus.z + ISO_OFFSET_DIR.z * 68 + sz,
      );
      this.camera.lookAt(this.camFocus.x + sx, this.camFocus.y, this.camFocus.z + sz);

      // Keep crisp directional shadow frustum centered on truck!
      this.sunLight.position.set(
        this.camFocus.x + shift.sunPos[0],
        shift.sunPos[1],
        this.camFocus.z + shift.sunPos[2],
      );
      this.sunLight.target.position.copy(this.camFocus);
    }

    // 8) Update floating popups screen coordinates
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.age += dt;
      if (pop.age >= 0.95) {
        this.popups.splice(i, 1);
        continue;
      }
      _proj.copy(pop.worldPos).project(this.camera);
      pop.x = (_proj.x * 0.5 + 0.5) * 100;
      pop.y = (-_proj.y * 0.5 + 0.5) * 100;
    }

    // 9) Render radar mini-map & throttle React HUD snapshot updates (~15Hz)
    if (this.radarCanvasRef && this.mode === 'playing') {
      this.world.drawRadar(this.radarCanvasRef, this.truckPos.x, this.truckPos.z, this.truckHeading);
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.065) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private addCoins(amount: number): void {
    this.save.coins += amount;
    this.shiftCoinsEarned += amount;
  }

  private bankDriftCombo(): void {
    const payout = Math.round(this.driftPendingCoins);
    if (payout >= 8) {
      this.addCoins(payout);
      this.sound.playComboBank(this.driftMultiplier);
      this.emitBurst(this.truckPos.x, 1.5, this.truckPos.z, Math.min(20, 6 + this.driftMultiplier * 2), 'gold');
      this.spawnPopup(`+${payout}`, this.driftMultiplier >= 2 ? `x${this.driftMultiplier} DRIFT` : undefined, this.truckPos, '#ffe478', 1.15);
      persistSaveData(this.save);
    }
    this.resetDriftCombo();
  }

  private resetDriftCombo(): void {
    this.isDrifting = false;
    this.driftMultiplier = 1;
    this.driftCharge = 0;
    this.driftPendingCoins = 0;
    this.driftGraceTimer = 0;
    this.driftTimeTotal = 0;
  }

  private emitHud(): void {
    const shift = SHIFT_CONFIGS[this.shiftIndex];
    const distGarage = Math.hypot(this.truckPos.x - GARAGE_POS.x, this.truckPos.z - GARAGE_POS.z);
    const speedKmh = Math.round(this.truckVel.length() * 3.2);

    this.onHudUpdate({
      mode: this.mode,
      shiftIndex: this.shiftIndex,
      shiftName: shift.name,
      shiftSubtitle: shift.subtitle,
      targetPct: shift.targetPct,
      clearPct: this.world.getClearPercent(),
      coins: Math.floor(this.save.coins),
      shiftCoinsEarned: Math.floor(this.shiftCoinsEarned),
      elapsedSeconds: this.elapsedSeconds,
      speedKmh,
      isDrifting: this.isDrifting,
      driftMultiplier: this.driftMultiplier,
      driftPendingCoins: Math.round(this.driftPendingCoins),
      driftCharge: this.driftCharge,
      driftGrace: Math.min(1, Math.max(0, this.driftGraceTimer / 1.05)),
      bestCombo: this.mode === 'title' ? this.save.bestComboEver : this.bestCombo,
      nitro: this.nitro,
      isBoosting: this.isBoosting,
      snowmenBonked: this.snowmenBonked,
      snowmenTotal: this.world.snowmen.length,
      pickupsCollected: this.pickupsCollected,
      pickupsTotal: this.world.pickups.length,
      nearGarage: distGarage < GARAGE_TRIGGER_RADIUS && this.garageCooldown <= 0,
      muted: this.sound.isMuted(),
      upgrades: { ...this.save.upgrades },
      paint: this.save.paint,
      unlockedPaints: [...this.save.unlockedPaints],
      targetReached: this.targetReached,
      freePlow: this.freePlow,
      starsEarned: this.starsEarned,
      popups: this.popups.map((p) => ({
        id: p.id,
        text: p.text,
        subtext: p.subtext,
        x: p.x,
        y: p.y,
        color: p.color,
        scale: p.scale,
      })),
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    this.renderer.domElement.removeEventListener('wheel', this.boundWheel);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
    this.sound.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.envRT.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
