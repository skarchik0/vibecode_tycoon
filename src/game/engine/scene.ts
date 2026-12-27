import * as THREE from 'three';
import { MODELS_BY_ID } from '../config/models';
import { OFFICES_BY_ID, type DeskSlot, type OfficeConfig } from '../config/offices';
import type { WorkerRoleId } from '../config/workers';
import type { GameSimulation } from './simulation';
import type { GameEvent, WorkerState } from './simulationTypes';
import { disposeAllTextures } from './textures';
import {
  WORKER_STATUS_COLORS,
  createCoffeeMachine,
  createDecorProp,
  createInvestorDrone,
  createPlayerDesk,
  createRoomShell,
  createServerRack,
  createTrophyShelf,
  createVoxelBug,
  createVoxelWorker,
  createWorkerDesk,
  disposeGroup,
  disposeVoxelSharedResources,
  setRoomDaylight,
  setScreenState,
  setWorkerStatusColor,
  type BugUserData,
  type CoffeeMachineUserData,
  type DecorPropType,
  type DecorUserData,
  type DroneUserData,
  type InteractType,
  type PlayerDeskUserData,
  type RoomShellUserData,
  type ServerRackUserData,
  type TrophyShelfUserData,
  type VoxelGroup,
  type VoxelUserData,
  type WorkerDeskUserData,
  type WorkerUserData,
} from './voxels';

// ============================================================================
// PUBLIC TYPES
// ============================================================================

export interface SceneInteraction {
  interactType: InteractType;
  entityId: string;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface WorldPoint {
  x: number;
  y: number;
  z: number;
}

export type InteractHandler = (info: SceneInteraction) => void;

export interface OfficeSceneOptions {
  /** If true (default) the scene calls `sim.tick(dt)` from its own rAF loop. */
  driveSimulation?: boolean;
  /** If true, disables internal rAF loop so an external controller can call `step(dt)`. */
  manualLoop?: boolean;
  onInteract?: InteractHandler;
  /** Receives events drained from the simulation (~10 Hz). */
  onSimEvents?: (events: GameEvent[]) => void;
}

// ============================================================================
// CONSTANTS
// ============================================================================

const CLICK_DRAG_THRESHOLD_PX = 8;
const DAY_LENGTH_SEC = 210;
const SYNC_INTERVAL_SEC = 0.1;
const BASE_PITCH = Math.asin(1 / Math.sqrt(3)); // classic isometric elevation (~35.26deg)
const BASE_YAW = Math.PI / 4;
const YAW_LIMIT = 0.4;
const PITCH_LIMIT = 0.1;
const MIN_ZOOM = 0.8;
const MAX_ZOOM = 4;
const CAMERA_DIST = 40;
const MAX_PARTICLES = 384;

const TOKEN_COLORS = ['#22d3ee', '#2dd4bf', '#38bdf8', '#34d399', '#60a5fa'].map((c) => new THREE.Color(c));
const SPARK_COLORS = ['#ef4444', '#f97316', '#fb923c', '#fbbf24'].map((c) => new THREE.Color(c));
const SQUASH_COLORS = ['#dc2626', '#ef4444', '#991b1b', '#f87171'].map((c) => new THREE.Color(c));
const SMOKE_COLORS = ['#6b7280', '#9ca3af', '#4b5563', '#374151'].map((c) => new THREE.Color(c));
const CONFETTI_COLORS = ['#facc15', '#22c55e', '#38bdf8', '#f43f5e', '#a855f7', '#fb923c'].map((c) => new THREE.Color(c));

interface OfficeTheme {
  readonly skyDay: THREE.Color;
  readonly skyNight: THREE.Color;
  readonly skyDusk: THREE.Color;
  readonly sunDay: THREE.Color;
  readonly sunNight: THREE.Color;
  readonly sunDusk: THREE.Color;
  readonly hemiSky: THREE.Color;
  readonly hemiGround: THREE.Color;
  readonly lampColor: THREE.Color;
  readonly lampMult: number;
  readonly sunScale: number;
}

const OFFICE_THEMES: readonly OfficeTheme[] = [
  // 0: Garage — warm tungsten amber
  {
    skyDay: new THREE.Color('#dfb98c'),
    skyNight: new THREE.Color('#18120e'),
    skyDusk: new THREE.Color('#d97706'),
    sunDay: new THREE.Color('#ffe4b5'),
    sunNight: new THREE.Color('#57463a'),
    sunDusk: new THREE.Color('#fb923c'),
    hemiSky: new THREE.Color('#fde68a'),
    hemiGround: new THREE.Color('#3d2c1e'),
    lampColor: new THREE.Color('#ffaa44'),
    lampMult: 15,
    sunScale: 0.9,
  },
  // 1: Coworking — bright sunny Scandi loft
  {
    skyDay: new THREE.Color('#7dd3fc'),
    skyNight: new THREE.Color('#141e36'),
    skyDusk: new THREE.Color('#fdba74'),
    sunDay: new THREE.Color('#fff9eb'),
    sunNight: new THREE.Color('#64748b'),
    sunDusk: new THREE.Color('#fb923c'),
    hemiSky: new THREE.Color('#e0f2fe'),
    hemiGround: new THREE.Color('#7c5d41'),
    lampColor: new THREE.Color('#ffe4b5'),
    lampMult: 13,
    sunScale: 1.1,
  },
  // 2: Openspace — cool corporate daylight
  {
    skyDay: new THREE.Color('#93c5fd'),
    skyNight: new THREE.Color('#0c1528'),
    skyDusk: new THREE.Color('#f59e0b'),
    sunDay: new THREE.Color('#f0f9ff'),
    sunNight: new THREE.Color('#60a5fa'),
    sunDusk: new THREE.Color('#fbbf24'),
    hemiSky: new THREE.Color('#bfdbfe'),
    hemiGround: new THREE.Color('#334155'),
    lampColor: new THREE.Color('#dbeafe'),
    lampMult: 14,
    sunScale: 1.05,
  },
  // 3: Penthouse — golden-hour luxury sunset
  {
    skyDay: new THREE.Color('#f9a8d4'),
    skyNight: new THREE.Color('#1c0f36'),
    skyDusk: new THREE.Color('#f97316'),
    sunDay: new THREE.Color('#ffd699'),
    sunNight: new THREE.Color('#a78bfa'),
    sunDusk: new THREE.Color('#fb7185'),
    hemiSky: new THREE.Color('#fbcfe8'),
    hemiGround: new THREE.Color('#1e1b4b'),
    lampColor: new THREE.Color('#fde047'),
    lampMult: 16,
    sunScale: 1.0,
  },
  // 4: Orbital — deep-space neon sci-fi
  {
    skyDay: new THREE.Color('#070b1e'),
    skyNight: new THREE.Color('#02040c'),
    skyDusk: new THREE.Color('#312e81'),
    sunDay: new THREE.Color('#c7d2fe'),
    sunNight: new THREE.Color('#6366f1'),
    sunDusk: new THREE.Color('#818cf8'),
    hemiSky: new THREE.Color('#818cf8'),
    hemiGround: new THREE.Color('#0f172a'),
    lampColor: new THREE.Color('#38bdf8'),
    lampMult: 18,
    sunScale: 0.75,
  },
];

const PICK_PRIORITY: Readonly<Record<InteractType, number>> = {
  drone: 6,
  bug: 5,
  worker: 4,
  laptop: 3,
  server: 2,
  coffee: 1,
  decor: 1,
  desk: 0,
  none: -1,
};

const BURNOUT_RED = new THREE.Color('#b91c1c');
const BURNOUT_GRAY = new THREE.Color('#6b7280');
const ALARM_LED = new THREE.Color('#ef4444');
const LED_DARK_RED = new THREE.Color('#3b0a0a');

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const pickColor = (arr: readonly THREE.Color[]): THREE.Color => arr[(Math.random() * arr.length) | 0] as THREE.Color;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const smooth = (t: number): number => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

// ============================================================================
// PARTICLE POOL (single InstancedMesh, no per-click allocations)
// ============================================================================

class ParticlePool {
  public readonly mesh: THREE.InstancedMesh;
  private readonly max: number;
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly size: Float32Array;
  private readonly grav: Float32Array;
  private readonly shrinkOut: Uint8Array;
  private cursor = 0;
  private alive = 0;
  private dirty = false;
  private colorDirty = false;

