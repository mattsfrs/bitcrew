import { box, hash3, type Box } from './voxel';

/**
 * Original voxel furniture library (no third-party assets). Units: voxels (16 per tile).
 * Convention: footprint starts at (0,0,0); the object's "front" faces +Z.
 */
export const P = {
  oak: '#b07a4a', oakDark: '#8a5a34', oakLight: '#c99566', walnut: '#5e3b24',
  floorA: '#d9b98c', floorB: '#cfae80', floorC: '#c6a374', floorSeam: '#a8875e',
  wall: '#e9e1d3', wallShade: '#d8ceba', baseboard: '#6b5240', wallCap: '#b9ad99',
  metal: '#3a414b', metalLight: '#6b7480', plastic: '#e5e7eb', black: '#1b1f26', charcoal: '#2b3038',
  fabricBlue: '#3e5f8a', fabricDark: '#2e4766', cushion: '#5576a3',
  screen: '#7fd3ff', screenCode: '#a5f3c4', screenWarm: '#ffd59a', glass: '#bfe3f2', led: '#4ade80', ledBlue: '#60a5fa',
  terracotta: '#b8643f', terracottaDark: '#94502f', soil: '#4a3424',
  leaf1: '#5e9e4f', leaf2: '#3f7a3a', leaf3: '#7cb85f',
  grass: '#6fa456', grassDark: '#5a8c45', dirt: '#7a5a3e', dirtDark: '#5f452f', stone: '#9aa3ad', stoneDark: '#7d8690',
  rugA: '#2f4a5e', rugB: '#d9a85b', rugC: '#3b5b73',
  paper: '#f5f0e6', noteY: '#fde68a', noteP: '#f9a8d4', noteB: '#93c5fd', noteG: '#86efac',
  mug: '#60a5fa',
};

export function floorPlanks(tilesX: number, tilesZ: number): Box[] {
  const out: Box[] = [];
  const W = tilesX * 16;
  const D = tilesZ * 16;
  const plankW = 4;
  const plankL = 32;
  for (let z = 0; z < D; z += plankW) {
    const row = z / plankW;
    const offset = (row % 4) * 8;
    for (let x = -offset; x < W; x += plankL) {
      const x0 = Math.max(0, x);
      const x1 = Math.min(W, x + plankL);
      if (x1 - x0 <= 0) continue;
      const r = hash3(x, 0, z);
      const c = r < 0.33 ? P.floorA : r < 0.66 ? P.floorB : P.floorC;
      // tiny gap between planks = seams that read as pixel texture
      out.push(box(x0 + 0.15, -2, z + 0.15, x1 - x0 - 0.3, 2, plankW - 0.3, c));
    }
  }
  out.push(box(0, -2.2, 0, W, 2, D, P.floorSeam, { flat: true }));
  return out;
}

/** Diorama base: grass island + dirt/stone sides under the building. */
export function dioramaBase(tilesX: number, tilesZ: number, margin = 2, tufts = 70): Box[] {
  const m = margin * 16;
  const W = tilesX * 16 + m * 2;
  const D = tilesZ * 16 + m * 2;
  const out: Box[] = [
    box(-m, -6, -m, W, 3.6, D, P.grass),
    box(-m, -12, -m, W, 6, D, P.dirt),
    box(-m + 2, -16, -m + 2, W - 4, 4, D - 4, P.dirtDark),
    box(-4, -4, -4, tilesX * 16 + 8, 2.2, tilesZ * 16 + 8, P.stone),
  ];
  // grass tufts and pebbles (deterministic)
  for (let i = 0; i < tufts; i++) {
    const x = -m + hash3(i, 1, 2) * (W - 3);
    const z = -m + hash3(i, 3, 4) * (D - 3);
    const inside = x > -6 && x < tilesX * 16 + 6 && z > -6 && z < tilesZ * 16 + 6;
    if (inside) continue;
    const big = hash3(i, 5, 6) > 0.85;
    out.push(big ? box(x, -2.4, z, 2, 1, 2, P.stoneDark) : box(x, -2.4, z, 1, 1.2 + hash3(i, 7, 8), 1, hash3(i, 9, 9) > 0.5 ? P.grassDark : P.leaf3));
  }
  return out;
}

export interface WallSpec {
  length: number; // voxels
  height: number;
  thickness?: number;
  window?: { from: number; to: number; bottom: number; top: number };
}

