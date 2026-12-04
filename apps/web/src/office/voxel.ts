import { BufferGeometry, Color, Float32BufferAttribute } from 'three';

/** One tile (1 world unit) = 16 voxels. */
export const VOXEL = 1 / 16;

/** Axis-aligned box in voxel units: x, y, z (min corner), w, h, d, color, flags. */
export interface Box {
  x: number; y: number; z: number; w: number; h: number; d: number;
  c: string;
  /** Unlit (screens, bulbs, glass). Goes to the emissive geometry. */
  glow?: boolean;
  /** Disable the subtle per-box color jitter. */
  flat?: boolean;
}

export const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: string, extra: Partial<Box> = {}): Box =>
  ({ x, y, z, w, h, d, c, ...extra });

/** Deterministic hash → [0,1). Gives hand-painted variation without textures. */
export function hash3(x: number, y: number, z: number): number {
  let h = (Math.imul(Math.floor(x * 7.13) | 0, 374761393) + Math.imul(Math.floor(y * 3.71) | 0, 668265263) + Math.imul(Math.floor(z * 5.17) | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Stylised baked face shading: reads as pixel-art light even before scene lighting.
const SHADE = { top: 1.0, bottom: 0.55, px: 0.86, nx: 0.8, pz: 0.92, nz: 0.74 };
// Bottom-edge darkening on side faces: cheap fake ambient occlusion.
const AO_BOTTOM = 0.82;

type Face = { n: [number, number, number]; shade: number; v: Array<[number, number, number]> };

function faces(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Face[] {
  return [
    { n: [0, 1, 0], shade: SHADE.top, v: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]] },
    { n: [0, -1, 0], shade: SHADE.bottom, v: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]] },
    { n: [1, 0, 0], shade: SHADE.px, v: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]] },
    { n: [-1, 0, 0], shade: SHADE.nx, v: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]] },
    { n: [0, 0, 1], shade: SHADE.pz, v: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]] },
    { n: [0, 0, -1], shade: SHADE.nz, v: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]] },
  ];
}

export interface BuiltGeometry {
  solid: BufferGeometry | null;
  glow: BufferGeometry | null;
}

/**
 * Merges boxes into (at most) two geometries with vertex colors: one lit, one unlit.
 * One draw call per object keeps the scene cheap on modest GPUs.
 */
export function buildVoxels(boxes: Box[], unit = VOXEL): BuiltGeometry {
  const make = (list: Box[]) => {
    if (!list.length) return null;
    const pos: number[] = [];
    const nor: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const tmp = new Color();
    for (const b of list) {
      const base = new Color(b.c);
      const jitter = b.flat || b.glow ? 1 : 0.94 + hash3(b.x, b.y, b.z) * 0.12;
      for (const f of faces(b.x * unit, b.y * unit, b.z * unit, (b.x + b.w) * unit, (b.y + b.h) * unit, (b.z + b.d) * unit)) {
        const start = pos.length / 3;
        for (const v of f.v) {
          pos.push(v[0], v[1], v[2]);
          nor.push(...f.n);
          const isSide = f.n[1] === 0;
          const ao = !b.glow && isSide && Math.abs(v[1] - b.y * unit) < 1e-6 ? AO_BOTTOM : 1;
          const s = b.glow ? 1 : f.shade * jitter * ao;
          tmp.copy(base).multiplyScalar(s);
          col.push(tmp.r, tmp.g, tmp.b);
        }
        idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  };
  return { solid: make(boxes.filter((b) => !b.glow)), glow: make(boxes.filter((b) => b.glow)) };
}

/** Footprint (voxel units) of a box list on the XZ plane. */
export function footprint(boxes: Box[]) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const b of boxes) {
    x0 = Math.min(x0, b.x); z0 = Math.min(z0, b.z);
    x1 = Math.max(x1, b.x + b.w); z1 = Math.max(z1, b.z + b.d);
  }
  return { x0, z0, x1, z1 };
}