  constructor(max: number) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.size = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.shrinkOut = new Uint8Array(max);
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.name = 'particles';
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const white = new THREE.Color(1, 1, 1);
    for (let i = 0; i < max; i++) this.mesh.setColorAt(i, white);
    if (this.mesh.instanceColor) this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    const arr = this.mesh.instanceMatrix.array as Float32Array;
    for (let i = 0; i < max; i++) {
      arr[i * 16] = 0;
      arr[i * 16 + 5] = 0;
      arr[i * 16 + 10] = 0;
      arr[i * 16 + 15] = 1;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public emit(
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    life: number, size: number, grav: number,
    color: THREE.Color, shrink = true,
  ): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    if (this.life[i] === 0) this.alive++;
    const p = i * 3;
    this.pos[p] = x; this.pos[p + 1] = y; this.pos[p + 2] = z;
    this.vel[p] = vx; this.vel[p + 1] = vy; this.vel[p + 2] = vz;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.size[i] = size;
    this.grav[i] = grav;
    this.shrinkOut[i] = shrink ? 1 : 0;
    this.mesh.setColorAt(i, color);
    this.colorDirty = true;
    this.dirty = true;
  }

  public update(dt: number): void {
    if (this.alive === 0 && !this.dirty) return;
    const arr = this.mesh.instanceMatrix.array as Float32Array;
    for (let i = 0; i < this.max; i++) {
      const l = this.life[i] as number;
      if (l <= 0) continue;
      const nl = l - dt;
      const o = i * 16;
      if (nl <= 0) {
        this.life[i] = 0;
        this.alive--;
        arr[o] = 0; arr[o + 5] = 0; arr[o + 10] = 0;
        continue;
      }
      this.life[i] = nl;
      const p = i * 3;
      const g = this.grav[i] as number;
      this.vel[p + 1] = (this.vel[p + 1] as number) - g * dt;
      this.pos[p] = (this.pos[p] as number) + (this.vel[p] as number) * dt;
      this.pos[p + 1] = (this.pos[p + 1] as number) + (this.vel[p + 1] as number) * dt;
      this.pos[p + 2] = (this.pos[p + 2] as number) + (this.vel[p + 2] as number) * dt;
      if (g > 0 && (this.pos[p + 1] as number) < 0.04) {
        this.pos[p + 1] = 0.04;
        this.vel[p + 1] = Math.abs(this.vel[p + 1] as number) * 0.3;
        this.vel[p] = (this.vel[p] as number) * 0.6;
        this.vel[p + 2] = (this.vel[p + 2] as number) * 0.6;
      }
      const frac = nl / (this.maxLife[i] as number);
      const base = this.size[i] as number;
      const s = this.shrinkOut[i] ? base * Math.min(1, frac * 2.5) : base * (1.4 - frac * 0.6);
      arr[o] = s; arr[o + 5] = s; arr[o + 10] = s;
      arr[o + 12] = this.pos[p] as number;
      arr[o + 13] = this.pos[p + 1] as number;
      arr[o + 14] = this.pos[p + 2] as number;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.colorDirty && this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
      this.colorDirty = false;
    }
    this.dirty = false;
  }

  public dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

// ============================================================================
// INTERNAL ENTRY TYPES
// ============================================================================

type DeskGroup = VoxelGroup<WorkerDeskUserData>;
type WorkerGroup = VoxelGroup<WorkerUserData>;
type RackGroup = VoxelGroup<ServerRackUserData>;
type BugGroup = VoxelGroup<BugUserData>;

interface DeskEntry {
  group: DeskGroup;
  slot: DeskSlot;
  mode: WorkerState | 'idle';
  lastTint: string;
  lastScroll: number;
  lastGlow: number;
}

interface WorkerEntry {
  group: WorkerGroup;
  roleId: WorkerRoleId;
  slot: number;
  state: WorkerState;
  phase: number;
  sparkAcc: number;
  restore: { mesh: THREE.Mesh; original: THREE.Material | THREE.Material[] }[] | null;
  clones: THREE.MeshLambertMaterial[];
  flashK: number;
}

interface RackEntry {
  group: RackGroup;
  onColor: THREE.Color;
  offColor: THREE.Color;
  smokeAcc: number;
}

interface DecorEntry {
  group: VoxelGroup<DecorUserData>;
  baseGlow: THREE.Color | null;
}

interface BugEntry {
  group: BugGroup;
  x: number;
  z: number;
  heading: number;
  phase: number;
}

interface DroneEntry {
  group: VoxelGroup<DroneUserData>;
  age: number;
}

interface PointerInfo {
  x: number;
  y: number;
  startX: number;
  startY: number;
  button: number;
  mouse: boolean;
}

// ============================================================================
// OFFICE SCENE
// ============================================================================

export class OfficeScene {
  public onInteract: InteractHandler | null;
  public onSimEvents: ((events: GameEvent[]) => void) | null;

  private readonly container: HTMLElement;
  private readonly sim: GameSimulation;
  private readonly driveSim: boolean;
  private readonly manualLoop: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly canvas: HTMLCanvasElement;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
  private readonly hemi = new THREE.HemisphereLight(0xbcd4ff, 0x332a22, 0.8);
  private readonly sun = new THREE.DirectionalLight(0xffffff, 1.8);
  private readonly lamp = new THREE.PointLight(0xffd9a0, 0, 16, 2);
  private readonly alarm = new THREE.PointLight(0xff2020, 0, 9, 2);
  private readonly particles = new ParticlePool(MAX_PARTICLES);
  private readonly raycaster = new THREE.Raycaster();
  private readonly isMobile: boolean;
  private readonly ro: ResizeObserver;