/** Wall along +X, interior face at z = thickness (faces +Z). */
export function wall({ length, height, thickness = 4, window }: WallSpec): Box[] {
  const out: Box[] = [];
  const t = thickness;
  const solid = (x0: number, x1: number, y0: number, y1: number) => {
    if (x1 <= x0 || y1 <= y0) return;
    out.push(box(x0, y0, 0, x1 - x0, y1 - y0, t, P.wall));
  };
  if (window) {
    solid(0, window.from, 0, height);
    solid(window.to, length, 0, height);
    solid(window.from, window.to, 0, window.bottom);
    solid(window.from, window.to, window.top, height);
    const w = window.to - window.from;
    const h = window.top - window.bottom;
    // frame
    out.push(box(window.from - 1, window.bottom - 1, t - 0.5, w + 2, 1.2, 1.5, P.paper));
    out.push(box(window.from - 1, window.top - 0.2, t - 0.5, w + 2, 1.2, 1.5, P.paper));
    out.push(box(window.from - 1, window.bottom, t - 0.5, 1, h, 1.5, P.paper));
    out.push(box(window.to, window.bottom, t - 0.5, 1, h, 1.5, P.paper));
    out.push(box(window.from + w / 2 - 0.5, window.bottom, t / 2 - 0.5, 1, h, 1.5, P.paper));
    out.push(box(window.from, window.bottom + h / 2 - 0.5, t / 2 - 0.5, w, 1, 1.5, P.paper));
    // glass + sill
    out.push(box(window.from, window.bottom, t / 2 - 0.25, w, h, 0.5, P.glass, { glow: true }));
    out.push(box(window.from - 2, window.bottom - 1.8, t - 0.5, w + 4, 1, 3, P.oakLight));
  } else {
    solid(0, length, 0, height);
  }
  // baseboard and cap
  out.push(box(0, 0, t, length, 3, 0.6, P.baseboard));
  out.push(box(-0.5, height, -0.5, length + 1, 1, t + 1, P.wallCap));
  // subtle paint band
  out.push(box(0, 3, t, length, 0.4, 0.3, P.wallShade, { flat: true }));
  return out;
}

/** Cutaway version: low stub so the interior stays readable. */
export function wallStub(length: number, thickness = 4): Box[] {
  return [box(0, 0, 0, length, 5, thickness, P.wall), box(-0.5, 5, -0.5, length + 1, 0.8, thickness + 1, P.wallCap)];
}

export function desk(): Box[] {
  const W = 32, D = 16, H = 12;
  return [
    box(0, H - 1.5, 0, W, 1.5, D, P.oak),
    box(0.5, H - 2.5, 0.5, W - 1, 1, D - 1, P.oakDark),
    box(1, 0, 1, 2, H - 2.5, 2, P.metal), box(W - 3, 0, 1, 2, H - 2.5, 2, P.metal),
    box(1, 0, D - 3, 2, H - 2.5, 2, P.metal), box(W - 3, 0, D - 3, 2, H - 2.5, 2, P.metal),
    box(1, 2, 2, 2, 1, D - 4, P.metal), box(W - 3, 2, 2, 2, 1, D - 4, P.metal),
    // drawer unit
    box(21, 1, 2, 8, 8.5, 12, P.oakDark),
    box(21.5, 6, 13.9, 7, 0.3, 0.3, P.walnut), box(21.5, 3.2, 13.9, 7, 0.3, 0.3, P.walnut),
    box(24, 7.3, 14, 2, 0.6, 0.6, P.metalLight), box(24, 4.5, 14, 2, 0.6, 0.6, P.metalLight),
    // cable grommet
    box(15, H - 0.1, 1.5, 2, 0.2, 1, P.black),
  ];
}

/** Dual-monitor setup + keyboard, mouse, mug and lamp, positioned on a desk of height 12. */
export type WorkVariant = 'code' | 'design' | 'docs' | 'qa';
export function workstationProps(variant: WorkVariant = 'code'): Box[] {
  const y = 12;
  const screen = variant === 'code' ? P.screenCode : variant === 'design' ? '#f9a8d4' : variant === 'qa' ? '#86efac' : P.paper;
  const monitor = (x: number, tilt: number): Box[] => [
    box(x + 4.5, y, 4 + tilt, 4, 0.6, 3, P.charcoal),
    box(x + 6, y + 0.6, 5 + tilt, 1, 4, 1, P.charcoal),
    box(x, y + 3.5, 5.6 + tilt, 13, 8, 1, P.black),
    box(x + 0.7, y + 4.2, 6.6 + tilt, 11.6, 6.6, 0.15, P.screen, { glow: true }),
    // code lines on the screen
    ...[0, 1, 2, 3, 4].map((i) => box(x + 1.5 + (i % 2) * 1.5, y + 9.4 - i * 1.2, 6.8 + tilt, 4 + ((i * 3) % 5), 0.5, 0.05, variant === 'qa' && i === 2 ? '#f87171' : screen, { glow: true })),
  ];
  return [
    ...monitor(2.5, 0),
    ...monitor(16.5, 0),
    box(9, y, 10, 11, 0.6, 3.5, P.plastic),
    ...[0, 1, 2].map((r) => box(9.5, y + 0.6, 10.5 + r, 10, 0.2, 0.7, '#cbd5e1')),
    box(22, y, 11, 2, 0.8, 3, P.plastic),
    box(3, y, 11, 2.2, 3, 2.2, P.mug), box(5.2, y + 1, 11.6, 0.8, 1.4, 1, P.mug),
    box(3.3, y + 2.6, 11.3, 1.6, 0.4, 1.6, P.walnut),
    // desk lamp
    box(27.5, y, 2, 3, 0.8, 3, P.charcoal),
    box(28.5, y + 0.8, 3, 1, 6, 1, P.charcoal),
    box(26, y + 6.6, 2.5, 4.5, 2, 3.5, P.charcoal),
    box(26.5, y + 6.2, 3, 3.5, 0.5, 2.5, P.screenWarm, { glow: true }),
  ];
}

