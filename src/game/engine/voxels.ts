import * as THREE from 'three';
import { ACHIEVEMENTS } from '../config/achievements';
import type { OfficeConfig } from '../config/offices';
import type { WorkerRoleId } from '../config/workers';
import {
  WORKER_PALETTES,
  getCardboardBoxTexture,
  getDeskMetalTexture,
  getDeskWoodTexture,
  getFloorTexture,
  getScreenCodeTexture,
  getServerRackTexture,
  getWallTexture,
  getWindowTexture,
  getWorkerHairTexture,
  getWorkerHoodieTexture,
  getWorkerSkinTexture,
  type DeskWoodVariant,
  type ServerRackVariant,
  type WorkerPalette,
} from './textures';

// ============================================================================
// TYPES
// ============================================================================

export type InteractType =
  | 'laptop'
  | 'desk'
  | 'worker'
  | 'server'
  | 'coffee'
  | 'decor'
  | 'bug'
  | 'drone'
  | 'none';

export interface VoxelUserData {
  interactType: InteractType;
  entityId: string;
}

export type VoxelGroup<T extends VoxelUserData = VoxelUserData> = THREE.Group & { userData: T };

export interface PlayerDeskUserData extends VoxelUserData {
  interactType: 'laptop';
  laptopGroup: THREE.Group;
  lidGroup: THREE.Group;
  screenMesh: THREE.Mesh;
  screenMaterial: THREE.MeshLambertMaterial;
  beaconMesh: THREE.Mesh;
  beaconMaterial: THREE.MeshBasicMaterial;
  seatAnchor: THREE.Object3D;
}

export interface WorkerDeskUserData extends VoxelUserData {
  interactType: 'desk';
  slotId: number;
  screenMesh: THREE.Mesh;
  screenMaterial: THREE.MeshLambertMaterial;
  seatAnchor: THREE.Object3D;
}

export interface WorkerUserData extends VoxelUserData {
  interactType: 'worker';
  role: WorkerRoleId;
  headGroup: THREE.Group;
  leftArmGroup: THREE.Group;
  rightArmGroup: THREE.Group;
  bodyMesh: THREE.Mesh;
  statusMesh: THREE.Mesh;
  statusMaterial: THREE.MeshBasicMaterial;
  accessory: WorkerAccessory;
}

export interface ServerRackUserData extends VoxelUserData {
  interactType: 'server';
  index: number;
  variant: ServerRackVariant;
  ledMeshes: THREE.Mesh[];
  ledMaterials: THREE.MeshBasicMaterial[];
  ledOnColor: string;
  ledOffColor: string;
}

export interface CoffeeMachineUserData extends VoxelUserData {
  interactType: 'coffee';
  steamMeshes: THREE.Mesh[];
  steamMaterial: THREE.MeshBasicMaterial;
  mugMesh: THREE.Mesh;
}

export type DecorPropType = 'beanbag' | 'neon_sign' | 'poster' | 'trophy';

export interface DecorUserData extends VoxelUserData {
  interactType: 'decor';
  decorType: DecorPropType;
  glowMaterial: THREE.MeshBasicMaterial | null;
}

export interface BugUserData extends VoxelUserData {
  interactType: 'bug';
  bodyMesh: THREE.Mesh;
  legMeshes: THREE.Mesh[];
}

export interface DroneUserData extends VoxelUserData {
  interactType: 'drone';
  rotorMeshes: THREE.Mesh[];
  lampMesh: THREE.Mesh;
  lampMaterial: THREE.MeshBasicMaterial;
}

export interface TrophyShelfUserData extends VoxelUserData {
  interactType: 'none';
  unlockedCount: number;
}

export interface RoomBounds {
  readonly width: number;
  readonly depth: number;
  readonly height: number;
}

export interface RoomShellUserData extends VoxelUserData {
  interactType: 'none';
  officeId: number;
  floorMesh: THREE.InstancedMesh;
  wallMeshes: THREE.Mesh[];
  skyMesh: THREE.Mesh;
  skyMaterial: THREE.MeshBasicMaterial;
  windowGlassMaterial: THREE.MeshBasicMaterial;
  bounds: RoomBounds;
}

export type WorkerAccessory = 'cap' | 'headphones' | 'crab_badge' | 'glasses' | 'megaphone';

interface WorkerRoleStyle {
  readonly hoodie: string;
  readonly pants: string;
  readonly accessory: WorkerAccessory;
}

const WORKER_ROLE_STYLES: Readonly<Record<WorkerRoleId, WorkerRoleStyle>> = {
  junior: { hoodie: '#22c55e', pants: '#334155', accessory: 'cap' },
  senior_cursor: { hoodie: '#6366f1', pants: '#1e293b', accessory: 'headphones' },
  rust_rewriter: { hoodie: '#f97316', pants: '#292524', accessory: 'crab_badge' },
  qa_architect: { hoodie: '#14b8a6', pants: '#1e3a8a', accessory: 'glasses' },
  teamlead_megaphone: { hoodie: '#e11d48', pants: '#111827', accessory: 'megaphone' },
};

export const DEFAULT_LLM_TINT = '#22c55e';
export const WORKER_STATUS_COLORS = {
  working: '#22c55e',
  slacking: '#facc15',
  burnout: '#ef4444',
  idle: '#94a3b8',
} as const;

const SKY_DAY_COLOR = '#7dd3fc';
const SKY_NIGHT_COLOR = '#0b1026';

// ============================================================================
// SHARED RESOURCE CACHES (never disposed by disposeGroup)
// ============================================================================

const sharedGeometries = new Map<string, THREE.BoxGeometry>();
const sharedGeometrySet = new Set<THREE.BufferGeometry>();
const sharedMaterials = new Map<string, THREE.Material>();
const sharedMaterialSet = new Set<THREE.Material>();