  private room: VoxelGroup<RoomShellUserData> | null = null;
  private officeId = -1;
  private roomW = 8;
  private roomD = 8;
  private roomH = 3.2;
  private playerDesk: VoxelGroup<PlayerDeskUserData> | null = null;
  private trophyShelf: VoxelGroup<TrophyShelfUserData> | null = null;
  private trophyKey = '';
  private readonly desks = new Map<number, DeskEntry>();
  private readonly workers = new Map<string, WorkerEntry>();
  private racks: RackEntry[] = [];
  private coffees: VoxelGroup<CoffeeMachineUserData>[] = [];
  private decor: DecorEntry[] = [];
  private propsKey = '';
  private readonly bugs = new Map<string, BugEntry>();
  private readonly bugTargetMap = new Map<string, { x: number; z: number }>();
  private drone: DroneEntry | null = null;

  // timing / flags
  private raf = 0;
  private lastNow = 0;
  private time = 0;
  private syncAcc = 0;
  private running = false;
  private userPaused = false;
  private disposed = false;
  private dayClock = 0;
  private daylight = 1;
  private lastDaylightKey = -1;
  private prodDown = false;
  private alarmLevel = 0;
  private fallbackSmokeAcc = 0;
  private laptopKick = -1;
  private laptopActivity = 0;
  private modelTint = '#22c55e';

  // camera state
  private yawOff = 0;
  private pitchOff = 0;
  private userZoom = 1;
  private panX = 0;
  private panZ = 0;
  private viewW = 1;
  private viewH = 1;
  private shakeTime = 0;
  private shakeDuration = 0.2;
  private shakeIntensity = 0;
  private shakeOffX = 0;
  private shakeOffY = 0;

  // pointers
  private readonly pointers = new Map<number, PointerInfo>();
  private dragging = false;
  private multiTouch = false;
  private pinchDist = 0;
  private pinchZoom = 1;

  // temps
  private readonly tmpV = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();
  private readonly tmpFwd = new THREE.Vector3();
  private readonly ndc = new THREE.Vector2();

  constructor(container: HTMLElement, sim: GameSimulation, options: OfficeSceneOptions = {}) {
    this.container = container;
    this.sim = sim;
    this.driveSim = options.driveSimulation ?? true;
    this.manualLoop = options.manualLoop ?? false;
    this.onInteract = options.onInteract ?? null;
    this.onSimEvents = options.onSimEvents ?? null;
    this.isMobile =
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) ||
      'ontouchstart' in window;

    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.touchAction = 'none';
    this.canvas.style.userSelect = 'none';
    container.appendChild(this.canvas);

    this.scene.background = OFFICE_THEMES[0].skyDay.clone();
    this.scene.add(this.hemi, this.sun, this.sun.target, this.lamp, this.alarm, this.particles.mesh);
    this.lamp.position.set(0, 3.0, 0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 70;

    this.modelTint = this.currentTint();
    this.syncWithSimulation();
    this.updateDayNight(0);

    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerCancel);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();

    if (!this.manualLoop) this.start();
  }

  // --------------------------------------------------------------------------
  // lifecycle
  // --------------------------------------------------------------------------

  public pause(): void {
    this.userPaused = true;
    this.stop();
  }

  public resume(): void {
    this.userPaused = false;
    if (!document.hidden) this.start();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerCancel);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.ro.disconnect();
    this.pointers.clear();

    this.clearOfficeContent();
    for (const b of this.bugs.values()) disposeGroup(b.group);
    this.bugs.clear();
    this.removeDrone();
    this.particles.dispose();
    this.sun.shadow.map?.dispose();
    disposeVoxelSharedResources();
    disposeAllTextures();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
    this.onInteract = null;
    this.onSimEvents = null;
  }

  private start(): void {
    if (this.manualLoop || this.running || this.disposed || this.userPaused) return;
    this.running = true;
    this.lastNow = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  /** External single-frame step when `manualLoop: true` is used by GameController. */
  public step(dt: number): void {
    if (this.disposed) return;
    const clampedDt = Math.min(0.1, Math.max(0, dt));
    this.time += clampedDt;
    this.updateCameraShake(clampedDt);
    this.updateDayNight(clampedDt);
    this.animate(clampedDt);
    this.particles.update(clampedDt);
    this.renderer.render(this.scene, this.camera);
  }

  /** Triggers a brief damped camera micro-shake (e.g. on crit or boss yell). */
  public shakeCamera(intensity = 0.22, duration = 0.2): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = Math.max(0.05, duration);
    this.shakeTime = this.shakeDuration;
  }

  /** Emits celebratory voxel confetti particles into the scene. */
  public emitConfetti(worldPos?: WorldPoint, count = 26): void {
    const pos = worldPos ?? this.getEntityWorldPos('laptop') ?? { x: 0, y: 1.4, z: 0 };
    this.burst(pos.x, pos.y + 0.5, pos.z, count, CONFETTI_COLORS, 2.8, 4.2, 1.35, 0.085, 7.5);
  }

  /** Public trigger for laptop bounce + token burst animation. */
  public triggerLaptopKick(): void {
    this.kickLaptop();
  }

  /** Returns approximate world position of key entities for 2D UI projection / effects. */
  public getEntityWorldPos(
    kind: 'laptop' | 'worker' | 'server' | 'drone' | 'room',
    entityId?: string,
  ): WorldPoint | null {
    if (kind === 'laptop') {
      if (!this.playerDesk) return { x: 0, y: 1.2, z: -this.roomD / 2 + 0.9 };
      this.playerDesk.userData.lidGroup.getWorldPosition(this.tmpV);
      return { x: this.tmpV.x, y: this.tmpV.y + 0.45, z: this.tmpV.z };
    }
    if (kind === 'worker' && entityId) {
      const entry = this.workers.get(entityId);
      if (!entry) return null;
      entry.group.getWorldPosition(this.tmpV);
      return { x: this.tmpV.x, y: this.tmpV.y + 1.85, z: this.tmpV.z };
    }
    if (kind === 'server') {
      const rack = this.racks[0];
      if (rack) {
        return { x: rack.group.position.x, y: 2.1, z: rack.group.position.z };
      }
      return { x: -this.roomW / 2 + 1.2, y: 1.6, z: -this.roomD / 2 + 1.2 };
    }
    if (kind === 'drone' && this.drone) {
      return {
        x: this.drone.group.position.x,
        y: this.drone.group.position.y + 0.5,
        z: this.drone.group.position.z,
      };
    }
    if (kind === 'room') {
      return { x: 0, y: 1.4, z: 0 };
    }
    return null;
  }

  private stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private readonly onVisibility = (): void => {
    if (document.hidden) this.stop();
    else this.start();
  };

  // --------------------------------------------------------------------------
  // public helpers
  // --------------------------------------------------------------------------

  /** World position -> CSS pixel position inside the container. */
  public projectToScreen(worldPos: WorldPoint): ScreenPoint {
    this.camera.updateMatrixWorld();
    this.tmpV.set(worldPos.x, worldPos.y, worldPos.z).project(this.camera);
    return {
      x: (this.tmpV.x * 0.5 + 0.5) * this.viewW,
      y: (-this.tmpV.y * 0.5 + 0.5) * this.viewH,
    };
  }