export function officeChair(fabricBlue: string = P.fabricBlue, cushion: string = P.cushion): Box[] {
  const P2 = { ...P, fabricBlue, cushion };
  return [
    box(2, 0, 7, 12, 1, 2, P.charcoal), box(7, 0, 2, 2, 1, 12, P.charcoal),
    box(1.5, 0, 6.5, 1, 1, 1, P.black), box(13.5, 0, 6.5, 1, 1, 1, P.black),
    box(6.5, 0, 1.5, 1, 1, 1, P.black), box(6.5, 0, 13.5, 1, 1, 1, P.black),
    box(7, 1, 7, 2, 5, 2, P.metalLight),
    box(3, 6, 3, 10, 2, 10, P2.fabricBlue),
    box(3.5, 7.6, 3.5, 9, 0.5, 9, P2.cushion),
    box(3, 8, 12, 10, 11, 2, P2.fabricBlue),
    box(4, 9, 11.6, 8, 9, 0.5, P2.cushion),
    box(1.8, 8, 5, 1.2, 4, 1.2, P.charcoal), box(13, 8, 5, 1.2, 4, 1.2, P.charcoal),
    box(1.5, 12, 4, 1.8, 0.8, 7, P.charcoal), box(12.7, 12, 4, 1.8, 0.8, 7, P.charcoal),
  ];
}

export function plant(size: 'small' | 'large' = 'large'): Box[] {
  const s = size === 'large' ? 1 : 0.7;
  const out: Box[] = [
    box(4, 0, 4, 8, 7 * s, 8, P.terracotta),
    box(3, 7 * s - 1, 3, 10, 1.5, 10, P.terracottaDark),
    box(5, 7 * s, 5, 6, 0.6, 6, P.soil),
    box(7.5, 7 * s, 7.5, 1, 6 * s, 1, P.leaf2),
  ];
  const leaves: Array<[number, number, number, number]> = [
    [3, 10, 5, 0], [9, 12, 7, 1], [5, 14, 4, 2], [7, 17, 8, 0], [4, 12, 9, 1], [10, 15, 4, 2], [6, 19, 6, 1], [8, 11, 2, 0], [2, 15, 8, 2],
  ];
  for (const [x, y, z, k] of leaves) {
    out.push(box(x, y * s, z, 4, 2.4, 3.4, [P.leaf1, P.leaf2, P.leaf3][k]!));
  }
  return out;
}

export function bookshelf(): Box[] {
  const W = 30, D = 8, H = 34;
  const out: Box[] = [
    box(0, 0, 0, 1.5, H, D, P.oakDark), box(W - 1.5, 0, 0, 1.5, H, D, P.oakDark),
    box(0, H - 1.5, 0, W, 1.5, D, P.oakDark), box(0, 0, 0, W, 1.5, D, P.oakDark),
    box(1.5, 1.5, 0, W - 3, H - 3, 0.8, P.walnut),
  ];
  const shelves = [9.5, 17.5, 25.5];
  for (const y of shelves) out.push(box(1.5, y, 0, W - 3, 1, D, P.oak));
  const colors = ['#c2410c', '#1d4ed8', '#15803d', '#a16207', '#7e22ce', '#be123c', '#0f766e', '#f5f0e6', '#334155'];
  [1.5, 10.5, 18.5, 26.5].forEach((y0, row) => {
    let x = 2;
    let i = 0;
    while (x < W - 3) {
      const r = hash3(row, i, 3);
      const w = 1.2 + Math.floor(r * 3) * 0.6;
      const h = 4.5 + hash3(i, row, 9) * 2.5;
      if (x + w > W - 2) break;
      if (r > 0.88) { x += 2; i++; continue; }
      out.push(box(x, y0, 1.5, w, Math.min(h, 7), D - 2.5, colors[Math.floor(hash3(i, row, 5) * colors.length)]!));
      x += w + 0.15;
      i++;
    }
  });
  return out;
}

export function serverRack(): Box[] {
  const out: Box[] = [box(0, 0, 0, 12, 30, 11, P.black), box(0.5, 1, 10.8, 11, 28, 0.4, P.charcoal)];
  for (let u = 0; u < 7; u++) {
    const y = 3 + u * 3.7;
    out.push(box(1.2, y, 11.1, 9.6, 3, 0.4, P.metal));
    out.push(box(2, y + 1.2, 11.5, 0.6, 0.6, 0.2, u % 3 === 0 ? P.ledBlue : P.led, { glow: true }));
    out.push(box(3, y + 1.2, 11.5, 0.6, 0.6, 0.2, P.led, { glow: true }));
    out.push(box(5, y + 1, 11.5, 5, 1, 0.2, P.charcoal));
  }
  return out;
}

export function rug(w = 48, d = 32): Box[] {
  return [
    box(0, 0, 0, w, 0.4, d, P.rugA),
    box(2, 0.4, 2, w - 4, 0.1, d - 4, P.rugC),
    box(3, 0.45, 3, w - 6, 0.1, 0.8, P.rugB), box(3, 0.45, d - 3.8, w - 6, 0.1, 0.8, P.rugB),
    box(3, 0.45, 3, 0.8, 0.1, d - 6, P.rugB), box(w - 3.8, 0.45, 3, 0.8, 0.1, d - 6, P.rugB),
  ];
}

