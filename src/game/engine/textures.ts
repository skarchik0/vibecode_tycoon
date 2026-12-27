import * as THREE from 'three';
import { OFFICES_BY_ID } from '../config/offices';

export type PixelDrawContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type PixelDrawFn = (ctx: PixelDrawContext, size: number) => void;

export type WindowTextureVariant = 'glow' | 'transparent' | 'orbital';
export type DeskWoodVariant = 'oak' | 'walnut' | 'tech_dark';
export type DeskMetalVariant = 'steel' | 'dark' | 'chrome';
export type ServerRackVariant = 'standard' | 'overclock' | 'quantum';
export type CardboardFace = 'side' | 'top';

export interface WorkerPalette {
  readonly skinColor: string;
  readonly hairColor: string;
  readonly hoodieColor: string;
  readonly drawstringColor?: string;
}

export interface UvRegion {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
}

export const WORKER_PALETTES: readonly WorkerPalette[] = [
  { skinColor: '#f1c29b', hairColor: '#3b281e', hoodieColor: '#6366f1', drawstringColor: '#e2e8f0' },
  { skinColor: '#e0ac84', hairColor: '#1e293b', hoodieColor: '#10b981', drawstringColor: '#f8fafc' },
  { skinColor: '#f6d2b6', hairColor: '#b45309', hoodieColor: '#ec4899', drawstringColor: '#fce7f3' },
  { skinColor: '#c68863', hairColor: '#171717', hoodieColor: '#f59e0b', drawstringColor: '#fef3c7' },
  { skinColor: '#8d583b', hairColor: '#0f172a', hoodieColor: '#06b6d4', drawstringColor: '#cffafe' },
  { skinColor: '#ecc19c', hairColor: '#6d28d9', hoodieColor: '#334155', drawstringColor: '#94a3b8' },
] as const;

/**
 * 16x16 pixel & normalized UV regions for `getWorkerSheetTexture`:
 * - `face`: top-left 8x8 (skin + pixel eyes)
 * - `hair`: top-right 8x8 (textured hair)
 * - `hoodieFront`: bottom-left 8x8 (hoodie torso with drawstrings & kangaroo pocket)
 * - `hoodieSleeve`: bottom-right top half 8x4 (sleeve + cuff)
 * - `plainSkin`: bottom-right bottom half 8x4 (hands / neck skin)
 */
export const WORKER_SHEET_REGIONS: Readonly<Record<'face' | 'hair' | 'hoodieFront' | 'hoodieSleeve' | 'plainSkin', UvRegion>> = {
  face: { x: 0, y: 0, width: 8, height: 8, u0: 0, v0: 0.5, u1: 0.5, v1: 1 },
  hair: { x: 8, y: 0, width: 8, height: 8, u0: 0.5, v0: 0.5, u1: 1, v1: 1 },
  hoodieFront: { x: 0, y: 8, width: 8, height: 8, u0: 0, v0: 0, u1: 0.5, v1: 0.5 },
  hoodieSleeve: { x: 8, y: 8, width: 8, height: 4, u0: 0.5, v0: 0.25, u1: 1, v1: 0.5 },
  plainSkin: { x: 8, y: 12, width: 8, height: 4, u0: 0.5, v0: 0, u1: 1, v1: 0.25 },
} as const;

const textureCache = new Map<string, THREE.CanvasTexture>();
const trackedTextures = new Set<THREE.CanvasTexture>();