  /** Reconciles rooms/desks/workers/servers/bugs/drone with the simulation state. */
  public syncWithSimulation(): void {
    const st = this.sim.state;
    const office = OFFICES_BY_ID[st.currentOfficeId] ?? OFFICES_BY_ID[0];
    if (!office) return;
    if (office.id !== this.officeId) this.rebuildOffice(office);
    this.modelTint = this.currentTint();
    this.syncDesks(office);
    this.syncProps(office);
    this.syncTrophies();
    this.syncWorkers();
    this.syncBugs();
    const ev = st.activeEvent;
    this.prodDown = !!ev && ev.type === 'prod_down' && !ev.resolved;
    const wantDrone = !!ev && ev.type === 'investor_drone' && !ev.resolved;
    if (wantDrone && !this.drone) {
      const g = createInvestorDrone();
      this.applyShadows(g, true, false);
      g.scale.setScalar(0.01);
      this.scene.add(g);
      this.drone = { group: g, age: 0 };
    } else if (!wantDrone && this.drone) {
      this.removeDrone();
    }
  }

  // --------------------------------------------------------------------------
  // office / props building
  // --------------------------------------------------------------------------

  private currentTint(): string {
    return MODELS_BY_ID[this.sim.state.currentModelId]?.screenColor ?? '#22c55e';
  }

  private getOfficeTheme(): OfficeTheme {
    return OFFICE_THEMES[this.officeId] ?? OFFICE_THEMES[0];
  }

  private applyShadows(root: THREE.Object3D, cast: boolean, receive: boolean): void {
    root.traverse((o) => {
      if (o instanceof THREE.Mesh && !o.userData?.isHitbox) {
        o.castShadow = cast;
        o.receiveShadow = receive;
      }
    });
  }

  private clearOfficeContent(): void {
    for (const e of this.workers.values()) this.disposeWorker(e);
    this.workers.clear();
    for (const d of this.desks.values()) disposeGroup(d.group);
    this.desks.clear();
    this.clearProps();
    if (this.trophyShelf) disposeGroup(this.trophyShelf);
    this.trophyShelf = null;
    this.trophyKey = '';
    if (this.playerDesk) disposeGroup(this.playerDesk);
    this.playerDesk = null;
    if (this.room) disposeGroup(this.room);
    this.room = null;
  }

  private clearProps(): void {
    for (const r of this.racks) disposeGroup(r.group);
    for (const c of this.coffees) disposeGroup(c);
    for (const d of this.decor) disposeGroup(d.group);
    this.racks = [];
    this.coffees = [];
    this.decor = [];
    this.propsKey = '';
  }

  private rebuildOffice(office: OfficeConfig): void {
    this.clearOfficeContent();
    this.officeId = office.id;

    const room = createRoomShell(office);
    room.traverse((o) => {
      if (o instanceof THREE.Mesh) o.receiveShadow = o.name === 'floor' || o.name === '' ? true : o.receiveShadow;
    });
    this.scene.add(room);
    this.room = room;
    const { width, depth, height } = room.userData.bounds;
    this.roomW = width;
    this.roomD = depth;
    this.roomH = height;

    const pd = createPlayerDesk(this.currentTint());
    pd.position.set(0, 0, -depth / 2 + 0.9);
    this.applyShadows(pd, true, true);
    this.scene.add(pd);
    this.playerDesk = pd;

    const r = Math.max(width, depth) * 0.75;
    const sc = this.sun.shadow.camera;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r;
    sc.updateProjectionMatrix();
    this.lamp.position.set(0, height - 0.3, 0);

    const theme = this.getOfficeTheme();
    this.hemi.color.copy(theme.hemiSky);
    this.hemi.groundColor.copy(theme.hemiGround);
    this.lamp.color.copy(theme.lampColor);

    this.panX = 0;
    this.panZ = 0;
    this.userZoom = 1;
    this.yawOff = 0;
    this.pitchOff = 0;
    this.lastDaylightKey = -1;
    this.updateDayNight(0);
    this.updateCamera();
  }

  private syncTrophies(): void {
    const unlocked = this.sim.state.unlockedAchievementIds;
    const key = [...unlocked].sort().join('|');
    if (this.trophyShelf && key === this.trophyKey) return;
    if (this.trophyShelf) {
      disposeGroup(this.trophyShelf);
      this.trophyShelf = null;
    }
    this.trophyKey = key;
    if (!this.room) return;
    const shelf = createTrophyShelf(unlocked);
    const shelfX = Math.min(this.roomW / 2 - 1.35, 2.25);
    shelf.position.set(shelfX, 2.15, -this.roomD / 2 + 0.02);
    this.applyShadows(shelf, true, true);
    this.scene.add(shelf);
    this.trophyShelf = shelf;
  }

  private syncDesks(office: OfficeConfig): void {
    const unlocked = this.sim.getUnlockedDeskCount(office.id);
    for (const slot of office.deskSlots) {
      const has = this.desks.has(slot.index);
      if (slot.index < unlocked && !has) {
        const g = createWorkerDesk(slot.index, this.modelTint);
        g.position.set(slot.x, slot.y, slot.z);
        g.rotation.y = slot.rotY;
        this.applyShadows(g, true, true);
        this.scene.add(g);
        this.desks.set(slot.index, {
          group: g, slot, mode: 'idle', lastTint: '', lastScroll: -1, lastGlow: -1,
        });
      }
    }
    for (const [idx, d] of this.desks) {
      if (idx >= unlocked) {
        for (const [wid, w] of this.workers) {
          if (w.slot === idx) {
            this.disposeWorker(w);
            this.workers.delete(wid);
          }
        }
        disposeGroup(d.group);
        this.desks.delete(idx);
      }
    }
  }

  private syncProps(office: OfficeConfig): void {
    const owned = office.upgrades.filter((u) => this.sim.state.purchasedUpgradeIds.includes(u.id));
    const key = owned.map((u) => u.id).join('|');
    if (key === this.propsKey) return;
    this.clearProps();
    this.propsKey = key;
    let rackIdx = 0;
    for (const u of owned) {
      if (u.category === 'server_rack') {
        const g = createServerRack(rackIdx++);
        g.position.set(u.voxelPos.x, u.voxelPos.y, u.voxelPos.z);
        this.applyShadows(g, true, true);
        this.scene.add(g);
        this.racks.push({
          group: g,
          onColor: new THREE.Color(g.userData.ledOnColor),
          offColor: new THREE.Color(g.userData.ledOffColor),
          smokeAcc: 0,
        });
      } else if (u.category === 'comfort' && (u.id.includes('coffee') || u.id.includes('espresso'))) {
        const g = createCoffeeMachine();
        g.position.set(u.voxelPos.x, u.voxelPos.y, u.voxelPos.z);
        this.applyShadows(g, true, true);
        this.scene.add(g);
        this.coffees.push(g);
      } else {
        let type: DecorPropType;
        if (u.category === 'comfort') type = 'beanbag';
        else if (u.id.includes('neon')) type = 'neon_sign';
        else if (u.id.includes('trophy')) type = 'trophy';
        else if (u.id.includes('poster') || u.voxelPos.y > 1.2) type = 'poster';
        else type = 'trophy';
        const g = createDecorProp(type);
        if (type === 'poster' || type === 'neon_sign') {
          g.position.set(u.voxelPos.x, u.voxelPos.y, -this.roomD / 2 + 0.01);
        } else if (type === 'trophy' && u.voxelPos.y > 0) {
          const tx = u.voxelPos.x === 0 ? -1.6 : u.voxelPos.x;
          g.position.set(tx, 0, -this.roomD / 2 + 0.55);
        } else {
          g.position.set(u.voxelPos.x, u.voxelPos.y, u.voxelPos.z);
        }
        this.applyShadows(g, type === 'beanbag' || type === 'trophy', true);
        this.scene.add(g);
        this.decor.push({ group: g, baseGlow: g.userData.glowMaterial ? g.userData.glowMaterial.color.clone() : null });
      }
    }
  }