/** Whiteboard mounted on a wall (front faces +Z). */
export function whiteboard(): Box[] {
  const out: Box[] = [
    box(0, 0, 0, 30, 18, 0.8, P.metalLight),
    box(0.8, 0.8, 0.8, 28.4, 16.4, 0.2, '#f8fafc'),
    box(0, -1.2, 0, 30, 1, 2.2, P.metalLight),
  ];
  const notes: Array<[number, number, string]> = [[2, 12, P.noteY], [6, 12.5, P.noteP], [10, 11.5, P.noteB], [2, 7, P.noteG], [6.5, 6.5, P.noteY], [11, 7, P.noteP]];
  for (const [x, y, c] of notes) out.push(box(x, y, 1, 3.4, 3.4, 0.2, c));
  // hand-drawn diagram strokes
  out.push(box(17, 12, 1, 9, 0.5, 0.1, '#2563eb'), box(17, 8, 1, 6, 0.5, 0.1, '#2563eb'), box(17, 8, 1, 0.5, 4.5, 0.1, '#2563eb'));
  out.push(box(20, 4, 1, 7, 0.5, 0.1, '#dc2626'), box(17, 2.5, 1, 4, 0.5, 0.1, '#16a34a'));
  return out;
}

export function wallClock(): Box[] {
  return [
    box(0, 0, 0, 6, 6, 0.8, P.charcoal), box(0.6, 0.6, 0.8, 4.8, 4.8, 0.2, P.paper),
    box(2.8, 2.8, 1, 0.5, 2.2, 0.1, P.black), box(2.8, 2.8, 1, 1.8, 0.5, 0.1, P.black),
  ];
}

export function poster(color = '#d9a85b'): Box[] {
  return [
    box(0, 0, 0, 10, 13, 0.5, P.walnut), box(0.6, 0.6, 0.5, 8.8, 11.8, 0.1, '#101419'),
    box(2, 6, 0.6, 6, 5, 0.1, color), box(2, 3.5, 0.6, 6, 0.8, 0.1, P.paper), box(2, 2, 0.6, 4, 0.8, 0.1, P.paper),
  ];
}

export function coffeeTable(): Box[] {
  return [box(0, 5, 0, 16, 1.2, 10, P.oakLight), box(1, 0, 1, 1.5, 5, 1.5, P.walnut), box(13.5, 0, 1, 1.5, 5, 1.5, P.walnut), box(1, 0, 7.5, 1.5, 5, 1.5, P.walnut), box(13.5, 0, 7.5, 1.5, 5, 1.5, P.walnut), box(3, 6.2, 3, 4, 0.6, 3, P.paper), box(10, 6.2, 4, 2, 2.4, 2, P.mug)];
}

export function armchair(): Box[] {
  return [
    box(0, 0, 0, 16, 6, 14, '#a35d3d'),
    box(1, 6, 1, 14, 2, 11, '#c0754f'),
    box(0, 6, 11, 16, 10, 3, '#a35d3d'),
    box(0, 6, 0, 2.5, 5, 11, '#94502f'), box(13.5, 6, 0, 2.5, 5, 11, '#94502f'),
    box(1, -0.01, 1, 1.5, 1, 1.5, P.walnut), box(13.5, -0.01, 1, 1.5, 1, 1.5, P.walnut),
  ];
}

export function floorLamp(): Box[] {
  return [box(0, 0, 0, 5, 0.8, 5, P.charcoal), box(2, 0.8, 2, 1, 24, 1, P.charcoal), box(-0.5, 24, -0.5, 6, 5, 6, '#f5e6c8'), box(0.5, 23.6, 0.5, 4, 0.5, 4, P.screenWarm, { glow: true })];
}

// ───────────────────────── Phase 4: full office library (original, procedural) ─────────────────────────

export const shade = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
};

/** Generic plank floor (W, D in voxels). */
export function plankFloor(W: number, D: number, colors: string[], seam: string, plankW = 4, plankL = 32): Box[] {
  const out: Box[] = [];
  for (let z = 0; z < D; z += plankW) {
    const row = z / plankW;
    const offset = (row % 4) * (plankL / 4);
    for (let x = -offset; x < W; x += plankL) {
      const x0 = Math.max(0, x), x1 = Math.min(W, x + plankL);
      if (x1 - x0 <= 0) continue;
      const c = colors[Math.floor(hash3(x, 1, z) * colors.length)]!;
      out.push(box(x0 + 0.15, -2, z + 0.15, x1 - x0 - 0.3, 2, Math.min(plankW, D - z) - 0.3, c));
    }
  }
  out.push(box(0, -2.2, 0, W, 2, D, seam, { flat: true }));
  return out;
}

/** Tile / carpet floor. `checker` alternates colors; otherwise deterministic variation. */
export function tileFloor(W: number, D: number, size: number, colors: string[], seam: string, checker = false, gap = 0.2): Box[] {
  const out: Box[] = [];
  for (let z = 0; z < D; z += size) for (let x = 0; x < W; x += size) {
    const i = x / size + z / size;
    const c = checker ? colors[i % colors.length]! : colors[Math.floor(hash3(x, 2, z) * colors.length)]!;
    out.push(box(x + gap, -2, z + gap, Math.min(size, W - x) - gap * 2, 2, Math.min(size, D - z) - gap * 2, c, { flat: checker }));
  }
  out.push(box(0, -2.2, 0, W, 2, D, seam, { flat: true }));
  return out;
}