interface RgbColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function normalizeHex(hex: string, fallback = '#888888'): string {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = cleaned.charAt(0);
    const g = cleaned.charAt(1);
    const b = cleaned.charAt(2);
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toLowerCase()}`;
  }
  return fallback;
}

function hexToRgb(hex: string): RgbColor {
  const norm = normalizeHex(hex);
  const intVal = Number.parseInt(norm.slice(1), 16);
  return {
    r: (intVal >> 16) & 255,
    g: (intVal >> 8) & 255,
    b: intVal & 255,
  };
}

function rgbToCss(r: number, g: number, b: number, alpha = 1): string {
  const cr = clampByte(r);
  const cg = clampByte(g);
  const cb = clampByte(b);
  if (alpha >= 1) {
    return `rgb(${cr}, ${cg}, ${cb})`;
  }
  const ca = Math.max(0, Math.min(1, Number(alpha.toFixed(3))));
  return `rgba(${cr}, ${cg}, ${cb}, ${ca})`;
}

function shiftColor(hex: string, delta: number, alpha = 1): string {
  const { r, g, b } = hexToRgb(hex);
  return rgbToCss(r + delta, g + delta, b + delta, alpha);
}

function mixColors(hexA: string, hexB: string, t: number, alpha = 1): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const ratio = Math.max(0, Math.min(1, t));
  return rgbToCss(
    a.r + (b.r - a.r) * ratio,
    a.g + (b.g - a.g) * ratio,
    a.b + (b.b - a.b) * ratio,
    alpha,
  );
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createSeededRng(seedStr: string): () => number {
  let state = hashSeed(seedStr) || 1;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function setPixel(ctx: PixelDrawContext, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

function fillBox(
  ctx: PixelDrawContext,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function createOffscreenCanvas2D(size: number): {
  canvas: OffscreenCanvas | HTMLCanvasElement;
  ctx: PixelDrawContext;
} {
  if (typeof OffscreenCanvas !== 'undefined') {
    const offscreen = new OffscreenCanvas(size, size);
    const ctx = offscreen.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      return { canvas: offscreen, ctx };
    }
  }

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      return { canvas, ctx };
    }
  }

  throw new Error('Unable to acquire 2D canvas context for procedural pixel texture.');
}

function configurePixelTexture(texture: THREE.CanvasTexture): THREE.CanvasTexture {
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Creates a procedural pixel-art CanvasTexture rendered on an offscreen 2D canvas.
 */
export function createPixelTexture(size = 16, drawFn: PixelDrawFn): THREE.CanvasTexture {
  const safeSize = Math.max(1, Math.floor(size));
  const { canvas, ctx } = createOffscreenCanvas2D(safeSize);
  ctx.clearRect(0, 0, safeSize, safeSize);
  drawFn(ctx, safeSize);

  const texture = configurePixelTexture(
    new THREE.CanvasTexture(canvas as unknown as HTMLCanvasElement),
  );
  trackedTextures.add(texture);
  return texture;
}

export function getCachedTexture(
  cacheKey: string,
  factory: () => THREE.CanvasTexture,
): THREE.CanvasTexture {
  const existing = textureCache.get(cacheKey);
  if (existing) {
    return existing;
  }
  const created = factory();
  textureCache.set(cacheKey, created);
  trackedTextures.add(created);
  return created;
}

/**
 * Disposes all cached and procedural textures created via this module.
 */
export function disposeAllTextures(): void {
  for (const texture of trackedTextures) {
    texture.dispose();
  }
  trackedTextures.clear();
  textureCache.clear();
}

export function getCachedTextureCount(): number {
  return textureCache.size;
}

// ============================================================================
// 1. FLOOR TEXTURES (5 office variations)
// ============================================================================

export function getFloorTexture(officeId = 0): THREE.CanvasTexture {
  const clampedId = Math.max(0, Math.min(4, Math.floor(officeId)));
  const baseColor = normalizeHex(OFFICES_BY_ID[clampedId]?.floorColor ?? '#6b5b4d');
  const key = `floor:office_${clampedId}:${baseColor}`;

  return getCachedTexture(key, () =>
    createPixelTexture(16, (ctx, size) => {
      const rng = createSeededRng(key);

      if (clampedId === 0) {
        // Office 0: Worn Khrushchevka garage planks
        for (let y = 0; y < size; y++) {
          const plankRow = Math.floor(y / 4);
          const isHorizontalSeam = y % 4 === 3;
          const jointX = plankRow % 2 === 0 ? 7 : 15;

          for (let x = 0; x < size; x++) {
            if (isHorizontalSeam || x === jointX) {
              setPixel(ctx, x, y, shiftColor(baseColor, -26));
            } else {
              const grain = Math.floor((rng() - 0.5) * 18) + (plankRow % 2 === 0 ? 3 : -3);
              setPixel(ctx, x, y, shiftColor(baseColor, grain));
            }
          }
        }
        // Subtle nail / scuff pixels
        setPixel(ctx, 6, 1, shiftColor(baseColor, -34));
        setPixel(ctx, 14, 5, shiftColor(baseColor, -34));
        setPixel(ctx, 6, 9, shiftColor(baseColor, -34));
        setPixel(ctx, 14, 13, shiftColor(baseColor, -34));
        return;
      }

      if (clampedId === 1) {
        // Office 1: Cozy coworking basketweave oak parquet (four 8x8 blocks)
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const qx = Math.floor(x / 8);
            const qy = Math.floor(y / 8);
            const horizontalGrain = (qx + qy) % 2 === 0;
            const localX = x % 8;
            const localY = y % 8;

            const isBlockBorder = localX === 7 || localY === 7;
            const isSlatSeam = horizontalGrain ? localY === 3 : localX === 3;

            if (isBlockBorder) {
              setPixel(ctx, x, y, shiftColor(baseColor, -28));
            } else if (isSlatSeam) {
              setPixel(ctx, x, y, shiftColor(baseColor, -18));
            } else {
              const tone = (horizontalGrain ? 5 : -4) + Math.floor((rng() - 0.5) * 14);
              setPixel(ctx, x, y, shiftColor(baseColor, tone));
            }
          }
        }
        return;
      }

      if (clampedId === 2) {
        // Office 2: Business-center open-space modular carpet tiles (8x8 checkerboard)
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const tileParity = (Math.floor(x / 8) + Math.floor(y / 8)) % 2;
            const isEdge = x % 8 === 7 || y % 8 === 7;
            if (isEdge) {
              setPixel(ctx, x, y, shiftColor(baseColor, -18));
            } else {
              const weave = ((x + y) % 2 === 0 ? 4 : -4) + (tileParity === 0 ? 5 : -5);
              const noise = Math.floor((rng() - 0.5) * 8);
              setPixel(ctx, x, y, shiftColor(baseColor, weave + noise));
            }
          }
        }
        return;
      }

      if (clampedId === 3) {
        // Office 3: Silicon tower penthouse polished dark marble slab
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const isGrout = x === 0 || y === 0;
            const isBevel = x === 1 || y === 1;
            if (isGrout) {
              setPixel(ctx, x, y, shiftColor(baseColor, -16));
            } else if (isBevel) {
              setPixel(ctx, x, y, shiftColor(baseColor, 10));
            } else {
              const noise = Math.floor((rng() - 0.5) * 8);
              setPixel(ctx, x, y, shiftColor(baseColor, noise));
            }
          }
        }
        // Subtle diagonal marble vein + cyan penthouse reflection glint
        const veinCoords: readonly [number, number][] = [
          [2, 12],
          [3, 11],
          [4, 11],
          [5, 10],
          [6, 9],
          [7, 8],
          [8, 8],
          [9, 7],
          [10, 6],
          [11, 5],
          [12, 4],
          [13, 4],
        ];
        for (const [vx, vy] of veinCoords) {
          setPixel(ctx, vx, vy, mixColors(baseColor, '#38bdf8', 0.25));
        }
        setPixel(ctx, 4, 3, shiftColor(baseColor, 24));
        setPixel(ctx, 5, 3, shiftColor(baseColor, 18));
        return;
      }

      // Office 4: Orbital datacenter sci-fi raised floor grating with indigo/cyan rivets
      fillBox(ctx, 0, 0, size, size, shiftColor(baseColor, -10));
      fillBox(ctx, 1, 1, size - 2, size - 2, shiftColor(baseColor, 8));
      fillBox(ctx, 2, 2, size - 4, size - 4, baseColor);

      for (let y = 4; y <= 11; y += 2) {
        for (let x = 4; x <= 11; x += 2) {
          setPixel(ctx, x, y, shiftColor(baseColor, -12));
          setPixel(ctx, x + 1, y, shiftColor(baseColor, 12));
        }
      }

      // Glowing corner tech rivets
      const rivetColor = '#6366f1';
      const glowColor = '#38bdf8';
      setPixel(ctx, 2, 2, glowColor);
      setPixel(ctx, 13, 2, rivetColor);
      setPixel(ctx, 2, 13, rivetColor);
      setPixel(ctx, 13, 13, glowColor);
    }),
  );
}

export function getAllOfficeFloorTextures(): readonly THREE.CanvasTexture[] {
  return [0, 1, 2, 3, 4].map((id) => getFloorTexture(id));
}

// ============================================================================
// 2. WALL TEXTURE WITH SUBTLE PIXEL NOISE
// ============================================================================

export function getWallTexture(officeIdOrColor: number | string = 0): THREE.CanvasTexture {
  const baseColor =
    typeof officeIdOrColor === 'number'
      ? normalizeHex(OFFICES_BY_ID[Math.max(0, Math.min(4, Math.floor(officeIdOrColor)))]?.wallColor ?? '#cbd5e1')
      : normalizeHex(officeIdOrColor, '#cbd5e1');

  const key = `wall:${baseColor}`;

  return getCachedTexture(key, () =>
    createPixelTexture(16, (ctx, size) => {
      const rng = createSeededRng(key);

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (y === size - 1) {
            // Subtle baseboard shadow row at bottom
            setPixel(ctx, x, y, shiftColor(baseColor, -22));
          } else if (y === size - 2) {
            // Baseboard top lip highlight
            setPixel(ctx, x, y, shiftColor(baseColor, 10));
          } else {
            const noise = Math.floor((rng() - 0.5) * 16);
            setPixel(ctx, x, y, shiftColor(baseColor, noise));
          }
        }
      }
    }),
  );
}

// ============================================================================
// 3. WINDOW TEXTURE (FRAME + TRANSPARENT OR GLOWING GLASS)
// ============================================================================

export function getWindowTexture(variant: WindowTextureVariant = 'glow'): THREE.CanvasTexture {
  const key = `window:${variant}`;

  return getCachedTexture(key, () =>
    createPixelTexture(16, (ctx, size) => {
      const frameOuter = variant === 'orbital' ? '#1e1b4b' : '#334155';
      const frameInner = variant === 'orbital' ? '#4338ca' : '#64748b';
      const glassAlpha = variant === 'transparent' ? 0.48 : 1;
      const glintAlpha = variant === 'transparent' ? 0.82 : 1;

      // Fill glass backdrop
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const verticalT = y / (size - 1);
          const glassHex =
            variant === 'orbital'
              ? mixColors('#090d24', '#312e81', verticalT)
              : mixColors('#bae6fd', '#38bdf8', verticalT);
          const { r, g, b } = hexToRgb(glassHex);
          setPixel(ctx, x, y, rgbToCss(r, g, b, glassAlpha));
        }
      }

      // Diagonal reflection streaks / orbital stars
      if (variant === 'orbital') {
        const stars: readonly [number, number, string][] = [
          [3, 3, '#f8fafc'],
          [5, 8, '#38bdf8'],
          [11, 3, '#e0e7ff'],
          [12, 10, '#818cf8'],
          [4, 12, '#f8fafc'],
          [10, 12, '#38bdf8'],
        ];
        for (const [sx, sy, col] of stars) {
          setPixel(ctx, sx, sy, col);
        }
      } else {
        const glintColor = rgbToCss(240, 249, 255, glintAlpha);
        const streaks: readonly [number, number][] = [
          [3, 4],
          [4, 3],
          [3, 10],
          [4, 9],
          [5, 8],
          [10, 4],
          [11, 3],
          [10, 12],
          [11, 11],
          [12, 10],
        ];
        for (const [gx, gy] of streaks) {
          setPixel(ctx, gx, gy, glintColor);
        }
      }

      // Outer 2px frame (1px dark border + 1px inner bevel)
      for (let i = 0; i < size; i++) {
        setPixel(ctx, i, 0, frameOuter);
        setPixel(ctx, i, size - 1, frameOuter);
        setPixel(ctx, 0, i, frameOuter);
        setPixel(ctx, size - 1, i, frameOuter);
      }
      for (let i = 1; i < size - 1; i++) {
        setPixel(ctx, i, 1, frameInner);
        setPixel(ctx, i, size - 2, frameInner);
        setPixel(ctx, 1, i, frameInner);
        setPixel(ctx, size - 2, i, frameInner);
      }

      // Central vertical mullion & upper horizontal transom
      for (let y = 1; y < size - 1; y++) {
        setPixel(ctx, 7, y, frameOuter);
        setPixel(ctx, 8, y, frameInner);
      }
      for (let x = 1; x < size - 1; x++) {
        setPixel(ctx, x, 5, frameOuter);
      }
    }),
  );
}

// ============================================================================
// 4. DESK WOOD & LEG METAL TEXTURES
// ============================================================================

export function getDeskWoodTexture(variant: DeskWoodVariant = 'oak'): THREE.CanvasTexture {
  const key = `desk_wood:${variant}`;
  const palette: Record<DeskWoodVariant, string> = {
    oak: '#b98552',
    walnut: '#6e472b',
    tech_dark: '#27303f',
  };
  const baseColor = palette[variant];

  return getCachedTexture(key, () =>
    createPixelTexture(16, (ctx, size) => {
      const rng = createSeededRng(key);

      for (let y = 0; y < size; y++) {
        const streakBias = y % 5 === 0 ? -9 : y % 3 === 0 ? 6 : 0;
        for (let x = 0; x < size; x++) {
          const isEdgeHighlight = y === 0 || x === 0;
          const isEdgeShadow = y === size - 1 || x === size - 1;

          if (isEdgeHighlight) {
            setPixel(ctx, x, y, shiftColor(baseColor, 14));
          } else if (isEdgeShadow) {
            setPixel(ctx, x, y, shiftColor(baseColor, -18));
          } else {
            const grain = streakBias + Math.floor((rng() - 0.5) * 12);
            setPixel(ctx, x, y, shiftColor(baseColor, grain));
          }
        }
      }
    }),
  );
}

export function getDeskMetalTexture(variant: DeskMetalVariant = 'steel'): THREE.CanvasTexture {
  const key = `desk_metal:${variant}`;
  const palette: Record<DeskMetalVariant, string> = {
    steel: '#64748b',
    dark: '#334155',
    chrome: '#94a3b8',
  };
  const baseColor = palette[variant];

  return getCachedTexture(key, () =>
    createPixelTexture(16, (ctx, size) => {
      const rng = createSeededRng(key);

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          let highlight = 0;
          if (x === 0 || x === size - 1) {
            highlight = -20;
          } else if (x === 3 || x === 4) {
            highlight = 18;
          } else if (x === 11 || x === 12) {
            highlight = -10;
          }
          const brushNoise = Math.floor((rng() - 0.5) * 8);
          setPixel(ctx, x, y, shiftColor(baseColor, highlight + brushNoise));
        }
      }

      // Corner mounting bolts
      const boltColor = shiftColor(baseColor, -28);
      setPixel(ctx, 2, 2, boltColor);
      setPixel(ctx, 13, 2, boltColor);
      setPixel(ctx, 2, 13, boltColor);
      setPixel(ctx, 13, 13, boltColor);
    }),
  );
}

// ============================================================================
// 5. LAPTOP / MONITOR SCREEN WITH SCROLLING CODE LINES (LLM TINT)
// ============================================================================

interface CodeLinePattern {
  readonly indent: number;
  readonly segments: readonly number[];
}

const CODE_BUFFER_LINES: readonly CodeLinePattern[] = [
  { indent: 0, segments: [3, 4, 2] },
  { indent: 2, segments: [4, 3] },
  { indent: 4, segments: [2, 4] },
  { indent: 4, segments: [5, 2] },
  { indent: 2, segments: [2] },
  { indent: 0, segments: [] },
  { indent: 0, segments: [4, 2, 3] },
  { indent: 2, segments: [3, 5] },
  { indent: 2, segments: [2, 3, 2] },
  { indent: 4, segments: [4, 2] },
  { indent: 4, segments: [3, 3] },
  { indent: 2, segments: [2] },
  { indent: 0, segments: [] },
  { indent: 0, segments: [3, 5] },
  { indent: 2, segments: [4, 4] },
  { indent: 0, segments: [2, 3] },
] as const;

export function drawScreenCode(
  ctx: PixelDrawContext,
  size: number,
  llmTintColor = '#22c55e',
  scrollRow = 0,
): void {
  const tint = normalizeHex(llmTintColor, '#22c55e');
  const bezelColor = '#0b0f19';
  const bezelInner = '#1e293b';
  const screenBg = mixColors('#050811', tint, 0.12);
  const screenScanlineBg = mixColors('#080d1a', tint, 0.18);

  const primaryToken = tint;
  const brightToken = mixColors(tint, '#ffffff', 0.45);
  const mutedToken = mixColors(tint, '#0f172a', 0.45);
  const cursorColor = mixColors(tint, '#ffffff', 0.78);

  // Outer monitor bezel
  fillBox(ctx, 0, 0, size, size, bezelColor);
  for (let i = 1; i < size - 1; i++) {
    setPixel(ctx, i, 1, bezelInner);
    setPixel(ctx, 1, i, bezelInner);
  }

  // Screen background with subtle scanlines (1..size-2)
  for (let y = 1; y < size - 1; y++) {
    const rowBg = y % 2 === 0 ? screenBg : screenScanlineBg;
    fillBox(ctx, 1, y, size - 2, 1, rowBg);
  }

  const normalizedScroll = ((Math.floor(scrollRow) % CODE_BUFFER_LINES.length) + CODE_BUFFER_LINES.length) % CODE_BUFFER_LINES.length;

  // Render scrolling code lines on every 2nd pixel row inside viewport (y = 2..13)
  let lastTokenEndX = 2;
  let lastCodeY = 12;

  for (let py = 2; py <= size - 3; py += 2) {
    const lineIdx = (Math.floor((py - 2) / 2) + normalizedScroll) % CODE_BUFFER_LINES.length;
    const pattern = CODE_BUFFER_LINES[lineIdx];
    if (!pattern || pattern.segments.length === 0) {
      continue;
    }

    let cursorX = 2 + pattern.indent;
    for (let s = 0; s < pattern.segments.length; s++) {
      const segLen = pattern.segments[s] ?? 0;
      const tokenColor = s === 0 ? brightToken : s === 1 ? primaryToken : mutedToken;

      for (let dx = 0; dx < segLen && cursorX + dx < size - 2; dx++) {
        setPixel(ctx, cursorX + dx, py, tokenColor);
      }

      cursorX += segLen + 1;
      if (cursorX >= size - 2) {
        break;
      }
    }

    lastTokenEndX = Math.min(size - 3, cursorX);
    lastCodeY = py;
  }

  // Active vibe-coding cursor pixel + bottom-right monitor status LED
  setPixel(ctx, lastTokenEndX, lastCodeY, cursorColor);
  setPixel(ctx, size - 2, size - 1, primaryToken);
}

/**
 * Returns a cached 16x16 laptop/monitor screen texture tinted with the active LLM color.
 * Pass `scrollRow` (0..15) to animate scrolling lines of code across frames without reallocating.
 */
export function getScreenCodeTexture(
  llmTintColor = '#22c55e',
  scrollRow = 0,
): THREE.CanvasTexture {
  const tint = normalizeHex(llmTintColor, '#22c55e');
  const step = ((Math.floor(scrollRow) % 16) + 16) % 16;
  const key = `screen_code:${tint}:${step}`;

  return getCachedTexture(key, () =>
    createPixelTexture(16, (ctx, size) => {
      drawScreenCode(ctx, size, tint, step);
    }),
  );
}

// ============================================================================
// 6. SERVER RACK FRONT PANEL WITH PIXEL LEDS
// ============================================================================

export function getServerRackTexture(
  variant: ServerRackVariant = 'standard',
  ledPhase = 0,
): THREE.CanvasTexture {
  const phase = ((Math.floor(ledPhase) % 4) + 4) % 4;
  const key = `server_rack:${variant}:${phase}`;

  return getCachedTexture(key, () =>
    createPixelTexture(16, (ctx, size) => {
      const chassisDark = '#0f172a';
      const railColor = '#334155';
      const screwColor = '#64748b';
      const bladeBg = variant === 'quantum' ? '#1e1b4b' : '#1e293b';
      const ventDark = '#090d16';

      fillBox(ctx, 0, 0, size, size, chassisDark);

      // Left & right 2px rack mounting rails + bolts
      fillBox(ctx, 0, 0, 2, size, railColor);
      fillBox(ctx, size - 2, 0, 2, size, railColor);
      for (const sy of [1, 5, 9, 13]) {
        setPixel(ctx, 0, sy, screwColor);
        setPixel(ctx, size - 1, sy, screwColor);
      }

      // 4 horizontal server blades (each 3px tall, 1px gap)
      const bladeRows = [1, 5, 9, 13] as const;
      const mainLed =
        variant === 'quantum' ? '#38bdf8' : variant === 'overclock' ? '#f59e0b' : '#22c55e';
      const altLed =
        variant === 'quantum' ? '#a855f7' : variant === 'overclock' ? '#ef4444' : '#38bdf8';
      const dimLed = '#14532d';

      for (let b = 0; b < bladeRows.length; b++) {
        const topY = bladeRows[b] ?? 1;
        const bladeHeight = topY + 3 <= size ? 3 : 2;
        fillBox(ctx, 2, topY, size - 4, bladeHeight, bladeBg);

        // Ventilation grill slots on the right side
        for (let vx = 8; vx <= 12; vx += 2) {
          setPixel(ctx, vx, topY + 1, ventDark);
        }

        // Pixel activity LEDs on the left side
        const led1Active = (b + phase) % 3 !== 0;
        const led2Alert = (b + phase) % 4 === 1;

        setPixel(ctx, 3, topY + 1, led1Active ? mainLed : dimLed);
        setPixel(ctx, 5, topY + 1, led2Alert ? altLed : mainLed);
      }
    }),
  );
}

// ============================================================================
// 7. CARDBOARD BOX TEXTURE
// ============================================================================

export function getCardboardBoxTexture(face: CardboardFace = 'side'): THREE.CanvasTexture {
  const key = `cardboard:${face}`;
  const baseKraft = '#b88954';

  return getCachedTexture(key, () =>
    createPixelTexture(16, (ctx, size) => {
      const rng = createSeededRng(key);

      // Corrugated kraft paper base with subtle fiber noise
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const isBorder = x === 0 || y === 0 || x === size - 1 || y === size - 1;
          if (isBorder) {
            setPixel(ctx, x, y, shiftColor(baseKraft, -26));
          } else {
            const noise = Math.floor((rng() - 0.5) * 14);
            setPixel(ctx, x, y, shiftColor(baseKraft, noise));
          }
        }
      }

      const tapeColor = '#dfc89f';
      const seamDark = shiftColor(baseKraft, -36);

      if (face === 'top') {
        // Central flap seam + packing tape strip across top
        fillBox(ctx, 6, 1, 4, size - 2, tapeColor);
        for (let y = 1; y < size - 1; y++) {
          setPixel(ctx, 7, y, shiftColor(tapeColor, -10));
        }
        return;
      }

      // Side face: top flap overhang seam, short tape tab, and shipping label
      fillBox(ctx, 1, 3, size - 2, 1, seamDark);
      fillBox(ctx, 6, 1, 4, 4, tapeColor);

      // Small white shipping sticker with dark barcode pixels
      fillBox(ctx, 2, 10, 5, 4, '#f1f5f9');
      setPixel(ctx, 3, 11, '#334155');
      setPixel(ctx, 5, 11, '#334155');
      setPixel(ctx, 3, 12, '#64748b');
      setPixel(ctx, 4, 12, '#334155');
    }),
  );
}

// ============================================================================
// 8. WORKER PIXEL SHEET (SKIN / HAIR / HOODIE) + INDIVIDUAL WORKER TEXTURES
// ============================================================================

function resolveWorkerPalette(paletteOrIndex: number | WorkerPalette = 0): WorkerPalette {
  if (typeof paletteOrIndex === 'number') {
    const idx = ((Math.floor(paletteOrIndex) % WORKER_PALETTES.length) + WORKER_PALETTES.length) % WORKER_PALETTES.length;
    return WORKER_PALETTES[idx] ?? WORKER_PALETTES[0]!;
  }
  return paletteOrIndex;
}

/**
 * Unified 16x16 pixel sheet containing skin/face, hair, hoodie torso, sleeve, and plain skin swatches.
 * Regions match `WORKER_SHEET_REGIONS`.
 */
export function getWorkerSheetTexture(
  paletteOrIndex: number | WorkerPalette = 0,
): THREE.CanvasTexture {
  const palette = resolveWorkerPalette(paletteOrIndex);
  const skin = normalizeHex(palette.skinColor, '#f1c29b');
  const hair = normalizeHex(palette.hairColor, '#3b281e');
  const hoodie = normalizeHex(palette.hoodieColor, '#6366f1');
  const cord = normalizeHex(palette.drawstringColor ?? '#e2e8f0', '#e2e8f0');

  const key = `worker_sheet:${skin}:${hair}:${hoodie}:${cord}`;

  return getCachedTexture(key, () =>
    createPixelTexture(16, (ctx) => {
      const rng = createSeededRng(key);

      // 1) Top-left (0..7, 0..7): Skin + simple pixel face
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const shade = (y === 0 ? -8 : y === 7 ? -10 : 0) + Math.floor((rng() - 0.5) * 8);
          setPixel(ctx, x, y, shiftColor(skin, shade));
        }
      }
      // Hair fringe at top of face + eyes + subtle mouth
      fillBox(ctx, 0, 0, 8, 2, hair);
      setPixel(ctx, 2, 1, shiftColor(hair, 14));
      setPixel(ctx, 2, 4, '#1e293b');
      setPixel(ctx, 5, 4, '#1e293b');
      fillBox(ctx, 3, 6, 2, 1, shiftColor(skin, -28));

      // 2) Top-right (8..15, 0..7): Textured hair
      for (let y = 0; y < 8; y++) {
        for (let x = 8; x < 16; x++) {
          const strand = ((x + y) % 3 === 0 ? 12 : -8) + Math.floor((rng() - 0.5) * 10);
          setPixel(ctx, x, y, shiftColor(hair, strand));
        }
      }

      // 3) Bottom-left (0..7, 8..15): Hoodie front with drawstrings & kangaroo pocket
      for (let y = 8; y < 16; y++) {
        for (let x = 0; x < 8; x++) {
          const rib = y === 15 ? -18 : Math.floor((rng() - 0.5) * 10);
          setPixel(ctx, x, y, shiftColor(hoodie, rib));
        }
      }
      // Collar notch & white hoodie drawstrings
      fillBox(ctx, 3, 8, 2, 1, shiftColor(hoodie, -26));
      fillBox(ctx, 2, 9, 1, 3, cord);
      fillBox(ctx, 5, 9, 1, 3, cord);
      // Kangaroo pocket outline
      fillBox(ctx, 1, 13, 6, 2, shiftColor(hoodie, -14));

      // 4) Bottom-right top half (8..15, 8..11): Hoodie sleeve + cuff
      for (let y = 8; y < 12; y++) {
        for (let x = 8; x < 16; x++) {
          const cuff = y === 11 ? -18 : Math.floor((rng() - 0.5) * 10);
          setPixel(ctx, x, y, shiftColor(hoodie, cuff));
        }
      }

      // 5) Bottom-right bottom half (8..15, 12..15): Plain shaded skin (hands / neck)
      for (let y = 12; y < 16; y++) {
        for (let x = 8; x < 16; x++) {
          const shade = Math.floor((rng() - 0.5) * 8);
          setPixel(ctx, x, y, shiftColor(skin, shade));
        }
      }
    }),
  );
}

export function getWorkerSkinTexture(
  paletteOrColor: number | string | WorkerPalette = 0,
  withFace = true,
): THREE.CanvasTexture {
  const skin =
    typeof paletteOrColor === 'string'
      ? normalizeHex(paletteOrColor, '#f1c29b')
      : normalizeHex(resolveWorkerPalette(paletteOrColor).skinColor, '#f1c29b');
  const key = `worker_skin:${skin}:${withFace ? 'face' : 'plain'}`;

  return getCachedTexture(key, () =>
    createPixelTexture(16, (ctx, size) => {
      const rng = createSeededRng(key);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const edge = x === 0 || x === size - 1 || y === size - 1 ? -10 : 0;
          const noise = Math.floor((rng() - 0.5) * 8);
          setPixel(ctx, x, y, shiftColor(skin, edge + noise));
        }
      }

      if (withFace) {
        // Crisp 16x16 voxel face (eyes, whites, eyebrows, mouth)
        fillBox(ctx, 3, 6, 3, 1, shiftColor(skin, -34));
        fillBox(ctx, 10, 6, 3, 1, shiftColor(skin, -34));
        fillBox(ctx, 3, 7, 3, 2, '#f8fafc');
        fillBox(ctx, 10, 7, 3, 2, '#f8fafc');
        fillBox(ctx, 4, 7, 2, 2, '#1e293b');
        fillBox(ctx, 10, 7, 2, 2, '#1e293b');
        fillBox(ctx, 6, 12, 4, 1, shiftColor(skin, -30));
      }
    }),
  );
}

export function getWorkerHairTexture(
  paletteOrColor: number | string | WorkerPalette = 0,
): THREE.CanvasTexture {
  const hair =
    typeof paletteOrColor === 'string'
      ? normalizeHex(paletteOrColor, '#3b281e')
      : normalizeHex(resolveWorkerPalette(paletteOrColor).hairColor, '#3b281e');
  const key = `worker_hair:${hair}`;

  return getCachedTexture(key, () =>
    createPixelTexture(16, (ctx, size) => {
      const rng = createSeededRng(key);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const strand = ((x * 2 + y) % 4 === 0 ? 14 : -8) + Math.floor((rng() - 0.5) * 12);
          setPixel(ctx, x, y, shiftColor(hair, strand));
        }
      }
    }),
  );
}

export function getWorkerHoodieTexture(
  paletteOrColor: number | string | WorkerPalette = 0,
): THREE.CanvasTexture {
  const hoodie =
    typeof paletteOrColor === 'string'
      ? normalizeHex(paletteOrColor, '#6366f1')
      : normalizeHex(resolveWorkerPalette(paletteOrColor).hoodieColor, '#6366f1');
  const cord =
    typeof paletteOrColor === 'string'
      ? '#e2e8f0'
      : normalizeHex(resolveWorkerPalette(paletteOrColor).drawstringColor ?? '#e2e8f0', '#e2e8f0');
  const key = `worker_hoodie:${hoodie}:${cord}`;

  return getCachedTexture(key, () =>
    createPixelTexture(16, (ctx, size) => {
      const rng = createSeededRng(key);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const rib = y >= size - 2 ? -20 : Math.floor((rng() - 0.5) * 10);
          setPixel(ctx, x, y, shiftColor(hoodie, rib));
        }
      }

      // Neck seam, hoodie drawstrings & front kangaroo pocket
      fillBox(ctx, 6, 0, 4, 2, shiftColor(hoodie, -28));
      fillBox(ctx, 5, 2, 1, 5, cord);
      fillBox(ctx, 10, 2, 1, 5, cord);
      fillBox(ctx, 3, 10, 10, 4, shiftColor(hoodie, -14));
      fillBox(ctx, 3, 10, 10, 1, shiftColor(hoodie, -24));
    }),
  );
}