  private syncWorkers(): void {
    const seen = new Set<string>();
    for (const w of this.sim.state.workers) {
      seen.add(w.id);
      let e = this.workers.get(w.id);
      if (e && (e.roleId !== w.roleId || e.slot !== w.deskSlotId)) {
        this.disposeWorker(e);
        this.workers.delete(w.id);
        e = undefined;
      }
      if (!e) {
        const desk = this.desks.get(w.deskSlotId);
        if (!desk) continue;
        const g = createVoxelWorker(w.roleId, w.id);
        g.position.set(0, 0.1, 0.15);
        this.applyShadows(g, true, true);
        desk.group.userData.seatAnchor.add(g);
        e = {
          group: g, roleId: w.roleId, slot: w.deskSlotId, state: w.state,
          phase: rnd(0, 6.28), sparkAcc: 0, restore: null, clones: [], flashK: -1,
        };
        this.workers.set(w.id, e);
        this.onWorkerState(e, true);
      } else if (e.state !== w.state) {
        e.state = w.state;
        this.onWorkerState(e, false);
      }
    }
    for (const [id, e] of this.workers) {
      if (!seen.has(id)) {
        this.disposeWorker(e);
        this.workers.delete(id);
      }
    }
  }

  private onWorkerState(e: WorkerEntry, _initial: boolean): void {
    this.endBurnoutTint(e);
    const c =
      e.state === 'slacking' ? WORKER_STATUS_COLORS.slacking
        : e.state === 'burnout' ? WORKER_STATUS_COLORS.burnout
          : e.state === 'boosted' ? '#f97316'
            : WORKER_STATUS_COLORS.working;
    setWorkerStatusColor(e.group, c);
    if (e.state === 'burnout') this.beginBurnoutTint(e);
  }