export function kanbanBoard(): Box[] {
  const out: Box[] = [box(0, 0, 0, 34, 18, 0.8, P.metalLight), box(0.8, 0.8, 0.8, 32.4, 16.4, 0.2, '#f8fafc'), box(0, -1.2, 0, 34, 1, 2.2, P.metalLight)];
  const heads = [P.noteB, P.noteY, P.noteG];
  const counts = [3, 2, 2];
  for (let c = 0; c < 3; c++) {
    const x = 1.6 + c * 10.8;
    out.push(box(x, 14.4, 1, 9.6, 1.4, 0.2, heads[c]!));
    if (c < 2) out.push(box(x + 10.05, 1.4, 1, 0.3, 14.6, 0.12, '#cbd5e1'));
    for (let n = 0; n < counts[c]!; n++) out.push(box(x + 0.8 + (n % 2) * 4.4, 9.6 - Math.floor(n / 2) * 4.4 - (n === 2 ? 0 : 0), 1, 3.6, 3.4, 0.2, [P.noteY, P.noteP, P.noteB, P.noteG][(c + n) % 4]!));
  }
  return out;
}

export function moodBoard(): Box[] {
  const out: Box[] = [box(0, 0, 0, 30, 18, 0.8, P.walnut), box(0.8, 0.8, 0.8, 28.4, 16.4, 0.2, '#c8a27a')];
  const sw = ['#f472b6', '#a78bfa', '#60a5fa', '#fbbf24', '#34d399', '#f87171'];
  sw.forEach((c, i) => out.push(box(2 + i * 4.4, 13, 1, 3.4, 3.4, 0.2, c)));
  out.push(box(2, 2.5, 1, 11, 8.5, 0.2, P.paper), box(3, 4, 1.2, 9, 5.5, 0.1, '#93c5fd'), box(4, 4, 1.25, 4, 3, 0.1, '#86efac'));
  out.push(box(15, 2.5, 1, 12.5, 8.5, 0.2, P.paper), box(16, 8, 1.2, 10.5, 1.4, 0.1, '#1b1f26'), box(16, 5.5, 1.2, 7, 0.8, 0.1, '#94a3b8'), box(16, 3.6, 1.2, 4.5, 1.4, 0.1, '#a78bfa'));
  return out;
}

export function easel(): Box[] {
  return [
    box(1, 0, 6, 1, 26, 1, P.oak), box(10, 0, 6, 1, 26, 1, P.oak), box(5.5, 0, 0, 1, 24, 1, P.oakDark),
    box(0, 10, 7, 12, 1, 2.4, P.oak),
    box(0.5, 11, 7.6, 11, 13, 0.6, P.paper),
    box(2, 18, 8.25, 5, 4, 0.1, '#f472b6'), box(5, 14, 8.25, 5, 5, 0.1, '#a78bfa'), box(2, 13, 8.25, 3, 2.5, 0.1, '#60a5fa'),
  ];
}

export function beanbag(c: string): Box[] {
  return [box(0, 0, 0, 13, 5, 13, c), box(1, 5, 1, 11, 2.5, 9, shade(c, 1.15)), box(0.5, 5, 9, 12, 7, 4, c), box(2, 10, 9.5, 9, 3, 3, shade(c, 1.1))];
}

export function fileCabinet(): Box[] {
  const out: Box[] = [box(0, 0, 0, 10, 16, 9, '#8b95a1'), box(-0.2, 16, -0.2, 10.4, 0.6, 9.4, '#6b7480')];
  for (let i = 0; i < 3; i++) {
    out.push(box(0.6, 0.8 + i * 5, 9, 8.8, 4.4, 0.3, '#9aa4af'));
    out.push(box(3.5, 3.6 + i * 5, 9.3, 3, 0.6, 0.5, P.metal));
  }
  out.push(box(2, 16.6, 2, 5, 1.2, 4, P.paper), box(2.4, 17.8, 2.4, 4.4, 0.6, 3.4, P.noteY));
  return out;
}

export function deviceTable(): Box[] {
  return [
    box(0, 10, 0, 26, 1.2, 12, P.oakLight), box(1, 0, 1, 1.5, 10, 1.5, P.charcoal), box(23.5, 0, 1, 1.5, 10, 1.5, P.charcoal), box(1, 0, 9.5, 1.5, 10, 1.5, P.charcoal), box(23.5, 0, 9.5, 1.5, 10, 1.5, P.charcoal),
    // phones + tablet on stands, screens show static test rows (decor, not live data)
    box(3, 11.2, 3, 3, 5, 1, P.black), box(3.3, 11.8, 4, 2.4, 4, 0.1, P.screen, { glow: true }),
    box(8, 11.2, 3, 3, 5, 1, P.black), box(8.3, 11.8, 4, 2.4, 4, 0.1, '#86efac', { glow: true }),
    box(14, 11.2, 2.5, 9, 7, 1, P.black), box(14.4, 11.8, 3.5, 8.2, 6, 0.1, P.screen, { glow: true }),
    box(15.2, 15, 3.6, 5, 0.6, 0.05, '#86efac', { glow: true }), box(15.2, 13.6, 3.6, 4, 0.6, 0.05, '#f87171', { glow: true }),
    box(5, 11.2, 7, 6, 0.8, 3, P.plastic),
  ];
}

