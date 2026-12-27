export type OfficeUpgradeCategory = 'server_rack' | 'comfort' | 'decor';

export interface DeskSlot {
  readonly index: number;
  readonly col: number;
  readonly row: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
}

export interface VoxelAnchor {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface OfficeUpgradeConfig {
  readonly id: string;
  readonly category: OfficeUpgradeCategory;
  readonly nameKey: string;
  readonly descKey: string;
  readonly cost: number;
  readonly codeSpeedBonus: number;
  readonly burnoutReduction: number;
  readonly saasPriceBonus: number;
  readonly voxelPos: VoxelAnchor;
}

export interface OfficeConfig {
  readonly id: number;
  readonly key: string;
  readonly nameKey: string;
  readonly descKey: string;
  readonly cost: number;
  readonly maxDesks: number;
  readonly gridCols: number;
  readonly gridRows: number;
  readonly floorColor: string;
  readonly wallColor: string;
  readonly deskSlots: readonly DeskSlot[];
  readonly upgrades: readonly OfficeUpgradeConfig[];
}

function buildDeskSlots(
  count: number,
  gridCols: number,
  gridRows: number,
  spacingX = 2.4,
  spacingZ = 2.6,
): readonly DeskSlot[] {
  const slots: DeskSlot[] = [];
  const offsetX = ((gridCols - 1) * spacingX) / 2;
  const offsetZ = ((gridRows - 1) * spacingZ) / 2;

  for (let i = 0; i < count; i++) {
    const col = i % gridCols;
    const row = Math.floor(i / gridCols);
    const x = Number((col * spacingX - offsetX).toFixed(2));
    const z = Number((row * spacingZ - offsetZ).toFixed(2));
    const rotY = row % 2 === 0 ? 0 : Math.PI;

    slots.push({
      index: i,
      col,
      row,
      x,
      y: 0,
      z,
      rotY,
    });
  }

  return slots;
}

export const OFFICES: readonly OfficeConfig[] = [
  {
    id: 0,
    key: 'khrushchyovka_garage',
    nameKey: 'offices.khrushchyovka_garage.name',
    descKey: 'offices.khrushchyovka_garage.desc',
    cost: 0,
    maxDesks: 3,
    gridCols: 3,
    gridRows: 1,
    floorColor: '#6b5b4d',
    wallColor: '#8c8275',
    deskSlots: buildDeskSlots(3, 3, 1),
    upgrades: [
      {
        id: 'garage_server_rack',
        category: 'server_rack',
        nameKey: 'offices.khrushchyovka_garage.upgrades.server_rack.name',
        descKey: 'offices.khrushchyovka_garage.upgrades.server_rack.desc',
        cost: 420,
        codeSpeedBonus: 0.15,
        burnoutReduction: 0,
        saasPriceBonus: 0,
        voxelPos: { x: -3.4, y: 0, z: -2.0 },
      },
      {
        id: 'garage_coffee_kettle',
        category: 'comfort',
        nameKey: 'offices.khrushchyovka_garage.upgrades.comfort.name',
        descKey: 'offices.khrushchyovka_garage.upgrades.comfort.desc',
        cost: 460,
        codeSpeedBonus: 0,
        burnoutReduction: 0.12,
        saasPriceBonus: 0,
        voxelPos: { x: 3.4, y: 0, z: -2.0 },
      },
      {
        id: 'garage_meme_poster',
        category: 'decor',
        nameKey: 'offices.khrushchyovka_garage.upgrades.decor.name',
        descKey: 'offices.khrushchyovka_garage.upgrades.decor.desc',
        cost: 560,
        codeSpeedBonus: 0,
        burnoutReduction: 0,
        saasPriceBonus: 0.15,
        voxelPos: { x: 0, y: 1.6, z: -2.4 },
      },
    ],
  },
  {
    id: 1,
    key: 'coworking_smoothie',
    nameKey: 'offices.coworking_smoothie.name',
    descKey: 'offices.coworking_smoothie.desc',
    cost: 85000,
    maxDesks: 6,
    gridCols: 3,
    gridRows: 2,
    floorColor: '#c9a679',
    wallColor: '#e5ded3',
    deskSlots: buildDeskSlots(6, 3, 2),
    upgrades: [
      {
        id: 'coworking_server_rack',
        category: 'server_rack',
        nameKey: 'offices.coworking_smoothie.upgrades.server_rack.name',
        descKey: 'offices.coworking_smoothie.upgrades.server_rack.desc',
        cost: 4800,
        codeSpeedBonus: 0.25,
        burnoutReduction: 0,
        saasPriceBonus: 0,
        voxelPos: { x: -4.0, y: 0, z: -3.2 },
      },
      {
        id: 'coworking_beanbags',
        category: 'comfort',
        nameKey: 'offices.coworking_smoothie.upgrades.comfort.name',
        descKey: 'offices.coworking_smoothie.upgrades.comfort.desc',
        cost: 5500,
        codeSpeedBonus: 0,
        burnoutReduction: 0.2,
        saasPriceBonus: 0,
        voxelPos: { x: 4.0, y: 0, z: -3.2 },
      },
      {
        id: 'coworking_neon_sign',
        category: 'decor',
        nameKey: 'offices.coworking_smoothie.upgrades.decor.name',
        descKey: 'offices.coworking_smoothie.upgrades.decor.desc',
        cost: 6800,
        codeSpeedBonus: 0,
        burnoutReduction: 0,
        saasPriceBonus: 0.25,
        voxelPos: { x: 0, y: 1.8, z: -3.6 },
      },
    ],
  },
  {
    id: 2,
    key: 'bc_openspace',
    nameKey: 'offices.bc_openspace.name',
    descKey: 'offices.bc_openspace.desc',
    cost: 420000,
    maxDesks: 12,
    gridCols: 4,
    gridRows: 3,
    floorColor: '#4b5563',
    wallColor: '#cbd5e1',
    deskSlots: buildDeskSlots(12, 4, 3),
    upgrades: [
      {
        id: 'openspace_server_rack',
        category: 'server_rack',
        nameKey: 'offices.bc_openspace.upgrades.server_rack.name',
        descKey: 'offices.bc_openspace.upgrades.server_rack.desc',
        cost: 62000,
        codeSpeedBonus: 0.4,
        burnoutReduction: 0,
        saasPriceBonus: 0,
        voxelPos: { x: -5.4, y: 0, z: -4.4 },
      },
      {
        id: 'openspace_espresso_bar',
        category: 'comfort',
        nameKey: 'offices.bc_openspace.upgrades.comfort.name',
        descKey: 'offices.bc_openspace.upgrades.comfort.desc',
        cost: 75000,
        codeSpeedBonus: 0,
        burnoutReduction: 0.28,
        saasPriceBonus: 0,
        voxelPos: { x: 5.4, y: 0, z: -4.4 },
      },
      {
        id: 'openspace_unicorn_trophy',
        category: 'decor',
        nameKey: 'offices.bc_openspace.upgrades.decor.name',
        descKey: 'offices.bc_openspace.upgrades.decor.desc',
        cost: 90000,
        codeSpeedBonus: 0,
        burnoutReduction: 0,
        saasPriceBonus: 0.4,
        voxelPos: { x: 0, y: 1.9, z: -4.8 },
      },
    ],
  },
  {
    id: 3,
    key: 'silicon_tower_penthouse',
    nameKey: 'offices.silicon_tower_penthouse.name',
    descKey: 'offices.silicon_tower_penthouse.desc',
    cost: 4500000,
    maxDesks: 18,
    gridCols: 6,
    gridRows: 3,
    floorColor: '#1e293b',
    wallColor: '#38bdf8',
    deskSlots: buildDeskSlots(18, 6, 3),
    upgrades: [
      {
        id: 'penthouse_gpu_cluster',
        category: 'server_rack',
        nameKey: 'offices.silicon_tower_penthouse.upgrades.server_rack.name',
        descKey: 'offices.silicon_tower_penthouse.upgrades.server_rack.desc',
        cost: 880000,
        codeSpeedBonus: 0.6,
        burnoutReduction: 0,
        saasPriceBonus: 0,
        voxelPos: { x: -7.8, y: 0, z: -4.6 },
      },
      {
        id: 'penthouse_nap_pods',
        category: 'comfort',
        nameKey: 'offices.silicon_tower_penthouse.upgrades.comfort.name',
        descKey: 'offices.silicon_tower_penthouse.upgrades.comfort.desc',
        cost: 1050000,
        codeSpeedBonus: 0,
        burnoutReduction: 0.35,
        saasPriceBonus: 0,
        voxelPos: { x: 7.8, y: 0, z: -4.6 },
      },
      {
        id: 'penthouse_golden_server',
        category: 'decor',
        nameKey: 'offices.silicon_tower_penthouse.upgrades.decor.name',
        descKey: 'offices.silicon_tower_penthouse.upgrades.decor.desc',
        cost: 1300000,
        codeSpeedBonus: 0,
        burnoutReduction: 0,
        saasPriceBonus: 0.65,
        voxelPos: { x: 0, y: 2.0, z: -5.0 },
      },
    ],
  },
  {
    id: 4,
    key: 'orbital_datacenter',
    nameKey: 'offices.orbital_datacenter.name',
    descKey: 'offices.orbital_datacenter.desc',
    cost: 48000000,
    maxDesks: 20,
    gridCols: 5,
    gridRows: 4,
    floorColor: '#0f172a',
    wallColor: '#6366f1',
    deskSlots: buildDeskSlots(20, 5, 4),
    upgrades: [
      {
        id: 'orbital_quantum_rack',
        category: 'server_rack',
        nameKey: 'offices.orbital_datacenter.upgrades.server_rack.name',
        descKey: 'offices.orbital_datacenter.upgrades.server_rack.desc',
        cost: 16500000,
        codeSpeedBonus: 1.0,
        burnoutReduction: 0,
        saasPriceBonus: 0,
        voxelPos: { x: -6.8, y: 0, z: -5.8 },
      },
      {
        id: 'orbital_zero_g_lounge',
        category: 'comfort',
        nameKey: 'offices.orbital_datacenter.upgrades.comfort.name',
        descKey: 'offices.orbital_datacenter.upgrades.comfort.desc',
        cost: 21000000,
        codeSpeedBonus: 0,
        burnoutReduction: 0.45,
        saasPriceBonus: 0,
        voxelPos: { x: 6.8, y: 0, z: -5.8 },
      },
      {
        id: 'orbital_agi_monolith',
        category: 'decor',
        nameKey: 'offices.orbital_datacenter.upgrades.decor.name',
        descKey: 'offices.orbital_datacenter.upgrades.decor.desc',
        cost: 28000000,
        codeSpeedBonus: 0,
        burnoutReduction: 0,
        saasPriceBonus: 1.1,
        voxelPos: { x: 0, y: 2.2, z: -6.2 },
      },
    ],
  },
] as const;

export const OFFICES_BY_ID: Readonly<Record<number, OfficeConfig>> = Object.fromEntries(
  OFFICES.map((office) => [office.id, office]),
);