  private beginBurnoutTint(e: WorkerEntry): void {
    e.restore = [];
    e.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o === e.group.userData.statusMesh || o.userData?.isHitbox) return;
      const orig = o.material;
      const list = Array.isArray(orig) ? orig : [orig];
      if (!list.every((m) => m instanceof THREE.MeshLambertMaterial)) return;
      const cloned = list.map((m) => (m as THREE.MeshLambertMaterial).clone());
      e.clones.push(...cloned);
      e.restore?.push({ mesh: o, original: orig });
      o.material = Array.isArray(orig) ? cloned : (cloned[0] as THREE.MeshLambertMaterial);
    });
    e.flashK = -1;
  }

  private endBurnoutTint(e: WorkerEntry): void {
    if (e.restore) {
      for (const r of e.restore) r.mesh.material = r.original;
      e.restore = null;
    }
    for (const m of e.clones) m.dispose();
    e.clones = [];
  }

  private disposeWorker(e: WorkerEntry): void {
    this.endBurnoutTint(e);
    disposeGroup(e.group);
  }

  private syncBugs(): void {
    const seen = new Set<string>();
    for (const b of this.sim.state.bugs) {
      seen.add(b.id);
      if (!this.bugs.has(b.id)) {
        const g = createVoxelBug(b.id);
        g.position.set(b.x, 0.05, b.z);
        this.applyShadows(g, true, false);
        this.scene.add(g);
        this.bugs.set(b.id, { group: g, x: b.x, z: b.z, heading: rnd(0, 6.28), phase: rnd(0, 6.28) });
      }
    }
    for (const [id, e] of this.bugs) {
      if (!seen.has(id)) {
        this.burst(e.x, 0.2, e.z, 16, SQUASH_COLORS, 2.6, 2.4, 0.7, 0.07, 9);
        disposeGroup(e.group);
        this.bugs.delete(id);
      }
    }
  }

  private removeDrone(): void {
    if (this.drone) {
      disposeGroup(this.drone.group);
      this.drone = null;
    }
  }

  // --------------------------------------------------------------------------
  // main loop
  // --------------------------------------------------------------------------

  private readonly frame = (now: number): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, Math.max(0, (now - this.lastNow) / 1000));
    this.lastNow = now;
    this.time += dt;

    if (this.driveSim) this.sim.tick(dt);
    this.syncAcc += dt;
    if (this.syncAcc >= SYNC_INTERVAL_SEC) {
      this.syncAcc = 0;
      const events = this.sim.flushEvents();
      if (events.length > 0 && this.onSimEvents) this.onSimEvents(events);
      this.syncWithSimulation();
    }

    this.updateCameraShake(dt);
    this.updateDayNight(dt);
    this.animate(dt);
    this.particles.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private updateCameraShake(dt: number): void {
    if (this.shakeTime <= 0) {
      if (this.shakeOffX !== 0 || this.shakeOffY !== 0) {
        this.shakeOffX = 0;
        this.shakeOffY = 0;
        this.updateCamera();
      }
      return;
    }
    this.shakeTime = Math.max(0, this.shakeTime - dt);
    const ratio = this.shakeDuration > 0 ? this.shakeTime / this.shakeDuration : 0;
    const amp = this.shakeIntensity * ratio;
    this.shakeOffX = (Math.random() * 2 - 1) * amp;
    this.shakeOffY = (Math.random() * 2 - 1) * amp;
    if (this.shakeTime === 0) {
      this.shakeIntensity = 0;
      this.shakeOffX = 0;
      this.shakeOffY = 0;
    }
    this.updateCamera();
  }

  // --------------------------------------------------------------------------
  // day / night
  // --------------------------------------------------------------------------

  private updateDayNight(dt: number): void {
    this.dayClock += dt;
    const t01 = (this.dayClock / DAY_LENGTH_SEC + 0.1) % 1;
    const raw = 0.5 + 0.8 * Math.sin(t01 * Math.PI * 2);
    const d = smooth(raw);
    this.daylight = d;
    const dusk = clamp(1 - Math.abs(d - 0.5) * 2, 0, 1);

    const theme = this.getOfficeTheme();
    const sky = this.scene.background as THREE.Color;
    sky.copy(theme.skyNight).lerp(theme.skyDay, d).lerp(theme.skyDusk, dusk * 0.25);
    this.sun.color.copy(theme.sunNight).lerp(theme.sunDay, d).lerp(theme.sunDusk, dusk * 0.6);
    this.sun.intensity = (0.25 + 1.75 * d) * theme.sunScale;
    this.hemi.intensity = 0.42 + 0.5 * d;
    this.lamp.intensity = (1 - d) * theme.lampMult;

    const az = 0.5 + 0.35 * Math.sin(t01 * Math.PI * 2);
    this.sun.position.set(Math.cos(az) * 14, 6 + 8 * d, Math.sin(az) * 14);
    this.sun.target.position.set(0, 0, 0);

    const key = Math.round(d * 50);
    if (key !== this.lastDaylightKey && this.room) {
      this.lastDaylightKey = key;
      setRoomDaylight(this.room, d, theme.skyDay, theme.skyNight);
    }
    const night = 1 - d;
    for (const dec of this.decor) {
      const gm = dec.group.userData.glowMaterial;
      if (gm && dec.baseGlow) gm.color.copy(dec.baseGlow).multiplyScalar(0.55 + 0.45 * night);
    }
  }

  // --------------------------------------------------------------------------
  // animation
  // --------------------------------------------------------------------------

  private animate(dt: number): void {
    const t = this.time;
    const night = 1 - this.daylight;

    // player desk / laptop
    const pd = this.playerDesk;
    if (pd) {
      if (this.laptopKick >= 0) {
        this.laptopKick += dt;
        const k = this.laptopKick;
        const s = 1 + 0.18 * Math.exp(-10 * k) * Math.cos(26 * k);
        pd.userData.laptopGroup.scale.setScalar(s);
        if (k > 0.8) {
          this.laptopKick = -1;
          pd.userData.laptopGroup.scale.setScalar(1);
        }
      }
      this.laptopActivity = Math.max(0, this.laptopActivity - dt);
      const rate = this.laptopActivity > 0 ? 14 : 3;
      const scroll = Math.floor(t * rate) & 15;
      const showBeacon = this.sim.state.stats.totalClicks < 3;
      const baseGlow = 0.5 + 0.5 * night;
      const pulseGlow = showBeacon ? 0.35 * (0.5 + 0.5 * Math.sin(t * 7)) : 0;
      const glow = Math.round((baseGlow + pulseGlow) * 20) / 20;
      setScreenState(pd.userData.screenMesh, this.modelTint, scroll, glow);

      const beacon = pd.userData.beaconMesh;
      beacon.visible = showBeacon;
      if (showBeacon) {
        beacon.position.y = 1.52 + Math.sin(t * 5.2) * 0.12;
        beacon.rotation.y = t * 3.0;
        const bs = 0.92 + Math.sin(t * 6.5) * 0.18;
        beacon.scale.setScalar(bs);
        pd.userData.beaconMaterial.opacity = 0.65 + 0.3 * Math.sin(t * 6.5);
      }
    }

    // workers
    for (const d of this.desks.values()) d.mode = 'idle';
    for (const e of this.workers.values()) {
      const desk = this.desks.get(e.slot);
      if (desk) desk.mode = e.state;
      this.animateWorker(e, t, dt);
    }

    // desk screens
    for (const d of this.desks.values()) {
      const burn = d.mode === 'burnout';
      const tint = burn ? '#ef4444' : this.modelTint;
      const active = d.mode === 'coding' || d.mode === 'boosted';
      const scroll = active ? Math.floor(t * (d.mode === 'boosted' ? 16 : 7) + d.slot.index * 3) & 15 : 0;
      let base = d.mode === 'idle' ? 0.15 : d.mode === 'slacking' ? 0.3 : active ? 0.8 : 0.5;
      if (burn && Math.floor(t * 4) % 2 === 0) base = 0.15;
      const glow = Math.round(base * (0.7 + 0.5 * night) * 20) / 20;
      if (tint !== d.lastTint || scroll !== d.lastScroll || glow !== d.lastGlow) {
        d.lastTint = tint;
        d.lastScroll = scroll;
        d.lastGlow = glow;
        setScreenState(d.group.userData.screenMesh, tint, scroll, glow);
      }
    }

    this.animateServers(t, dt);
    this.animateCoffees(t);
    this.animateBugs(t, dt);
    this.animateDrone(t, dt);
  }

  private animateCoffees(t: number): void {
    for (let c = 0; c < this.coffees.length; c++) {
      const coffee = this.coffees[c] as VoxelGroup<CoffeeMachineUserData>;
      const steam = coffee.userData.steamMeshes;
      for (let i = 0; i < steam.length; i++) {
        const puff = steam[i] as THREE.Mesh;
        const cycle = (t * 0.9 + i * 0.33 + c * 0.5) % 1;
        puff.position.y = 1.28 + cycle * 0.36;
        puff.position.x = Math.sin(t * 2.5 + i * 2) * 0.03;
        const s = 0.6 + (1 - Math.abs(cycle - 0.5) * 2) * 0.6;
        puff.scale.setScalar(s);
      }
      coffee.userData.steamMaterial.opacity = 0.35 + 0.2 * Math.sin(t * 2 + c);
    }
  }

  private animateWorker(e: WorkerEntry, t: number, dt: number): void {
    const g = e.group;
    const u = g.userData;
    const ph = e.phase;
    g.position.y = 0.1;
    g.rotation.set(0, 0, 0);
    u.headGroup.rotation.set(0, 0, 0);

    switch (e.state) {
      case 'coding': {
        const f = Math.sin(t * 26 + ph);
        u.leftArmGroup.rotation.x = -1.15 + f * 0.14;
        u.rightArmGroup.rotation.x = -1.15 - f * 0.14;
        u.headGroup.rotation.x = 0.1 + Math.sin(t * 3 + ph) * 0.03;
        break;
      }
      case 'slacking': {
        g.rotation.x = -0.22;
        u.headGroup.rotation.x = -0.35;
        u.headGroup.rotation.z = Math.sin(t * 2 + ph) * 0.18;
        u.leftArmGroup.rotation.x = -0.25;
        u.rightArmGroup.rotation.x = e.group.userData.role === 'junior' ? -0.9 : -0.25; // some hold a phone
        break;
      }
      case 'boosted': {
        const p = (t * 2.2 + ph) % 1;
        g.position.y = 0.1 + 0.6 * 4 * p * (1 - p);
        const f = Math.sin(t * 50 + ph);
        u.leftArmGroup.rotation.x = -1.3 + f * 0.35;
        u.rightArmGroup.rotation.x = -1.3 - f * 0.35;
        u.headGroup.rotation.x = 0.05;
        e.sparkAcc += dt * 28;
        if (e.sparkAcc >= 1) {
          g.getWorldPosition(this.tmpV);
          const wx = this.tmpV.x;
          const wy = this.tmpV.y + 1.0;
          const wz = this.tmpV.z;
          while (e.sparkAcc >= 1) {
            e.sparkAcc -= 1;
            this.particles.emit(
              wx + rnd(-0.2, 0.2), wy, wz + rnd(-0.2, 0.2),
              rnd(-1.2, 1.2), rnd(1.5, 3), rnd(-1.2, 1.2),
              rnd(0.35, 0.6), rnd(0.04, 0.07), 6, pickColor(SPARK_COLORS),
            );
          }
        }
        break;
      }
      case 'burnout': {
        g.rotation.x = 0.16;
        u.headGroup.rotation.x = 0.75;
        u.leftArmGroup.rotation.x = -0.12;
        u.rightArmGroup.rotation.x = -0.12;
        const k = Math.floor(t * 5) % 2;
        if (k !== e.flashK) {
          e.flashK = k;
          const col = k === 0 ? BURNOUT_RED : BURNOUT_GRAY;
          for (const m of e.clones) {
            m.emissive.copy(col);
            m.emissiveIntensity = 0.55;
          }
        }
        break;
      }
    }

    const sm = u.statusMesh;
    sm.position.y = 1.5 + Math.sin(t * 3 + ph) * 0.04;
    sm.rotation.y = t * 1.5;
  }

  private animateServers(t: number, dt: number): void {
    const alarmTarget = this.prodDown ? 1 : 0;
    this.alarmLevel += (alarmTarget - this.alarmLevel) * Math.min(1, dt * 6);
    const blinkRed = Math.sin(t * 8) > 0;

    for (let r = 0; r < this.racks.length; r++) {
      const rack = this.racks[r] as RackEntry;
      const mats = rack.group.userData.ledMaterials;
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i] as THREE.MeshBasicMaterial;
        if (this.prodDown) {
          m.color.copy(blinkRed || i % 2 === 0 ? ALARM_LED : LED_DARK_RED);
        } else {
          const on = Math.sin(t * (3 + (i % 3)) + i * 1.9 + r * 2.3) > 0.1;
          m.color.copy(on ? rack.onColor : rack.offColor);
        }
      }
      if (this.prodDown) {
        rack.smokeAcc += dt * 9;
        while (rack.smokeAcc >= 1) {
          rack.smokeAcc -= 1;
          const p = rack.group.position;
          this.particles.emit(
            p.x + rnd(-0.3, 0.3), 2.1, p.z + rnd(-0.3, 0.3),
            rnd(-0.15, 0.15), rnd(0.7, 1.2), rnd(-0.15, 0.15),
            rnd(1.6, 2.4), rnd(0.18, 0.3), -0.05, pickColor(SMOKE_COLORS),
          );
        }
      }
    }
    if (this.prodDown && this.racks.length === 0) {
      this.fallbackSmokeAcc += dt * 9;
      while (this.fallbackSmokeAcc >= 1) {
        this.fallbackSmokeAcc -= 1;
        this.particles.emit(
          -this.roomW / 2 + 1 + rnd(-0.3, 0.3), 1.2, -this.roomD / 2 + 1 + rnd(-0.3, 0.3),
          rnd(-0.15, 0.15), rnd(0.7, 1.2), rnd(-0.15, 0.15),
          rnd(1.6, 2.4), rnd(0.18, 0.3), -0.05, pickColor(SMOKE_COLORS),
        );
      }
    }

    const first = this.racks[0];
    if (first) this.alarm.position.set(first.group.position.x, 1.6, first.group.position.z + 1.2);
    else this.alarm.position.set(-this.roomW / 2 + 1.5, 1.6, -this.roomD / 2 + 1.5);
    this.alarm.intensity = this.alarmLevel * (14 + Math.sin(t * 10) * 7);
  }

  private animateBugs(t: number, dt: number): void {
    if (this.bugs.size === 0) return;
    const half = this.roomW / 2 - 0.4;
    const halfD = this.roomD / 2 - 0.4;
    this.bugTargetMap.clear();
    for (const b of this.sim.state.bugs) this.bugTargetMap.set(b.id, b);
    for (const [id, e] of this.bugs) {
      const s = this.bugTargetMap.get(id);
      if (!s) continue;
      const tx = clamp(s.x + Math.sin(t * 0.7 + e.phase) * 0.6, -half, half);
      const tz = clamp(s.z + Math.cos(t * 0.9 + e.phase * 1.3) * 0.6, -halfD, halfD);
      const k = Math.min(1, dt * 4);
      const dx = (tx - e.x) * k;
      const dz = (tz - e.z) * k;
      e.x += dx;
      e.z += dz;
      if (dx * dx + dz * dz > 1e-8) {
        const want = Math.atan2(dx, dz);
        let diff = want - e.heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        e.heading += diff * Math.min(1, dt * 8);
      }
      const g = e.group;
      g.position.set(e.x, 0.02, e.z);
      g.rotation.y = e.heading + Math.sin(t * 6 + e.phase) * 0.15;
      g.rotation.z = Math.sin(t * 14 + e.phase) * 0.08;
      const legs = g.userData.legMeshes;
      for (let i = 0; i < legs.length; i++) {
        (legs[i] as THREE.Mesh).rotation.y = Math.sin(t * 22 + i * 1.3 + e.phase) * 0.4;
      }
    }
  }

  private animateDrone(t: number, dt: number): void {
    const d = this.drone;
    if (!d) return;
    d.age += dt;
    const grow = smooth(d.age / 0.6);
    d.group.scale.setScalar(Math.max(0.01, grow));
    const R = Math.max(2.5, Math.min(this.roomW, this.roomD) * 0.32);
    const a = t * 0.7;
    d.group.position.set(Math.cos(a) * R, 4.2 + Math.sin(t * 2) * 0.15, Math.sin(a) * R);
    d.group.rotation.y = -a;
    d.group.rotation.z = Math.sin(t * 1.5) * 0.06;
    const u = d.group.userData;
    for (let i = 0; i < u.rotorMeshes.length; i++) (u.rotorMeshes[i] as THREE.Mesh).rotation.y = t * 40;
    u.lampMaterial.color.set(Math.floor(t * 3) % 2 === 0 ? '#ef4444' : '#450a0a');
  }

  // --------------------------------------------------------------------------
  // effects
  // --------------------------------------------------------------------------

  private burst(
    x: number, y: number, z: number, count: number,
    palette: readonly THREE.Color[], speed: number, up: number,
    life: number, size: number, grav: number,
  ): void {
    for (let i = 0; i < count; i++) {
      this.particles.emit(
        x, y, z,
        rnd(-speed, speed), rnd(up * 0.4, up), rnd(-speed, speed),
        life * rnd(0.7, 1.1), size * rnd(0.7, 1.3), grav, pickColor(palette),
      );
    }
  }

  private kickLaptop(): void {
    const pd = this.playerDesk;
    if (!pd) return;
    this.laptopKick = 0;
    this.laptopActivity = 0.6;
    pd.userData.lidGroup.getWorldPosition(this.tmpV);
    const { x, y, z } = this.tmpV;
    for (let i = 0; i < 10; i++) {
      this.particles.emit(
        x + rnd(-0.15, 0.15), y + 0.2, z + rnd(-0.05, 0.1),
        rnd(-0.9, 0.9), rnd(2.2, 3.6), rnd(0.2, 1.3),
        rnd(0.7, 1.1), rnd(0.05, 0.1), 9, pickColor(TOKEN_COLORS),
      );
    }
  }

  // --------------------------------------------------------------------------
  // camera
  // --------------------------------------------------------------------------

  private resize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.viewW = w;
    this.viewH = h;
    const dpr = window.devicePixelRatio || 1;
    this.renderer.setPixelRatio(Math.min(dpr, this.isMobile ? 1.5 : 2));
    this.renderer.setSize(w, h, false);
    this.updateCamera();
  }

  private updateCamera(): void {
    const yaw = BASE_YAW + this.yawOff;
    const pitch = BASE_PITCH + this.pitchOff;
    const cam = this.camera;
    const hw = this.roomW / 2 + 0.35;
    const hd = this.roomD / 2 + 0.35;
    const minY = -0.15;
    const maxY = this.roomH + 0.65;
    const baseY = (minY + maxY) / 2;
    const cp = Math.cos(pitch);
    const sx = this.panX + this.shakeOffX;
    const sy = baseY + this.shakeOffY;
    const sz = this.panZ - this.shakeOffX * 0.5;
    cam.position.set(
      sx + Math.sin(yaw) * cp * CAMERA_DIST,
      sy + Math.sin(pitch) * CAMERA_DIST,
      sz + Math.cos(yaw) * cp * CAMERA_DIST,
    );
    cam.lookAt(sx, sy, sz);
    cam.updateMatrixWorld();
    this.tmpRight.setFromMatrixColumn(cam.matrixWorld, 0);
    this.tmpUp.setFromMatrixColumn(cam.matrixWorld, 1);

    // fit the whole room (8 corners) into the view for the current angles
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (let i = 0; i < 8; i++) {
      const cx = i & 1 ? hw : -hw;
      const cz = i & 2 ? hd : -hd;
      const cy = (i & 4 ? maxY : minY) - baseY;
      const u = cx * this.tmpRight.x + cy * this.tmpRight.y + cz * this.tmpRight.z;
      const v = cx * this.tmpUp.x + cy * this.tmpUp.y + cz * this.tmpUp.z;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    const aspect = this.viewW / this.viewH;
    const pad = 1.06;
    const halfH = Math.max((maxV - minV) / 2, (maxU - minU) / 2 / aspect) * pad;
    const halfW = halfH * aspect;
    cam.left = -halfW;
    cam.right = halfW;
    cam.top = halfH;
    cam.bottom = -halfH;
    cam.zoom = this.userZoom;
    cam.updateProjectionMatrix();

    const sinP = Math.max(0.3, Math.sin(pitch));
    this.unitsPerPx = (2 * halfH) / this.userZoom / this.viewH;
    this.groundScale = 1 / sinP;
  }

  private unitsPerPx = 0.01;
  private groundScale = 1.7;

  private panBy(dx: number, dy: number): void {
    const yaw = BASE_YAW + this.yawOff;
    this.tmpFwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    const k = this.unitsPerPx;
    this.panX += -this.tmpRight.x * dx * k + this.tmpFwd.x * dy * k * this.groundScale;
    this.panZ += -this.tmpRight.z * dx * k + this.tmpFwd.z * dy * k * this.groundScale;
    this.panX = clamp(this.panX, -this.roomW / 2, this.roomW / 2);
    this.panZ = clamp(this.panZ, -this.roomD / 2, this.roomD / 2);
    this.updateCamera();
  }

  private zoomTo(z: number): void {
    this.userZoom = clamp(z, MIN_ZOOM, MAX_ZOOM);
    this.updateCamera();
  }

  // --------------------------------------------------------------------------
  // input
  // --------------------------------------------------------------------------

  private readonly onContextMenu = (e: Event): void => e.preventDefault();

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.zoomTo(this.userZoom * Math.exp(-e.deltaY * 0.0012));
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without an active pointer
    }
    this.pointers.set(e.pointerId, {
      x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY,
      button: e.button, mouse: e.pointerType === 'mouse',
    });
    if (this.pointers.size === 1) {
      this.dragging = false;
      this.multiTouch = false;
    } else if (this.pointers.size === 2) {
      this.multiTouch = true;
      this.dragging = true;
      this.pinchDist = this.currentPinchDist();
      this.pinchZoom = this.userZoom;
    }
  };

  private currentPinchDist(): number {
    const it = this.pointers.values();
    const a = it.next().value as PointerInfo | undefined;
    const b = it.next().value as PointerInfo | undefined;
    if (!a || !b) return 1;
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  }

  private readonly onPointerMove = (e: PointerEvent): void => {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;

    if (this.pointers.size >= 2) {
      const dist = this.currentPinchDist();
      this.zoomTo(this.pinchZoom * (dist / this.pinchDist));
      // two-finger pan: average of finger motion
      this.panBy(dx / 2, dy / 2);
      return;
    }

    if (!this.dragging) {
      if (Math.hypot(e.clientX - p.startX, e.clientY - p.startY) < CLICK_DRAG_THRESHOLD_PX) return;
      this.dragging = true;
      return;
    }
    if (p.mouse && p.button === 2) {
      this.yawOff = clamp(this.yawOff - dx * 0.004, -YAW_LIMIT, YAW_LIMIT);
      this.pitchOff = clamp(this.pitchOff + dy * 0.002, -PITCH_LIMIT, PITCH_LIMIT);
      this.updateCamera();
    } else {
      this.panBy(dx, dy);
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    const p = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
    if (!p) return;
    const wasClick = !this.dragging && !this.multiTouch && p.button === 0 && this.pointers.size === 0;
    if (this.pointers.size === 0) {
      this.dragging = false;
      this.multiTouch = false;
    }
    if (wasClick) this.pick(e.clientX, e.clientY);
  };

  private readonly onPointerCancel = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 0) {
      this.dragging = false;
      this.multiTouch = false;
    }
  };

  private interactables(): THREE.Object3D[] {
    const list: THREE.Object3D[] = [];
    if (this.playerDesk) list.push(this.playerDesk);
    for (const d of this.desks.values()) list.push(d.group);
    for (const r of this.racks) list.push(r.group);
    for (const c of this.coffees) list.push(c);
    for (const d of this.decor) list.push(d.group);
    for (const b of this.bugs.values()) list.push(b.group);
    if (this.drone) list.push(this.drone.group);
    return list;
  }

  private pick(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    this.ndc.set((px / rect.width) * 2 - 1, -(py / rect.height) * 2 + 1);
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactables(), true);

    let info: SceneInteraction | null = null;
    let bestPriority = -1;
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      let candidate: SceneInteraction | null = null;
      while (o) {
        const u = o.userData as Partial<VoxelUserData>;
        if (u.interactType && u.interactType !== 'none' && u.entityId !== undefined) {
          candidate = { interactType: u.interactType, entityId: u.entityId };
          break;
        }
        o = o.parent;
      }
      if (!candidate) continue;
      const prio = PICK_PRIORITY[candidate.interactType];
      if (prio > bestPriority) {
        bestPriority = prio;
        info = candidate;
      }
    }

    // forgiving tap target for tiny bugs
    if (!info || info.interactType === 'desk' || info.interactType === 'decor') {
      let best = 36;
      for (const [id, b] of this.bugs) {
        const s = this.projectToScreen({ x: b.x, y: 0.15, z: b.z });
        const d = Math.hypot(s.x - px, s.y - py);
        if (d < best) {
          best = d;
          info = { interactType: 'bug', entityId: id };
        }
      }
    }
    if (!info) return;
    if (info.interactType === 'laptop') this.kickLaptop();
    this.onInteract?.(info);
    this.syncWithSimulation();
  }
}