/** CEO desk: visitor side faces -Z (modesty panel), CEO sits on +Z side. */
export function execDesk(): Box[] {
  const W = 40, D = 18, H = 12;
  return [
    box(0, H - 1.6, 0, W, 1.6, D, P.walnut), box(0.6, H - 2.4, 0.6, W - 1.2, 0.8, D - 1.2, shade(P.walnut, 0.8)),
    box(0, 0, 0, 3, H - 1.6, D, P.walnut), box(W - 3, 0, 0, 3, H - 1.6, D, P.walnut),
    box(3, 2, 0.5, W - 6, H - 3.6, 1.5, shade(P.walnut, 0.85)),
    box(26, 0, 6, 11, 9, 11, shade(P.walnut, 0.9)), box(27, 5, 17, 9, 0.3, 0.3, P.oakLight),
    // laptop (screen faces the CEO, +Z), nameplate, lamp, trophy, documents
    box(14, H, 9, 12, 0.6, 7, '#9ca3af'), box(14, H, 8, 12, 8, 0.8, '#9ca3af'), box(14.6, H + 0.6, 8.8, 10.8, 6.8, 0.1, P.screen, { glow: true }),
    box(16, H, 2, 9, 2.4, 2, '#d9a85b'), box(16.5, H + 0.6, 1.9, 8, 1.2, 0.1, '#1b1f26'),
    box(3, H, 3, 3, 0.8, 3, '#d9a85b'), box(4, H + 0.8, 4, 1, 7, 1, '#d9a85b'), box(2, H + 7, 2.5, 5, 3, 4, '#14532d'), box(2.5, H + 6.7, 3, 4, 0.4, 3, P.screenWarm, { glow: true }),
    box(31, H, 3, 4, 1, 4, '#4b5563'), box(32, H + 1, 4, 2, 3, 2, '#fbbf24'), box(31.5, H + 4, 3.5, 3, 2, 3, '#fbbf24'),
    box(28, H, 10, 7, 0.6, 5, P.paper), box(28.4, H + 0.6, 10.3, 6.2, 0.3, 4.4, '#f8fafc'),
  ];
}

/** Sofa: back on +Z, faces -Z. */
export function sofa(c: string, W = 44): Box[] {
  const dark = shade(c, 0.85), light = shade(c, 1.12);
  const out: Box[] = [box(0, 1, 0, W, 5, 14, c), box(0, 6, 10, W, 10, 4, c), box(0, 6, 0, 3.4, 6, 14, dark), box(W - 3.4, 6, 0, 3.4, 6, 14, dark)];
  const n = Math.max(2, Math.round((W - 7) / 13));
  const cw = (W - 7) / n;
  for (let i = 0; i < n; i++) out.push(box(3.6 + i * cw, 6, 0.6, cw - 0.4, 2.4, 9.6, light), box(3.6 + i * cw, 8, 9, cw - 0.4, 7, 1.6, light));
  out.push(box(1, 0, 1, 1.5, 1, 1.5, P.walnut), box(W - 2.5, 0, 1, 1.5, 1, 1.5, P.walnut), box(1, 0, 11.5, 1.5, 1, 1.5, P.walnut), box(W - 2.5, 0, 11.5, 1.5, 1, 1.5, P.walnut));
  out.push(box(6, 8.4, 6.5, 6, 5, 3, '#fbbf24'));
  return out;
}

export function meetingTable(W = 64, D = 28): Box[] {
  const out: Box[] = [
    box(0, 10.5, 0, W, 1.5, D, P.oakLight), box(0.6, 9.8, 0.6, W - 1.2, 0.7, D - 1.2, P.oak),
    box(10, 0, D / 2 - 4, 6, 10, 8, P.charcoal), box(W - 16, 0, D / 2 - 4, 6, 10, 8, P.charcoal),
    box(7, 0, D / 2 - 6, 12, 0.8, 12, P.charcoal), box(W - 19, 0, D / 2 - 6, 12, 0.8, 12, P.charcoal),
    box(W / 2 - 4, 12, D / 2 - 2, 8, 0.8, 4, P.charcoal), box(W / 2 - 3, 12.8, D / 2 - 1, 1, 0.3, 1, P.led, { glow: true }),
  ];
  const spots = [W * 0.2, W * 0.5, W * 0.8];
  spots.forEach((x, i) => {
    out.push(box(x - 3, 12, 2.5, 6, 0.4, 4.5, i === 1 ? P.paper : '#cbd5e1'), box(x - 3, 12, D - 7, 6, 0.4, 4.5, i === 0 ? '#9ca3af' : P.paper));
    out.push(box(x + 4, 12, 3, 1.6, 4, 1.6, '#93c5fd'));
  });
  return out;
}