function boxGeo(w: number, h: number, d: number): THREE.BoxGeometry {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}`;
  const existing = sharedGeometries.get(key);
  if (existing) {
    return existing;
  }
  const geo = new THREE.BoxGeometry(w, h, d);
  sharedGeometries.set(key, geo);
  sharedGeometrySet.add(geo);
  return geo;
}

function sharedMaterial<T extends THREE.Material>(key: string, factory: () => T): T {
  const existing = sharedMaterials.get(key);
  if (existing) {
    return existing as T;
  }
  const mat = factory();
  sharedMaterials.set(key, mat);
  sharedMaterialSet.add(mat);
  return mat;
}

function colorMat(color: string, emissive?: string, emissiveIntensity = 0.4): THREE.MeshLambertMaterial {
  return sharedMaterial(`lambert:${color}:${emissive ?? '-'}:${emissiveIntensity}`, () => {
    const mat = new THREE.MeshLambertMaterial({ color });
    if (emissive) {
      mat.emissive.set(emissive);
      mat.emissiveIntensity = emissiveIntensity;
    }
    return mat;
  });
}

function texMat(texture: THREE.Texture, color = '#ffffff'): THREE.MeshLambertMaterial {
  return sharedMaterial(
    `lambert_tex:${texture.uuid}:${color}`,
    () => new THREE.MeshLambertMaterial({ color, map: texture }),
  );
}

function basicMat(color: string): THREE.MeshBasicMaterial {
  return sharedMaterial(`basic:${color}`, () => new THREE.MeshBasicMaterial({ color }));
}

function hitboxMat(): THREE.MeshBasicMaterial {
  return sharedMaterial(
    'hitbox:transparent',
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
  );
}

function addHitbox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(boxGeo(w, h, d), hitboxMat());
  mesh.name = 'hitbox';
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.userData = { isHitbox: true };
  parent.add(mesh);
  return mesh;
}

type FaceKey = 'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz';

/** BoxGeometry material order: +x, -x, +y, -y, +z, -z */
function faceMats(
  base: THREE.Material,
  overrides: Partial<Record<FaceKey, THREE.Material>>,
): THREE.Material[] {
  return [
    overrides.px ?? base,
    overrides.nx ?? base,
    overrides.py ?? base,
    overrides.ny ?? base,
    overrides.pz ?? base,
    overrides.nz ?? base,
  ];
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  material: THREE.Material | THREE.Material[],
  x = 0,
  y = 0,
  z = 0,
  name?: string,
): THREE.Mesh {
  const mesh = new THREE.Mesh(boxGeo(w, h, d), material);
  mesh.position.set(x, y, z);
  if (name) {
    mesh.name = name;
  }
  parent.add(mesh);
  return mesh;
}

/** Non-shared box whose UVs are scaled so pixel textures tile instead of stretching. */
function addTiledBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  uvScaleU: number,
  uvScaleV: number,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * uvScaleU, uv.getY(i) * uvScaleV);
  }
  uv.needsUpdate = true;
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function makeGroup<T extends VoxelUserData>(name: string, userData: T): VoxelGroup<T> {
  const group = new THREE.Group() as VoxelGroup<T>;
  group.name = name;
  group.userData = userData;
  return group;
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ============================================================================
// SCREENS
// ============================================================================

function createScreenMaterial(tint: string, scrollRow = 0): THREE.MeshLambertMaterial {
  const tex = getScreenCodeTexture(tint, scrollRow);
  return new THREE.MeshLambertMaterial({
    color: 0xffffff,
    map: tex,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 0.85,
  });
}

/**
 * Swaps the screen to the cached code texture for `tint`/`scrollRow` and sets glow.
 * Cheap: no allocations after the first 16 frames per tint.
 */
export function setScreenState(
  screenMesh: THREE.Mesh,
  tint: string,
  scrollRow = 0,
  glow = 0.85,
): void {
  const mat = screenMesh.material;
  if (Array.isArray(mat) || !(mat instanceof THREE.MeshLambertMaterial)) {
    return;
  }
  const tex = getScreenCodeTexture(tint, scrollRow);
  if (mat.map !== tex) {
    mat.map = tex;
    mat.emissiveMap = tex;
  }
  mat.emissiveIntensity = glow;
}

// ============================================================================
// FURNITURE HELPERS
// ============================================================================

function buildDeskFrame(
  parent: THREE.Object3D,
  width: number,
  depth: number,
  wood: DeskWoodVariant,
): number {
  const topY = 0.76;
  const topThickness = 0.08;
  const woodMat = texMat(getDeskWoodTexture(wood));
  const metalMat = texMat(getDeskMetalTexture('steel'));

  addBox(parent, width, topThickness, depth, woodMat, 0, topY, 0, 'deskTop');

  const legH = topY - topThickness / 2;
  const lx = width / 2 - 0.08;
  const lz = depth / 2 - 0.08;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(parent, 0.08, legH, 0.08, metalMat, sx * lx, legH / 2, sz * lz);
    }
  }
  // Modesty panel at the back (-z side faces away from the sitter)
  addBox(parent, width - 0.2, 0.3, 0.03, metalMat, 0, topY - 0.25, -lz);

  return topY + topThickness / 2;
}

function buildChair(parent: THREE.Object3D, x: number, z: number, fabricColor: string): THREE.Group {
  const chair = new THREE.Group();
  chair.name = 'chair';
  chair.position.set(x, 0, z);

  const fabric = colorMat(fabricColor);
  const frame = colorMat('#1f2937');

  addBox(chair, 0.5, 0.08, 0.5, fabric, 0, 0.46, 0);
  addBox(chair, 0.5, 0.55, 0.08, fabric, 0, 0.78, 0.22);
  addBox(chair, 0.06, 0.4, 0.06, frame, 0, 0.23, 0);
  addBox(chair, 0.56, 0.04, 0.08, frame, 0, 0.03, 0);
  addBox(chair, 0.08, 0.04, 0.56, frame, 0, 0.03, 0);

  parent.add(chair);
  return chair;
}

function createSeatAnchor(parent: THREE.Object3D, x: number, z: number): THREE.Object3D {
  const anchor = new THREE.Object3D();
  anchor.name = 'seatAnchor';
  anchor.position.set(x, 0, z);
  anchor.rotation.y = Math.PI; // worker faces -z (towards the screen)
  parent.add(anchor);
  return anchor;
}

function buildCardboardBox(parent: THREE.Object3D, size: number, x: number, y: number, z: number, rotY = 0): THREE.Mesh {
  const side = texMat(getCardboardBoxTexture('side'));
  const top = texMat(getCardboardBoxTexture('top'));
  const mesh = addBox(parent, size, size, size, faceMats(side, { py: top, ny: top }), x, y + size / 2, z);
  mesh.rotation.y = rotY;
  return mesh;
}

// ============================================================================
// 1. PLAYER DESK
// ============================================================================

export function createPlayerDesk(llmTint = DEFAULT_LLM_TINT): VoxelGroup<PlayerDeskUserData> {
  const root = new THREE.Group();
  const deskSurface = buildDeskFrame(root, 1.6, 0.8, 'oak');

  // Laptop
  const laptopGroup = new THREE.Group();
  laptopGroup.name = 'laptop';
  laptopGroup.position.set(0, deskSurface, -0.05);
  root.add(laptopGroup);

  const shell = colorMat('#334155');
  const keysMat = colorMat('#1e293b');
  addBox(laptopGroup, 0.5, 0.03, 0.34, shell, 0, 0.015, 0);
  addBox(laptopGroup, 0.42, 0.006, 0.16, keysMat, 0, 0.032, -0.03);
  addBox(laptopGroup, 0.12, 0.006, 0.07, colorMat('#475569'), 0, 0.032, 0.11);

  const lidGroup = new THREE.Group();
  lidGroup.name = 'laptopLid';
  lidGroup.position.set(0, 0.03, -0.16);
  lidGroup.rotation.x = -0.22;
  laptopGroup.add(lidGroup);

  addBox(lidGroup, 0.5, 0.34, 0.02, shell, 0, 0.17, 0);

  const screenMaterial = createScreenMaterial(llmTint);
  const screenMesh = new THREE.Mesh(boxGeo(0.44, 0.28, 0.004), screenMaterial);
  screenMesh.name = 'screenMesh';
  screenMesh.position.set(0, 0.18, 0.012);
  lidGroup.add(screenMesh);

  // Mug & sticky note for coziness
  addBox(root, 0.08, 0.1, 0.08, colorMat('#f8fafc'), 0.5, deskSurface + 0.05, 0.1);
  addBox(root, 0.1, 0.005, 0.1, colorMat('#fde047'), -0.5, deskSurface + 0.003, 0.15);

  buildChair(root, 0, 0.75, '#475569');
  const seatAnchor = createSeatAnchor(root, 0, 0.75);

  // Moving-in cardboard boxes
  buildCardboardBox(root, 0.42, 1.08, 0, -0.1, 0.15);
  buildCardboardBox(root, 0.3, 1.1, 0.42, -0.12, -0.3);

  // Onboarding pulsing beacon above the laptop (visible for first 3 clicks)
  const beaconMaterial = new THREE.MeshBasicMaterial({
    color: '#facc15',
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const beaconMesh = new THREE.Mesh(boxGeo(0.24, 0.24, 0.24), beaconMaterial);
  beaconMesh.name = 'laptopBeacon';
  beaconMesh.position.set(0, deskSurface + 0.72, -0.05);
  beaconMesh.rotation.set(Math.PI / 4, 0, Math.PI / 4);
  root.add(beaconMesh);

  // Enlarged invisible hitbox (~x1.7-1.8) for easy mobile first-tap
  addHitbox(root, 1.15, 0.85, 0.85, 0, 0.98, -0.05);

  const group = makeGroup<PlayerDeskUserData>('playerDesk', {
    interactType: 'laptop',
    entityId: 'player_desk',
    laptopGroup,
    lidGroup,
    screenMesh,
    screenMaterial,
    beaconMesh,
    beaconMaterial,
    seatAnchor,
  });
  group.add(...root.children);
  return group;
}

// ============================================================================
// 2. WORKER DESK
// ============================================================================

export function createWorkerDesk(slotId: number, llmTint = DEFAULT_LLM_TINT): VoxelGroup<WorkerDeskUserData> {
  const root = new THREE.Group();
  const wood: DeskWoodVariant = slotId % 2 === 0 ? 'oak' : 'walnut';
  const deskSurface = buildDeskFrame(root, 1.4, 0.75, wood);

  // Monitor
  const monitorFrame = colorMat('#0f172a');
  addBox(root, 0.26, 0.02, 0.16, monitorFrame, 0, deskSurface + 0.01, -0.2);
  addBox(root, 0.05, 0.26, 0.05, monitorFrame, 0, deskSurface + 0.15, -0.24);
  addBox(root, 0.66, 0.4, 0.04, monitorFrame, 0, deskSurface + 0.42, -0.2);

  const screenMaterial = createScreenMaterial(llmTint, slotId);
  const screenMesh = new THREE.Mesh(boxGeo(0.6, 0.34, 0.004), screenMaterial);
  screenMesh.name = 'screenMesh';
  screenMesh.position.set(0, deskSurface + 0.42, -0.178);
  root.add(screenMesh);

  // Keyboard + mouse
  addBox(root, 0.46, 0.02, 0.15, colorMat('#cbd5e1'), 0, deskSurface + 0.01, 0.12);
  addBox(root, 0.42, 0.006, 0.1, colorMat('#64748b'), 0, deskSurface + 0.023, 0.12);
  addBox(root, 0.06, 0.025, 0.09, colorMat('#cbd5e1'), 0.36, deskSurface + 0.0125, 0.13);

  const chairColors = ['#334155', '#4c1d95', '#155e75', '#7c2d12'] as const;
  buildChair(root, 0, 0.7, chairColors[Math.abs(slotId) % chairColors.length] ?? '#334155');
  const seatAnchor = createSeatAnchor(root, 0, 0.7);

  const group = makeGroup<WorkerDeskUserData>(`workerDesk_${slotId}`, {
    interactType: 'desk',
    entityId: `desk_${slotId}`,
    slotId,
    screenMesh,
    screenMaterial,
    seatAnchor,
  });
  group.add(...root.children);
  return group;
}

// ============================================================================
// 3. VOXEL WORKER
// ============================================================================

function buildAccessory(
  accessory: WorkerAccessory,
  style: WorkerRoleStyle,
  headGroup: THREE.Group,
  bodyMesh: THREE.Mesh,
  rightArmGroup: THREE.Group,
): void {
  switch (accessory) {
    case 'cap': {
      const capMat = colorMat(style.hoodie);
      addBox(headGroup, 0.39, 0.09, 0.39, capMat, 0, 0.385, 0);
      addBox(headGroup, 0.3, 0.03, 0.16, colorMat('#15803d'), 0, 0.345, 0.26);
      break;
    }
    case 'headphones': {
      const dark = colorMat('#111827');
      const glow = basicMat('#a5b4fc');
      addBox(headGroup, 0.44, 0.05, 0.08, dark, 0, 0.4, 0);
      addBox(headGroup, 0.06, 0.16, 0.16, dark, -0.21, 0.2, 0);
      addBox(headGroup, 0.06, 0.16, 0.16, dark, 0.21, 0.2, 0);
      addBox(headGroup, 0.01, 0.05, 0.05, glow, -0.245, 0.2, 0);
      addBox(headGroup, 0.01, 0.05, 0.05, glow, 0.245, 0.2, 0);
      break;
    }
    case 'crab_badge': {
      // Little crab badge on the chest (rewrite-it-in-crab energy)
      const crab = colorMat('#ea580c', '#7c2d12', 0.3);
      const eye = basicMat('#f8fafc');
      const z = 0.135;
      const by = 0.06;
      addBox(bodyMesh, 0.12, 0.06, 0.02, crab, 0.08, by, z);
      addBox(bodyMesh, 0.03, 0.04, 0.02, crab, 0.01, by + 0.05, z);
      addBox(bodyMesh, 0.03, 0.04, 0.02, crab, 0.15, by + 0.05, z);
      addBox(bodyMesh, 0.02, 0.02, 0.02, eye, 0.06, by + 0.04, z + 0.005);
      addBox(bodyMesh, 0.02, 0.02, 0.02, eye, 0.1, by + 0.04, z + 0.005);
      addBox(bodyMesh, 0.16, 0.015, 0.02, crab, 0.08, by - 0.04, z);
      break;
    }
    case 'glasses': {
      const frame = colorMat('#0f172a');
      const lens = basicMat('#bae6fd');
      addBox(headGroup, 0.12, 0.08, 0.02, frame, -0.08, 0.19, 0.19);
      addBox(headGroup, 0.12, 0.08, 0.02, frame, 0.08, 0.19, 0.19);
      addBox(headGroup, 0.08, 0.05, 0.01, lens, -0.08, 0.19, 0.201);
      addBox(headGroup, 0.08, 0.05, 0.01, lens, 0.08, 0.19, 0.201);
      addBox(headGroup, 0.06, 0.02, 0.02, frame, 0, 0.2, 0.19);
      break;
    }
    case 'megaphone': {
      // Cubic megaphone held in the right hand, pointing forward (+z)
      const white = colorMat('#f8fafc');
      const red = colorMat('#dc2626');
      const mega = new THREE.Group();
      mega.name = 'megaphone';
      mega.position.set(0, -0.4, 0.08);
      rightArmGroup.add(mega);
      addBox(mega, 0.05, 0.1, 0.05, colorMat('#1f2937'), 0, -0.02, 0);
      addBox(mega, 0.1, 0.1, 0.14, white, 0, 0.05, 0.06);
      addBox(mega, 0.16, 0.16, 0.08, red, 0, 0.05, 0.17);
      addBox(mega, 0.22, 0.22, 0.05, white, 0, 0.05, 0.235);
      break;
    }
  }
}

export function createVoxelWorker(role: WorkerRoleId, workerId: string | number): VoxelGroup<WorkerUserData> {
  const id = String(workerId);
  const style = WORKER_ROLE_STYLES[role] ?? WORKER_ROLE_STYLES.junior;
  const base = WORKER_PALETTES[hashString(id) % WORKER_PALETTES.length] ?? WORKER_PALETTES[0];
  const palette: WorkerPalette = {
    skinColor: base?.skinColor ?? '#f1c29b',
    hairColor: base?.hairColor ?? '#3b281e',
    hoodieColor: style.hoodie,
    drawstringColor: base?.drawstringColor ?? '#e2e8f0',
  };

  const skinPlain = texMat(getWorkerSkinTexture(palette, false));
  const skinFace = texMat(getWorkerSkinTexture(palette, true));
  const hairMat = texMat(getWorkerHairTexture(palette));
  const hoodieFront = texMat(getWorkerHoodieTexture(palette));
  const hoodiePlain = colorMat(style.hoodie);
  const pantsMat = colorMat(style.pants);

  const root = new THREE.Group();

  // Legs (2)
  addBox(root, 0.16, 0.4, 0.18, pantsMat, -0.1, 0.2, 0, 'leftLeg');
  addBox(root, 0.16, 0.4, 0.18, pantsMat, 0.1, 0.2, 0, 'rightLeg');

  // Body (1)
  const bodyMesh = addBox(root, 0.44, 0.44, 0.26, faceMats(hoodiePlain, { pz: hoodieFront }), 0, 0.62, 0, 'bodyMesh');

  // Head group pivot at the neck: head + hair (2)
  const headGroup = new THREE.Group();
  headGroup.name = 'headGroup';
  headGroup.position.set(0, 0.84, 0);
  root.add(headGroup);
  addBox(headGroup, 0.36, 0.36, 0.36, faceMats(skinPlain, { pz: skinFace, py: hairMat, nz: hairMat }), 0, 0.18, 0, 'head');
  if (style.accessory !== 'cap') {
    addBox(headGroup, 0.38, 0.08, 0.38, hairMat, 0, 0.38, 0, 'hair');
    addBox(headGroup, 0.38, 0.18, 0.06, hairMat, 0, 0.27, -0.17, 'hairBack');
  }

  // Arm groups pivot at shoulders: sleeve + hand (4)
  const leftArmGroup = new THREE.Group();
  leftArmGroup.name = 'leftArmGroup';
  leftArmGroup.position.set(-0.29, 0.82, 0);
  root.add(leftArmGroup);
  addBox(leftArmGroup, 0.14, 0.34, 0.16, hoodiePlain, 0, -0.17, 0);
  addBox(leftArmGroup, 0.12, 0.1, 0.14, skinPlain, 0, -0.39, 0);

  const rightArmGroup = new THREE.Group();
  rightArmGroup.name = 'rightArmGroup';
  rightArmGroup.position.set(0.29, 0.82, 0);
  root.add(rightArmGroup);
  addBox(rightArmGroup, 0.14, 0.34, 0.16, hoodiePlain, 0, -0.17, 0);
  addBox(rightArmGroup, 0.12, 0.1, 0.14, skinPlain, 0, -0.39, 0);

  // Status indicator above the head (1)
  const statusMaterial = new THREE.MeshBasicMaterial({ color: WORKER_STATUS_COLORS.working });
  const statusMesh = new THREE.Mesh(boxGeo(0.14, 0.14, 0.14), statusMaterial);
  statusMesh.name = 'statusMesh';
  statusMesh.position.set(0, 1.5, 0);
  statusMesh.rotation.set(Math.PI / 4, 0, Math.PI / 4);
  root.add(statusMesh);

  buildAccessory(style.accessory, style, headGroup, bodyMesh, rightArmGroup);

  // Enlarged invisible hitbox (~x1.7-1.8) for mobile tap comfort
  addHitbox(root, 1.05, 2.05, 0.85, 0, 0.95, 0);

  const group = makeGroup<WorkerUserData>(`worker_${id}`, {
    interactType: 'worker',
    entityId: id,
    role,
    headGroup,
    leftArmGroup,
    rightArmGroup,
    bodyMesh,
    statusMesh,
    statusMaterial,
    accessory: style.accessory,
  });
  group.add(...root.children);
  return group;
}

export function setWorkerStatusColor(worker: VoxelGroup<WorkerUserData>, color: string): void {
  worker.userData.statusMaterial.color.set(color);
}

// ============================================================================
// 4. SERVER RACK
// ============================================================================

const RACK_VARIANTS: readonly ServerRackVariant[] = ['standard', 'overclock', 'quantum'];

export function createServerRack(index: number): VoxelGroup<ServerRackUserData> {
  const variant = RACK_VARIANTS[Math.abs(Math.floor(index)) % RACK_VARIANTS.length] ?? 'standard';
  const ledOnColor = variant === 'quantum' ? '#38bdf8' : variant === 'overclock' ? '#f59e0b' : '#22c55e';
  const ledOffColor = '#0f2a1a';

  const root = new THREE.Group();
  const metal = texMat(getDeskMetalTexture('dark'));
  const chassis = colorMat('#111827');

  addBox(root, 0.8, 2.0, 0.8, faceMats(metal, { pz: chassis, py: chassis }), 0, 1.0, 0, 'rackBody');
  addBox(root, 0.84, 0.06, 0.84, chassis, 0, 2.03, 0);
  addBox(root, 0.84, 0.06, 0.84, chassis, 0, 0.03, 0);

  const panelMat = texMat(getServerRackTexture(variant, index));
  const ledMeshes: THREE.Mesh[] = [];
  const ledMaterials: THREE.MeshBasicMaterial[] = [];

  for (let i = 0; i < 4; i++) {
    const py = 0.32 + i * 0.46;
    addBox(root, 0.7, 0.42, 0.02, panelMat, 0, py, 0.41);
    for (let l = 0; l < 2; l++) {
      const ledMat = new THREE.MeshBasicMaterial({ color: (i + l) % 2 === 0 ? ledOnColor : ledOffColor });
      const led = new THREE.Mesh(boxGeo(0.05, 0.05, 0.02), ledMat);
      led.name = `led_${i}_${l}`;
      led.position.set(0.22 + l * 0.08, py + 0.14, 0.43);
      root.add(led);
      ledMeshes.push(led);
      ledMaterials.push(ledMat);
    }
  }

  // Enlarged invisible hitbox (~x1.7-1.8) for mobile crisis tap comfort
  addHitbox(root, 1.45, 2.55, 1.45, 0, 1.15, 0);

  const group = makeGroup<ServerRackUserData>(`serverRack_${index}`, {
    interactType: 'server',
    entityId: `server_${index}`,
    index,
    variant,
    ledMeshes,
    ledMaterials,
    ledOnColor,
    ledOffColor,
  });
  group.add(...root.children);
  return group;
}

// ============================================================================
// 5. COFFEE MACHINE
// ============================================================================

export function createCoffeeMachine(): VoxelGroup<CoffeeMachineUserData> {
  const root = new THREE.Group();
  const counterTop = texMat(getDeskWoodTexture('walnut'));

  // Counter
  addBox(root, 0.9, 0.86, 0.6, colorMat('#57534e'), 0, 0.43, 0);
  addBox(root, 0.96, 0.06, 0.66, counterTop, 0, 0.89, 0);
  const topY = 0.92;

  // Machine body
  const body = colorMat('#1f2937');
  const chrome = texMat(getDeskMetalTexture('chrome'));
  addBox(root, 0.5, 0.14, 0.4, body, 0, topY + 0.07, 0);
  addBox(root, 0.5, 0.36, 0.16, body, 0, topY + 0.32, -0.12);
  addBox(root, 0.5, 0.12, 0.4, body, 0, topY + 0.56, 0);
  addBox(root, 0.3, 0.14, 0.26, chrome, 0, topY + 0.69, -0.04);
  addBox(root, 0.1, 0.08, 0.1, chrome, 0, topY + 0.46, 0.08);
  addBox(root, 0.36, 0.02, 0.22, chrome, 0, topY + 0.15, 0.08);

  // Buttons
  addBox(root, 0.05, 0.05, 0.02, basicMat('#22c55e'), -0.15, topY + 0.56, 0.205);
  addBox(root, 0.05, 0.05, 0.02, basicMat('#ef4444'), 0.15, topY + 0.56, 0.205);

  // Mug
  const mugMat = colorMat('#f8fafc');
  const mugMesh = addBox(root, 0.12, 0.12, 0.12, mugMat, 0, topY + 0.22, 0.08, 'mug');
  addBox(root, 0.03, 0.07, 0.04, mugMat, 0.075, topY + 0.22, 0.08);
  addBox(root, 0.1, 0.005, 0.1, colorMat('#78350f'), 0, topY + 0.28, 0.08);

  // Steam
  const steamMaterial = new THREE.MeshBasicMaterial({
    color: '#f8fafc',
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const steamMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const s = 0.06 - i * 0.012;
    const puff = new THREE.Mesh(boxGeo(s, s, s), steamMaterial);
    puff.name = `steam_${i}`;
    puff.position.set((i % 2 === 0 ? -1 : 1) * 0.02, topY + 0.36 + i * 0.1, 0.08);
    root.add(puff);
    steamMeshes.push(puff);
  }

  const group = makeGroup<CoffeeMachineUserData>('coffeeMachine', {
    interactType: 'coffee',
    entityId: 'coffee_machine',
    steamMeshes,
    steamMaterial,
    mugMesh,
  });
  group.add(...root.children);
  return group;
}

// ============================================================================
// 6. DECOR PROPS
// ============================================================================

export function createDecorProp(type: DecorPropType): VoxelGroup<DecorUserData> {
  const root = new THREE.Group();
  let glowMaterial: THREE.MeshBasicMaterial | null = null;

  switch (type) {
    case 'beanbag': {
      const main = colorMat('#ec4899');
      const shade = colorMat('#be185d');
      addBox(root, 0.8, 0.26, 0.8, shade, 0, 0.13, 0);
      addBox(root, 0.72, 0.18, 0.72, main, 0, 0.35, 0.02);
      addBox(root, 0.7, 0.34, 0.24, main, 0, 0.55, -0.26);
      addBox(root, 0.2, 0.2, 0.5, shade, -0.32, 0.42, 0);
      addBox(root, 0.2, 0.2, 0.5, shade, 0.32, 0.42, 0);
      break;
    }
    case 'neon_sign': {
      // Wall-mounted: back of the board sits at z = 0, faces +z
      addBox(root, 1.5, 0.7, 0.06, colorMat('#111827'), 0, 0, 0.03);
      glowMaterial = new THREE.MeshBasicMaterial({ color: '#f472b6' });
      const bar = (w: number, x: number, y: number, rot: number): void => {
        const m = new THREE.Mesh(boxGeo(w, 0.07, 0.04), glowMaterial ?? basicMat('#f472b6'));
        m.position.set(x, y, 0.08);
        m.rotation.z = rot;
        root.add(m);
      };
      bar(0.3, -0.47, 0.08, 0.5);
      bar(0.3, -0.47, -0.08, -0.5);
      bar(0.48, 0, 0, 1.15);
      bar(0.3, 0.47, 0.08, -0.5);
      bar(0.3, 0.47, -0.08, 0.5);
      break;
    }
    case 'poster': {
      // Wall-mounted "to the moon" chart poster
      addBox(root, 0.9, 1.2, 0.04, colorMat('#3f2a1c'), 0, 0, 0.02);
      addBox(root, 0.8, 1.1, 0.02, colorMat('#f8fafc'), 0, 0, 0.045);
      addBox(root, 0.66, 0.14, 0.01, colorMat('#6366f1'), 0, 0.4, 0.06);
      const green = colorMat('#22c55e');
      const heights = [0.14, 0.24, 0.38, 0.58] as const;
      heights.forEach((h, i) => {
        addBox(root, 0.12, h, 0.01, green, -0.24 + i * 0.16, -0.44 + h / 2, 0.06);
      });
      const red = colorMat('#ef4444');
      addBox(root, 0.04, 0.2, 0.01, red, 0.3, 0.18, 0.065);
      addBox(root, 0.12, 0.04, 0.01, red, 0.3, 0.27, 0.065);
      addBox(root, 0.06, 0.04, 0.01, red, 0.3, 0.31, 0.065);
      break;
    }
    case 'trophy': {
      const gold = colorMat('#facc15', '#7c5a00', 0.35);
      addBox(root, 0.44, 0.6, 0.44, colorMat('#334155'), 0, 0.3, 0);
      addBox(root, 0.28, 0.06, 0.28, colorMat('#b45309'), 0, 0.63, 0);
      addBox(root, 0.07, 0.14, 0.07, gold, 0, 0.73, 0);
      addBox(root, 0.26, 0.22, 0.26, gold, 0, 0.91, 0);
      addBox(root, 0.05, 0.12, 0.05, gold, -0.16, 0.93, 0);
      addBox(root, 0.05, 0.12, 0.05, gold, 0.16, 0.93, 0);
      const star = addBox(root, 0.09, 0.09, 0.09, basicMat('#fef08a'), 0, 1.1, 0, 'star');
      star.rotation.set(Math.PI / 4, 0, Math.PI / 4);
      break;
    }
  }

  const group = makeGroup<DecorUserData>(`decor_${type}`, {
    interactType: 'decor',
    entityId: `decor_${type}`,
    decorType: type,
    glowMaterial,
  });
  group.add(...root.children);
  return group;
}

// ============================================================================
// 7. VOXEL BUG
// ============================================================================

export function createVoxelBug(bugId: string | number): VoxelGroup<BugUserData> {
  const id = String(bugId);
  const root = new THREE.Group();
  const shellMat = colorMat('#dc2626', '#450a0a', 0.3);
  const headMat = colorMat('#991b1b');
  const dark = colorMat('#1c1917');

  const bodyMesh = addBox(root, 0.34, 0.14, 0.4, shellMat, 0, 0.13, 0, 'bodyMesh');
  addBox(root, 0.02, 0.01, 0.38, dark, 0, 0.205, 0);
  addBox(root, 0.06, 0.01, 0.06, dark, -0.09, 0.205, -0.06);
  addBox(root, 0.06, 0.01, 0.06, dark, 0.09, 0.205, 0.08);
  addBox(root, 0.22, 0.12, 0.14, headMat, 0, 0.12, 0.26);

  const eye = basicMat('#f8fafc');
  const pupil = basicMat('#0f172a');
  addBox(root, 0.06, 0.06, 0.02, eye, -0.06, 0.15, 0.335);
  addBox(root, 0.06, 0.06, 0.02, eye, 0.06, 0.15, 0.335);
  addBox(root, 0.03, 0.03, 0.01, pupil, -0.06, 0.15, 0.347);
  addBox(root, 0.03, 0.03, 0.01, pupil, 0.06, 0.15, 0.347);

  const antennaL = addBox(root, 0.02, 0.02, 0.16, dark, -0.07, 0.2, 0.38);
  antennaL.rotation.set(-0.5, -0.3, 0);
  const antennaR = addBox(root, 0.02, 0.02, 0.16, dark, 0.07, 0.2, 0.38);
  antennaR.rotation.set(-0.5, 0.3, 0);

  const legMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    for (const lz of [-0.12, 0, 0.12]) {
      const leg = addBox(root, 0.16, 0.03, 0.04, dark, side * 0.24, 0.06, lz, `leg_${side}_${lz}`);
      leg.rotation.z = side * -0.35;
      legMeshes.push(leg);
    }
  }

  // Enlarged invisible hitbox (~x1.7-1.8) for effortless bug squashing on mobile
  addHitbox(root, 1.15, 0.6, 1.15, 0, 0.25, 0.05);

  const group = makeGroup<BugUserData>(`bug_${id}`, {
    interactType: 'bug',
    entityId: id,
    bodyMesh,
    legMeshes,
  });
  group.add(...root.children);
  return group;
}

// ============================================================================
// 8. INVESTOR DRONE
// ============================================================================

export function createInvestorDrone(droneId = 'investor_drone'): VoxelGroup<DroneUserData> {
  const root = new THREE.Group();
  const white = colorMat('#f8fafc');
  const gold = colorMat('#facc15', '#7c5a00', 0.35);
  const dark = colorMat('#1f2937');

  addBox(root, 0.5, 0.2, 0.5, white, 0, 0, 0, 'droneBody');
  addBox(root, 0.54, 0.05, 0.54, gold, 0, -0.02, 0);
  addBox(root, 0.12, 0.08, 0.04, dark, 0, -0.02, 0.27);
  addBox(root, 0.05, 0.05, 0.01, basicMat('#38bdf8'), 0, -0.02, 0.295);

  // Arms
  addBox(root, 1.0, 0.04, 0.06, white, 0, 0.06, 0);
  addBox(root, 0.06, 0.04, 1.0, white, 0, 0.06, 0);

  const rotorMeshes: THREE.Mesh[] = [];
  const rotorPositions: readonly [number, number][] = [
    [0.5, 0],
    [-0.5, 0],
    [0, 0.5],
    [0, -0.5],
  ];
  for (const [rx, rz] of rotorPositions) {
    addBox(root, 0.08, 0.06, 0.08, gold, rx, 0.1, rz);
    const rotor = addBox(root, 0.32, 0.015, 0.05, dark, rx, 0.14, rz, 'rotor');
    rotorMeshes.push(rotor);
  }

  // Blinking lamp on top
  const lampMaterial = new THREE.MeshBasicMaterial({ color: '#ef4444' });
  const lampMesh = new THREE.Mesh(boxGeo(0.09, 0.07, 0.09), lampMaterial);
  lampMesh.name = 'lampMesh';
  lampMesh.position.set(0, 0.14, 0);
  root.add(lampMesh);

  // Golden money crate hanging below
  addBox(root, 0.015, 0.2, 0.015, dark, -0.06, -0.2, 0);
  addBox(root, 0.015, 0.2, 0.015, dark, 0.06, -0.2, 0);
  addBox(root, 0.22, 0.16, 0.16, gold, 0, -0.38, 0, 'moneyCrate');
  addBox(root, 0.08, 0.06, 0.01, colorMat('#15803d'), 0, -0.38, 0.085);

  // Enlarged invisible hitbox (~x1.7-1.8) for catching the moving investor drone
  addHitbox(root, 2.25, 1.25, 2.25, 0, -0.05, 0);

  const group = makeGroup<DroneUserData>('investorDrone', {
    interactType: 'drone',
    entityId: droneId,
    rotorMeshes,
    lampMesh,
    lampMaterial,
  });
  group.add(...root.children);
  return group;
}

// ============================================================================
// 8B. ACHIEVEMENT WALL TROPHY SHELF (5 mini-cups)
// ============================================================================

export function createTrophyShelf(
  unlockedIds: readonly string[],
): VoxelGroup<TrophyShelfUserData> {
  const root = new THREE.Group();
  const unlockedSet = new Set(unlockedIds);

  // Back wall shelf (back edge at z = 0, extending toward +z)
  const shelfWood = texMat(getDeskWoodTexture('walnut'));
  const bracketMat = texMat(getDeskMetalTexture('dark'));
  addBox(root, 2.2, 0.08, 0.34, shelfWood, 0, 0, 0.17, 'shelfBoard');
  addBox(root, 0.08, 0.12, 0.24, bracketMat, -0.82, -0.1, 0.12);
  addBox(root, 0.08, 0.12, 0.24, bracketMat, 0.82, -0.1, 0.12);

  let unlockedCount = 0;
  for (let i = 0; i < ACHIEVEMENTS.length; i++) {
    const ach = ACHIEVEMENTS[i];
    if (!ach) continue;
    const x = -0.8 + i * 0.4;
    const isUnlocked = unlockedSet.has(ach.id);

    if (!isUnlocked) {
      // Dark empty pedestal socket
      addBox(root, 0.22, 0.04, 0.22, colorMat('#1e293b'), x, 0.06, 0.18, `trophySlot_${ach.id}`);
      continue;
    }

    unlockedCount += 1;
    const cupMat = colorMat(ach.color, ach.emissive, 0.5);
    const baseMat = colorMat('#334155');
    addBox(root, 0.22, 0.06, 0.22, baseMat, x, 0.07, 0.18);
    addBox(root, 0.06, 0.08, 0.06, cupMat, x, 0.14, 0.18);
    addBox(root, 0.18, 0.15, 0.16, cupMat, x, 0.25, 0.18, `trophy_${ach.id}`);
    addBox(root, 0.04, 0.08, 0.04, cupMat, x - 0.11, 0.26, 0.18);
    addBox(root, 0.04, 0.08, 0.04, cupMat, x + 0.11, 0.26, 0.18);
    const gem = addBox(root, 0.06, 0.06, 0.06, basicMat(ach.color), x, 0.37, 0.18);
    gem.rotation.set(Math.PI / 4, 0, Math.PI / 4);
  }

  const group = makeGroup<TrophyShelfUserData>('trophyShelf', {
    interactType: 'none',
    entityId: 'trophy_shelf',
    unlockedCount,
  });
  group.add(...root.children);
  return group;
}

// ============================================================================
// 9. ROOM SHELL
// ============================================================================

export function computeRoomBounds(office: OfficeConfig): RoomBounds {
  return {
    width: Math.max(8, Math.ceil(office.gridCols * 2.4 + 4)),
    depth: Math.max(6, Math.ceil(office.gridRows * 2.6 + 4)),
    height: 3.2,
  };
}

export function createRoomShell(office: OfficeConfig): VoxelGroup<RoomShellUserData> {
  const bounds = computeRoomBounds(office);
  const { width: W, depth: D, height: H } = bounds;
  const T = 0.2;
  const root = new THREE.Group();

  // Floor: one InstancedMesh of 1x1 tiles (single draw call)
  const cols = W;
  const rows = D;
  const floorMesh = new THREE.InstancedMesh(boxGeo(1, 0.1, 1), texMat(getFloorTexture(office.id)), cols * rows);
  floorMesh.name = 'floor';
  const m4 = new THREE.Matrix4();
  const tint = new THREE.Color();
  let i = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      m4.makeTranslation(-W / 2 + c + 0.5, -0.05, -D / 2 + r + 0.5);
      floorMesh.setMatrixAt(i, m4);
      tint.setScalar((c + r) % 2 === 0 ? 1 : 0.93);
      floorMesh.setColorAt(i, tint);
      i++;
    }
  }
  floorMesh.instanceMatrix.needsUpdate = true;
  if (floorMesh.instanceColor) {
    floorMesh.instanceColor.needsUpdate = true;
  }
  root.add(floorMesh);

  // Walls (UVs scaled so one texture tile spans the wall height => chunky square pixels)
  const wallMat = texMat(getWallTexture(office.id));
  const wallMeshes: THREE.Mesh[] = [];
  const tile = (len: number, h: number): [number, number] => [len / H, h / H];

  // Back wall (along x, at -z)
  {
    const len = W + T;
    const [u, v] = tile(len, H);
    wallMeshes.push(addTiledBox(root, len, H, T, wallMat, u, v, -T / 2, H / 2, -D / 2 - T / 2));
  }

  // Left wall (along z, at -x) with a window opening
  const winW = Math.min(2.6, D * 0.35);
  const winH = 1.4;
  const sill = 1.0;
  const winZc = Math.min(D / 2 - winW / 2 - 0.8, 0.6);
  const z0 = winZc - winW / 2;
  const z1 = winZc + winW / 2;
  const wx = -W / 2 - T / 2;
  {
    const lenA = z0 + D / 2;
    const [uA, vA] = tile(lenA, H);
    wallMeshes.push(addTiledBox(root, T, H, lenA, wallMat, uA, vA, wx, H / 2, -D / 2 + lenA / 2));

    const lenB = D / 2 - z1;
    const [uB, vB] = tile(lenB, H);
    wallMeshes.push(addTiledBox(root, T, H, lenB, wallMat, uB, vB, wx, H / 2, z1 + lenB / 2));

    const [uS, vS] = tile(winW, sill);
    wallMeshes.push(addTiledBox(root, T, sill, winW, wallMat, uS, vS, wx, sill / 2, winZc));

    const topH = H - sill - winH;
    const [uT, vT] = tile(winW, topH);
    wallMeshes.push(addTiledBox(root, T, topH, winW, wallMat, uT, vT, wx, sill + winH + topH / 2, winZc));
  }

  // Window frame
  const frameMat = colorMat(office.id >= 4 ? '#4338ca' : '#e2e8f0');
  const fd = T + 0.06;
  const fy = sill + winH / 2;
  addBox(root, fd, 0.08, winW + 0.08, frameMat, wx, sill, winZc);
  addBox(root, fd, 0.08, winW + 0.08, frameMat, wx, sill + winH, winZc);
  addBox(root, fd, winH, 0.08, frameMat, wx, fy, z0);
  addBox(root, fd, winH, 0.08, frameMat, wx, fy, z1);
  addBox(root, fd, winH, 0.05, frameMat, wx, fy, winZc);
  addBox(root, fd + 0.1, 0.05, winW + 0.1, frameMat, wx + 0.05, sill - 0.03, winZc);

  // Glass
  const windowGlassMaterial = new THREE.MeshBasicMaterial({
    map: getWindowTexture(office.id >= 4 ? 'orbital' : 'transparent'),
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const glass = new THREE.Mesh(boxGeo(0.02, winH, winW), windowGlassMaterial);
  glass.name = 'windowGlass';
  glass.position.set(wx, fy, winZc);
  root.add(glass);

  // Sky plane behind the window (recolor for day/night)
  const skyMaterial = new THREE.MeshBasicMaterial({
    color: office.id >= 4 ? SKY_NIGHT_COLOR : SKY_DAY_COLOR,
    fog: false,
  });
  const skyMesh = new THREE.Mesh(boxGeo(0.02, winH + 1.2, winW + 1.2), skyMaterial);
  skyMesh.name = 'sky';
  skyMesh.position.set(-W / 2 - T - 0.8, fy, winZc);
  root.add(skyMesh);

  const group = makeGroup<RoomShellUserData>(`room_${office.key}`, {
    interactType: 'none',
    entityId: `office_${office.id}`,
    officeId: office.id,
    floorMesh,
    wallMeshes,
    skyMesh,
    skyMaterial,
    windowGlassMaterial,
    bounds,
  });
  group.add(...root.children);
  return group;
}

const tmpSkyDay = new THREE.Color(SKY_DAY_COLOR);
const tmpSkyNight = new THREE.Color(SKY_NIGHT_COLOR);

/** daylight: 0 = night, 1 = full day */
export function setRoomDaylight(
  room: VoxelGroup<RoomShellUserData>,
  daylight: number,
  dayColor: THREE.Color = tmpSkyDay,
  nightColor: THREE.Color = tmpSkyNight,
): void {
  const t = Math.max(0, Math.min(1, daylight));
  room.userData.skyMaterial.color.copy(nightColor).lerp(dayColor, t);
}

// ============================================================================
// DISPOSAL
// ============================================================================

/**
 * Disposes per-instance geometries/materials of a group and detaches it from its parent.
 * Shared box geometries, shared materials and cached textures (textures.ts) are kept alive.
 */
export function disposeGroup(group: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  group.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      obj.dispose();
    }
    if (!(obj instanceof THREE.Mesh)) {
      return;
    }
    const geo = obj.geometry as THREE.BufferGeometry | undefined;
    if (geo && !sharedGeometrySet.has(geo)) {
      geometries.add(geo);
    }
    const mats: THREE.Material[] = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (m && !sharedMaterialSet.has(m)) {
        materials.add(m);
      }
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  group.removeFromParent();
}

/** Call on full teardown (after all groups are disposed). Does not touch cached textures. */
export function disposeVoxelSharedResources(): void {
  sharedGeometrySet.forEach((g) => g.dispose());
  sharedMaterialSet.forEach((m) => m.dispose());
  sharedGeometries.clear();
  sharedGeometrySet.clear();
  sharedMaterials.clear();
  sharedMaterialSet.clear();
}