/** TV on a stand, screen faces +Z. Shows a static logo (decor, never data). */
export function tvStand(): Box[] {
  return [
    box(2, 0, 0, 6, 1, 6, P.charcoal), box(24, 0, 0, 6, 1, 6, P.charcoal), box(4, 1, 2, 2, 14, 2, P.charcoal), box(26, 1, 2, 2, 14, 2, P.charcoal),
    box(0, 14, 2.5, 32, 18, 1.2, P.black), box(1, 15, 3.7, 30, 16, 0.12, '#1e293b'),
    box(13, 20, 3.85, 2, 6, 0.1, '#8b7cf6', { glow: true }), box(17, 20, 3.85, 2, 6, 0.1, '#8b7cf6', { glow: true }), box(15, 23, 3.85, 2, 1.6, 0.1, '#8b7cf6', { glow: true }),
  ];
}

/** Kitchen counter (faces +Z) with sink, microwave and coffee machine. */
export function kitchenCounter(len = 64): Box[] {
  const out: Box[] = [
    box(0, 0.6, 0, len, 12.4, 12, '#e7e2d8'), box(0.5, 0, 0.5, len - 1, 0.6, 11, P.charcoal),
    box(-0.5, 13, -0.5, len + 1, 1.2, 13, '#4b5563'),
    box(0, 14.2, 0, len, 7, 0.8, '#9fc5c0'),
    box(8, 13.7, 3, 13, 0.5, 7, P.metalLight), box(9, 13.9, 4, 11, 0.4, 5, '#4b5563'), box(13.5, 14.2, 1, 1.4, 5, 1.4, P.metalLight), box(13.5, 18.4, 1, 1.4, 1, 4, P.metalLight),
    box(len - 32, 14.2, 1, 15, 8, 9.5, '#d1d5db'), box(len - 31, 15, 10.5, 9, 6, 0.2, '#1f2937'), box(len - 21, 15, 10.5, 3, 6, 0.2, '#9ca3af'),
    box(len - 14, 14.2, 1.5, 9, 11, 8, P.black), box(len - 12, 18, 6, 5, 2, 4, P.charcoal), box(len - 11, 14.2, 7, 3, 2.4, 3, P.paper), box(len - 7, 22, 9.6, 0.8, 0.8, 0.2, P.led, { glow: true }),
  ];
  for (let x = 2; x < len - 4; x += 15) out.push(box(x, 2, 12, 13, 9.5, 0.3, '#f2eee6'), box(x + 5.5, 9, 12.3, 3, 0.6, 0.4, P.metal));
  return out;
}

export function fridge(): Box[] {
  return [box(0, 0, 0, 14, 30, 12, '#e5e7eb'), box(0.3, 18, 12, 13.4, 0.4, 0.2, '#9ca3af'), box(11, 20, 12.1, 1, 6, 0.7, P.metal), box(11, 9, 12.1, 1, 7, 0.7, P.metal), box(3, 24, 12.05, 4, 3, 0.1, P.noteY), box(4, 22, 12.05, 3, 2, 0.1, P.noteP)];
}

export function waterDispenser(): Box[] {
  return [box(0, 0, 0, 8, 14, 8, '#e5e7eb'), box(1.5, 14, 1.5, 5, 8, 5, '#93c5fd'), box(2.5, 22, 2.5, 3, 1, 3, P.ledBlue), box(1.5, 8, 8, 1.4, 1.4, 0.6, P.ledBlue), box(4.6, 8, 8, 1.4, 1.4, 0.6, '#f87171')];
}

export function roundTable(c: string = P.oakLight): Box[] {
  return [box(4, 0, 4, 8, 0.8, 8, P.charcoal), box(7, 0.8, 7, 2, 10.2, 2, P.charcoal), box(0, 11, 1, 16, 1.2, 14, c), box(1, 11, 0, 14, 1.2, 16, c), box(4, 12.2, 5, 2.2, 2.6, 2.2, P.mug), box(10, 12.2, 9, 2.2, 2.6, 2.2, '#f472b6')];
}

export function stool(c = '#c0754f'): Box[] {
  return [box(1.5, 0, 1.5, 4, 0.6, 4, P.charcoal), box(3, 0.6, 3, 1, 7.4, 1, P.charcoal), box(0, 8, 0, 7, 1.6, 7, c)];
}

/** Toilet, front faces +Z. */
export function toilet(): Box[] {
  return [box(1, 0, 0, 8, 13, 4, '#f3f4f6'), box(0.6, 13, -0.2, 8.8, 0.8, 4.4, '#e5e7eb'), box(1.5, 0, 4, 7, 7, 8, '#f9fafb'), box(1.2, 7, 4.2, 7.6, 0.8, 8.2, '#d1d5db')];
}

/** Vanity with sink and mirror, front faces +Z. */
export function sinkVanity(): Box[] {
  return [
    box(0, 0, 0, 16, 12, 9, P.oakDark), box(0.5, 1, 9, 7, 10, 0.3, P.oak), box(8.5, 1, 9, 7, 10, 0.3, P.oak),
    box(-0.3, 12, -0.3, 16.6, 1, 9.6, '#e5e7eb'), box(4, 12.6, 2.5, 8, 0.6, 5, '#94a3b8'), box(7.5, 13, 0.6, 1, 3, 1, P.metalLight),
    box(0.4, 16.4, -0.2, 15.2, 13.2, 0.6, P.charcoal), box(1, 17, 0.4, 14, 12, 0.15, P.glass, { glow: true }),
  ];
}

/** Reception desk; visitors on +Z side, brand accent stripe. */
export function receptionDesk(): Box[] {
  return [
    box(0, 0, 10, 44, 14, 4, '#e9e1d3'), box(0, 5.5, 13.9, 44, 1.6, 0.4, '#8b7cf6', { glow: true }),
    box(-1, 14, 8.5, 46, 1.2, 6.5, P.oakLight),
    box(0, 0, 0, 3, 10, 10, '#d8ceba'), box(41, 0, 0, 3, 10, 10, '#d8ceba'), box(0, 10, 0, 44, 1, 10, P.oak),
    box(16, 11, 2, 13, 8, 1, P.black), box(16.6, 11.6, 3, 11.8, 6.6, 0.1, P.screen, { glow: true }), box(21.5, 11, 3, 2, 1, 3, P.charcoal),
    box(4, 15.2, 10, 3, 1, 3, P.metalLight), box(5, 16.2, 11, 1, 0.6, 1, '#fbbf24'),
    box(34, 15.2, 9.5, 6, 3, 5, P.terracotta), box(35, 18, 10.5, 4, 3, 3, P.leaf1),
  ];
}

/** Free-standing brand totem with the original Bitcrew "B" mark. Faces +Z. */
export function logoTotem(): Box[] {
  const a = '#8b7cf6';
  const out: Box[] = [box(0, 0, 0, 30, 34, 6, '#1b1f26'), box(-0.5, 34, -0.5, 31, 1, 7, P.charcoal), box(-1, 0, -1, 32, 1, 8, P.charcoal)];
  // Pixel "B": stem, three bars and the two bowls' right edges (~12×16, centred on the 30-wide totem).
  const g = { glow: true };
  out.push(box(9, 12, 6, 3, 16, 0.6, a, g));
  out.push(box(12, 26, 6, 6, 2, 0.6, a, g), box(12, 19, 6, 6, 2, 0.6, a, g), box(12, 12, 6, 7, 2, 0.6, a, g));
  out.push(box(18, 21, 6, 2.5, 5, 0.6, a, g), box(19, 14, 6, 2.5, 5, 0.6, a, g));
  out.push(box(6, 6, 6, 18, 1.4, 0.4, P.paper, { glow: true }), box(9, 3.6, 6, 12, 1, 0.4, '#9ca3af'));
  return out;
}

/** Bench: back on +Z, faces -Z. */
export function bench(c: string = P.oak): Box[] {
  const out: Box[] = [box(2, 0, 2, 2, 7, 7, P.charcoal), box(26, 0, 2, 2, 7, 7, P.charcoal), box(2, 7, 7.5, 2, 9, 1.5, P.charcoal), box(26, 7, 7.5, 2, 9, 1.5, P.charcoal)];
  for (let i = 0; i < 3; i++) out.push(box(0, 7, 0.4 + i * 2.6, 30, 1.2, 2.2, c));
  out.push(box(0, 10.5, 8.6, 30, 2, 1, c), box(0, 13.5, 8.6, 30, 2, 1, c));
  return out;
}

export function lampPost(): Box[] {
  return [box(0, 0, 0, 5, 1, 5, P.charcoal), box(2, 1, 2, 1, 30, 1, P.charcoal), box(0.5, 31, 0.5, 4, 4, 4, '#3a414b'), box(1, 31.5, 1, 3, 3, 3, P.screenWarm, { glow: true }), box(0, 35, 0, 5, 1, 5, P.charcoal)];
}

export function bush(seed = 0): Box[] {
  const g = [P.leaf1, P.leaf2, P.leaf3];
  return [box(0, 0, 0, 12, 6, 10, g[seed % 3]!), box(2, 5, 1, 8, 4, 8, g[(seed + 1) % 3]!), box(6, 3, 5, 6, 4, 6, g[(seed + 2) % 3]!)];
}

/** Whiteboard on wheels, board faces +Z. */
export function whiteboardStand(): Box[] {
  return [
    ...whiteboard().map((b) => ({ ...b, y: b.y + 12, z: b.z + 3 })),
    box(-1, 0, 0, 4, 1, 7, P.metalLight), box(27, 0, 0, 4, 1, 7, P.metalLight),
    box(0.5, 1, 2.5, 1.2, 29, 1.2, P.metalLight), box(28.3, 1, 2.5, 1.2, 29, 1.2, P.metalLight),
  ];
}

export function waitingChair(c = '#3e5f8a'): Box[] {
  return [box(1, 0, 1, 1.2, 6, 1.2, P.charcoal), box(9.8, 0, 1, 1.2, 6, 1.2, P.charcoal), box(1, 0, 9, 1.2, 6, 1.2, P.charcoal), box(9.8, 0, 9, 1.2, 6, 1.2, P.charcoal), box(0, 6, 0, 12, 2, 11, c), box(0, 8, 9, 12, 9, 2, c)];
}

export function stallPartition(len: number): Box[] {
  return [box(0, 1, 0, len, 22, 1, '#94a3b8'), box(len - 1, 0, -0.5, 1.5, 24, 2, P.metalLight)];
}
