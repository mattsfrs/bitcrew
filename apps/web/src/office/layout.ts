import { box, footprint, type Box } from './voxel';
import * as M from './models';
import { P } from './models';
import { NavGrid, type InteractionPoint, type Vec2 } from './nav';

/** Rotates a box list by quarter turns around Y (q=1: front +Z → +X) and re-normalises to start at 0. */
export function rotateBoxes(boxes: Box[], q: number): Box[] {
  let out = boxes.map((b) => ({ ...b }));
  for (let i = 0; i < ((q % 4) + 4) % 4; i++) {
    out = out.map((b) => ({ ...b, x: b.z, z: -(b.x + b.w), w: b.d, d: b.w }));
    const minZ = Math.min(...out.map((b) => b.z));
    const minX = Math.min(...out.map((b) => b.x));
    out = out.map((b) => ({ ...b, z: b.z - minZ, x: b.x - minX }));
  }
  return out;
}

/** Whole building, in tiles (1 tile = 16 voxels). */
export const BUILDING = { w: 30, d: 18, wallH: 40, doorH: 28, stubH: 6, t: 4 };
export const CENTER: Vec2 = { x: BUILDING.w / 2, z: BUILDING.d / 2 };

export type RoomId = 'product' | 'design' | 'engineering' | 'qa' | 'ceo' | 'meeting' | 'kitchen' | 'bath' | 'lounge' | 'reception' | 'corridor';
export interface RoomDef { id: RoomId; name: string; x0: number; z0: number; x1: number; z1: number; floor: (W: number, D: number) => Box[] }

const carpet = (cs: string[], seam: string) => (W: number, D: number) => M.tileFloor(W, D, 8, cs, seam, false, 0.08);
export const ROOMS: RoomDef[] = [
  { id: 'product', name: 'Produto', x0: 0, z0: 0, x1: 7, z1: 8, floor: carpet(['#3b4a63', '#38465e', '#3f4f69'], '#2c384b') },
  { id: 'design', name: 'Design', x0: 7, z0: 0, x1: 14, z1: 8, floor: (W, D) => M.plankFloor(W, D, ['#e6cfa6', '#dcc497', '#e9d5b0'], '#bfa47a') },
  { id: 'engineering', name: 'Engenharia', x0: 14, z0: 0, x1: 22, z1: 8, floor: (W, D) => M.plankFloor(W, D, [P.floorA, P.floorB, P.floorC], P.floorSeam) },
  { id: 'qa', name: 'Qualidade', x0: 22, z0: 0, x1: 30, z1: 8, floor: (W, D) => M.tileFloor(W, D, 16, ['#9fb59a', '#a7bca2', '#98ae93'], '#7d917a') },
  { id: 'corridor', name: 'Corredor', x0: 0, z0: 8, x1: 30, z1: 10, floor: (W, D) => M.tileFloor(W, D, 16, ['#c9c5bd', '#c3bfb6', '#cdc9c1'], '#a9a49b') },
  { id: 'ceo', name: 'Sala do CEO', x0: 0, z0: 10, x1: 7, z1: 18, floor: (W, D) => M.plankFloor(W, D, ['#6e4a30', '#664428', '#734f35'], '#4a3020') },
  { id: 'meeting', name: 'Reuniões', x0: 7, z0: 10, x1: 13, z1: 18, floor: carpet(['#4a5361', '#465060', '#4e5766'], '#363d48') },
  { id: 'kitchen', name: 'Copa', x0: 13, z0: 10, x1: 18, z1: 18, floor: (W, D) => M.tileFloor(W, D, 8, ['#e8e4dc', '#6f9c97'], '#b5b0a6', true) },
  { id: 'bath', name: 'Banheiros', x0: 18, z0: 10, x1: 20, z1: 18, floor: (W, D) => M.tileFloor(W, D, 8, ['#cfe0ea', '#c4d7e2'], '#9fb3bf') },
  { id: 'lounge', name: 'Lounge', x0: 20, z0: 10, x1: 25, z1: 18, floor: carpet(['#b49a7a', '#ad9372', '#b9a081'], '#8f7759') },
  { id: 'reception', name: 'Recepção', x0: 25, z0: 10, x1: 30, z1: 18, floor: (W, D) => M.tileFloor(W, D, 16, ['#d9d6cf', '#d3d0c8', '#dedbd4'], '#b3afa6') },
];
export const roomById = (id: RoomId) => ROOMS.find((r) => r.id === id)!;
export function roomAt(p: Vec2): RoomDef | null {
  return ROOMS.find((r) => p.x >= r.x0 && p.x < r.x1 && p.z >= r.z0 && p.z < r.z1) ?? null;
}

// ─────────────────────────── walls ───────────────────────────
export interface Opening { from: number; to: number; kind: 'door' | 'open' | 'window' }
export interface WallSeg { id: string; axis: 'x' | 'z'; line: number; from: number; to: number; outward?: [number, number]; openings: Opening[] }

const W = (from: number, to: number): Opening => ({ from, to, kind: 'window' });
const D = (from: number, to: number): Opening => ({ from, to, kind: 'door' });
const O = (from: number, to: number): Opening => ({ from, to, kind: 'open' });

export const WALLS: WallSeg[] = [
  // exterior
  { id: 'n', axis: 'x', line: 0, from: 0, to: 30, outward: [0, -1], openings: [W(1, 2.9), W(9.5, 11.4), W(15, 16.9), W(25.5, 27.4)] },
  { id: 's', axis: 'x', line: 18, from: 0, to: 30, outward: [0, 1], openings: [W(1.5, 3.4), W(9, 10.9), W(21.2, 23.1), D(26.5, 28)] },
  { id: 'w1', axis: 'z', line: 0, from: 0, to: 8, outward: [-1, 0], openings: [W(1.2, 3.1)] },
  { id: 'w2', axis: 'z', line: 0, from: 8, to: 10, outward: [-1, 0], openings: [] },
  { id: 'w3', axis: 'z', line: 0, from: 10, to: 18, outward: [-1, 0], openings: [W(14.2, 16.1)] },
  { id: 'e1', axis: 'z', line: 30, from: 0, to: 8, outward: [1, 0], openings: [W(0.8, 2.6)] },
  { id: 'e2', axis: 'z', line: 30, from: 8, to: 10, outward: [1, 0], openings: [] },
  { id: 'e3', axis: 'z', line: 30, from: 10, to: 18, outward: [1, 0], openings: [W(13, 14.9)] },
  // corridor
  { id: 'c8', axis: 'x', line: 8, from: 0, to: 30, openings: [D(5.25, 6.5), D(12, 13.25), D(17.45, 18.7), D(23, 24.25)] },
  { id: 'c10', axis: 'x', line: 10, from: 0, to: 30, openings: [D(5.25, 6.5), D(11, 12.25), D(14, 15.25), D(18.4, 19.6), O(20.6, 24.4), O(25.6, 29.4)] },
  // partitions
  { id: 'v7n', axis: 'z', line: 7, from: 0, to: 8, openings: [] },
  { id: 'v14n', axis: 'z', line: 14, from: 0, to: 8, openings: [] },
  { id: 'v22n', axis: 'z', line: 22, from: 0, to: 8, openings: [] },
  { id: 'v7s', axis: 'z', line: 7, from: 10, to: 18, openings: [] },
  { id: 'v13s', axis: 'z', line: 13, from: 10, to: 18, openings: [] },
  { id: 'v18s', axis: 'z', line: 18, from: 10, to: 18, openings: [] },
  { id: 'v20s', axis: 'z', line: 20, from: 10, to: 18, openings: [] },
  { id: 'v25s', axis: 'z', line: 25, from: 10, to: 18, openings: [O(11, 17)] },
];

export type WallMode = 'cutaway' | 'up' | 'down';
/** Full-height or cut? Exterior walls facing the camera and (by default) all interior walls are cut. */
export function wallIsFull(seg: WallSeg, cam: [number, number], mode: WallMode): boolean {
  if (mode === 'down') return false;
  if (seg.outward) return seg.outward[0] * cam[0] + seg.outward[1] * cam[1] <= 0.1;
  return mode === 'up';
}

/** Wall geometry in world voxels. Walls are centred on their line; x-walls own the corners. */
export function wallBoxes(s: WallSeg, full: boolean): Box[] {
  const T = BUILDING.t, H = full ? BUILDING.wallH : BUILDING.stubH, out: Box[] = [];
  const L = s.line * 16;
  const mk = (u0: number, u1: number, y0: number, y1: number, c: string, off = -T / 2, th = T, extra: Partial<Box> = {}) =>
    s.axis === 'x' ? box(u0, y0, L + off, u1 - u0, y1 - y0, th, c, extra) : box(L + off, y0, u0, th, y1 - y0, u1 - u0, c, extra);
  const ext = s.axis === 'x' ? T / 2 : -T / 2;
  const U0 = s.from * 16 - ext, U1 = s.to * 16 + ext;
  const pieces: Array<[number, number, Opening | null]> = [];
  let u = U0;
  for (const o of [...s.openings].sort((a, b) => a.from - b.from)) { pieces.push([u, o.from * 16, null]); pieces.push([o.from * 16, o.to * 16, o]); u = o.to * 16; }
  pieces.push([u, U1, null]);
  const capInset = s.axis === 'z' ? 0.5 : -0.5;
  for (const [a, b, o] of pieces) {
    if (b - a <= 0.01) continue;
    const solidTop = !o || o.kind === 'window' || (o.kind === 'door' && full);
    if (!o || (o.kind === 'window' && !full)) out.push(mk(a, b, 0, H, P.wall));
    else if (o.kind === 'window') {
      const bottom = 14, top = 32, w = b - a, h = top - bottom;
      out.push(mk(a, b, 0, bottom, P.wall), mk(a, b, top, H, P.wall));
      out.push(mk(a, b, bottom, bottom + 0.8, P.paper, -T / 2 - 0.3, T + 0.6), mk(a, b, top - 0.8, top, P.paper, -T / 2 - 0.3, T + 0.6));
      out.push(mk(a, a + 0.8, bottom, top, P.paper, -T / 2 - 0.3, T + 0.6), mk(b - 0.8, b, bottom, top, P.paper, -T / 2 - 0.3, T + 0.6));
      out.push(mk(a + w / 2 - 0.4, a + w / 2 + 0.4, bottom, top, P.paper, -0.6, 1.2), mk(a, b, bottom + h / 2 - 0.4, bottom + h / 2 + 0.4, P.paper, -0.6, 1.2));
      out.push(mk(a + 0.8, b - 0.8, bottom + 0.8, top - 0.8, P.glass, -0.25, 0.5, { glow: true }));
      out.push(mk(a - 1.5, b + 1.5, bottom - 1.2, bottom, P.oakLight, -T / 2 - 1.4, T + 2.8));
    } else if (o.kind === 'door') {
      if (full) out.push(mk(a, b, BUILDING.doorH, H, P.wall), mk(a, b, BUILDING.doorH - 1, BUILDING.doorH, P.oakDark, -T / 2 - 0.4, T + 0.8));
      const ph = full ? BUILDING.doorH : H + 1;
      out.push(mk(a, a + 1, 0, ph, P.oakDark, -T / 2 - 0.4, T + 0.8), mk(b - 1, b, 0, ph, P.oakDark, -T / 2 - 0.4, T + 0.8));
    }
    if (solidTop) out.push(mk(a + capInset, b - capInset, H, H + 1, P.wallCap, -T / 2 - 0.5, T + 1));
    if (!o || o.kind === 'window') out.push(mk(a, b, 0, 3, P.baseboard, -T / 2 - 0.6, 0.6), mk(a, b, 0, 3, P.baseboard, T / 2, 0.6));
  }
  return out;
}

// ─────────────────────────── furniture ───────────────────────────
export interface Placement { id: string; room: RoomId; boxes: Box[]; x: number; y?: number; z: number; blocks?: boolean; wall?: string }

/** Room-local voxel coordinates → world placement. */
function inRoom(room: RoomId, list: Array<Omit<Placement, 'room'>>): Placement[] {
  const r = roomById(room);
  return list.map((p) => ({ ...p, room, x: p.x + r.x0 * 16, z: p.z + r.z0 * 16 }));
}

export interface Workstation { agentId: string; room: RoomId; x: number; z: number; variant: M.WorkVariant }
export const WORKSTATIONS: Workstation[] = [
  { agentId: 'atlas', room: 'product', x: 40, z: 24, variant: 'docs' },
  { agentId: 'iris', room: 'design', x: 40, z: 24, variant: 'design' },
  { agentId: 'orion', room: 'engineering', x: 48, z: 24, variant: 'code' },
  { agentId: 'sentinel', room: 'qa', x: 48, z: 24, variant: 'qa' },
  { agentId: 'nova', room: 'reception', x: 8, z: 60, variant: 'docs' },
  { agentId: 'lyra', room: 'design', x: 74, z: 24, variant: 'design' },
  { agentId: 'hermes', room: 'product', x: 74, z: 24, variant: 'docs' },
];
function workstation(w: Workstation): Array<Omit<Placement, 'room'>> {
  return [
    { id: `desk-${w.agentId}`, boxes: M.desk(), x: w.x, z: w.z, blocks: true },
    { id: `props-${w.agentId}`, boxes: M.workstationProps(w.variant), x: w.x, z: w.z },
    { id: `chair-${w.agentId}`, boxes: M.officeChair(), x: w.x + 8, z: w.z + 18 },
  ];
}
const ws = (id: string) => workstation(WORKSTATIONS.find((w) => w.agentId === id)!);

/** Meeting chairs: [local x, local z, quarter turns]. Unrotated chairs face -Z. */
const MEETING_CHAIRS: Array<[number, number, number]> = [
  [18, 80, 0], [34, 80, 0], [50, 80, 0], [66, 80, 0], // south side
  [18, 32, 2], [34, 32, 2], [50, 32, 2], [66, 32, 2], // north side
];
/** Seat order alternates sides so any number of participants sit facing each other. */
const MEETING_SEAT_ORDER = [0, 4, 1, 5, 2, 6, 3, 7];

export function furniture(): Placement[] {
  const rug = (w: number, d: number, a: string, b: string, c: string) => M.rug(w, d).map((x) => ({ ...x, c: x.c === P.rugA ? a : x.c === P.rugB ? b : x.c === P.rugC ? c : x.c }));
  return [
    ...inRoom('product', [
      ...ws('atlas'),
      ...ws('hermes'),
      { id: 'p-shelf', boxes: M.bookshelf(), x: 72, z: 2, blocks: true },
      { id: 'p-cabinet', boxes: M.fileCabinet(), x: 2, z: 2, blocks: true },
      { id: 'p-table', boxes: M.roundTable(), x: 18, z: 76, blocks: true },
      { id: 'p-stool-1', boxes: M.stool('#5576a3'), x: 8, z: 80, blocks: true },
      { id: 'p-stool-2', boxes: M.stool('#5576a3'), x: 38, z: 80, blocks: true },
      { id: 'p-plant', boxes: M.plant('large'), x: 94, z: 100, blocks: true },
      { id: 'p-kanban', boxes: rotateBoxes(M.kanbanBoard(), 1), x: 2, y: 13, z: 30, wall: 'w1' },
      { id: 'p-clock', boxes: M.wallClock(), x: 54, y: 27, z: 2, wall: 'n' },
    ]),
    ...inRoom('design', [
      ...ws('iris'),
      ...ws('lyra'),
      { id: 'd-easel', boxes: rotateBoxes(M.easel(), 1), x: 6, z: 64, blocks: true },
      { id: 'd-rug', boxes: rug(44, 34, '#7e5a9b', '#f59bd0', '#8e6aab'), x: 50, z: 70 },
      { id: 'd-bean-1', boxes: M.beanbag('#f472b6'), x: 56, z: 84, blocks: true },
      { id: 'd-bean-2', boxes: M.beanbag('#60a5fa'), x: 76, z: 76, blocks: true },
      { id: 'd-plant', boxes: M.plant('large'), x: 2, z: 2, blocks: true },
      { id: 'd-plant-2', boxes: M.plant('small'), x: 94, z: 2, blocks: true },
      { id: 'd-mood', boxes: M.moodBoard(), x: 4, y: 13, z: 2, wall: 'n' },
      { id: 'd-poster', boxes: M.poster('#f472b6'), x: 80, y: 18, z: 2, wall: 'n' },
    ]),
    ...inRoom('engineering', [
      ...ws('orion'),
      { id: 'e-rug', boxes: M.rug(48, 32), x: 70, z: 70 },
      { id: 'e-rack', boxes: M.serverRack(), x: 106, z: 4, blocks: true },
      { id: 'e-shelf', boxes: rotateBoxes(M.bookshelf(), 1), x: 2, z: 66, blocks: true },
      { id: 'e-board', boxes: rotateBoxes(M.whiteboardStand(), 1), x: 4, z: 18, blocks: true },
      { id: 'e-plant', boxes: M.plant('large'), x: 86, z: 2, blocks: true },
      { id: 'e-plant-small', boxes: M.plant('small'), x: 108, z: 104, blocks: true },
      { id: 'e-armchair', boxes: rotateBoxes(M.armchair(), 3), x: 104, z: 76, blocks: true },
      { id: 'e-coffee', boxes: M.coffeeTable(), x: 78, z: 80, blocks: true },
      { id: 'e-lamp', boxes: M.floorLamp(), x: 118, z: 64, blocks: true },
      { id: 'e-clock', boxes: M.wallClock(), x: 88, y: 27, z: 2, wall: 'n' },
      { id: 'e-poster', boxes: M.poster('#60a5fa'), x: 62, y: 25, z: 2, wall: 'n' },
    ]),
    ...inRoom('qa', [
      ...ws('sentinel'),
      { id: 'q-bugs', boxes: M.kanbanBoard(), x: 84, y: 13, z: 2, wall: 'n' },
      { id: 'q-cab-1', boxes: rotateBoxes(M.fileCabinet(), 3), x: 117, z: 40, blocks: true },
      { id: 'q-cab-2', boxes: rotateBoxes(M.fileCabinet(), 3), x: 117, z: 52, blocks: true },
      { id: 'q-devices', boxes: rotateBoxes(M.deviceTable(), 1), x: 4, z: 56, blocks: true },
      { id: 'q-plant', boxes: M.plant('large'), x: 104, z: 100, blocks: true },
      { id: 'q-plant-2', boxes: M.plant('small'), x: 2, z: 2, blocks: true },
      { id: 'q-poster', boxes: rotateBoxes(M.poster('#4ade80'), 3), x: 125.5, y: 18, z: 80, wall: 'e1' },
      { id: 'q-rug', boxes: rug(40, 28, '#2f5d45', '#4ade80', '#35694e'), x: 50, z: 76 },
    ]),
    ...inRoom('corridor', [
      { id: 'c-runner', boxes: rug(300, 14, '#5a4a3a', '#d9a85b', '#66553f'), x: 90, z: 9 },
      { id: 'c-plant-1', boxes: M.plant('small'), x: 2, z: 8, blocks: true },
      { id: 'c-plant-2', boxes: M.plant('small'), x: 462, z: 8, blocks: true },
      { id: 'c-water', boxes: M.waterDispenser(), x: 60, z: 3, blocks: true },
    ]),
    ...inRoom('ceo', [
      { id: 'ceo-rug', boxes: rug(60, 48, '#5b2b2b', '#d9a85b', '#6b3434'), x: 24, z: 44 },
      { id: 'ceo-desk', boxes: M.execDesk(), x: 34, z: 56, blocks: true },
      { id: 'ceo-chair', boxes: M.officeChair('#3a2a22', '#4b362b'), x: 46, z: 76 },
      { id: 'ceo-guest-1', boxes: rotateBoxes(M.officeChair('#4b5563', '#6b7280'), 2), x: 34, z: 36, blocks: true },
      { id: 'ceo-guest-2', boxes: rotateBoxes(M.officeChair('#4b5563', '#6b7280'), 2), x: 58, z: 36, blocks: true },
      { id: 'ceo-shelf', boxes: rotateBoxes(M.bookshelf(), 2), x: 66, z: 118, blocks: true },
      { id: 'ceo-sofa', boxes: rotateBoxes(M.sofa('#3e5f8a', 40), 3), x: 2, z: 20, blocks: true },
      { id: 'ceo-plant', boxes: M.plant('large'), x: 94, z: 108, blocks: true },
      { id: 'ceo-plant-2', boxes: M.plant('small'), x: 2, z: 108, blocks: true },
      { id: 'ceo-lamp', boxes: M.floorLamp(), x: 100, z: 20, blocks: true },
    ]),
    ...inRoom('meeting', [
      { id: 'm-table', boxes: M.meetingTable(64), x: 16, z: 50, blocks: true },
      ...MEETING_CHAIRS.map(([x, z, q], i) => ({ id: `m-chair-${i}`, boxes: rotateBoxes(M.officeChair('#2e4766', '#3e5f8a'), q), x, z })),
      { id: 'm-tv', boxes: M.tvStand(), x: 6, z: 3, blocks: true },
      { id: 'm-board', boxes: rotateBoxes(M.whiteboardStand(), 2), x: 32, z: 117, blocks: true },
      { id: 'm-plant', boxes: M.plant('large'), x: 76, z: 108, blocks: true },
      { id: 'm-plant-2', boxes: M.plant('small'), x: 2, z: 108, blocks: true },
    ]),
    ...inRoom('kitchen', [
      { id: 'k-counter', boxes: rotateBoxes(M.kitchenCounter(60), 2), x: 2, z: 114, blocks: true },
      { id: 'k-fridge', boxes: rotateBoxes(M.fridge(), 3), x: 64, z: 98, blocks: true },
      { id: 'k-table', boxes: M.roundTable('#e7e2d8'), x: 26, z: 52, blocks: true },
      { id: 'k-stool-1', boxes: M.stool(), x: 15, z: 56, blocks: true },
      { id: 'k-stool-2', boxes: M.stool(), x: 46, z: 56, blocks: true },
      { id: 'k-plant', boxes: M.plant('small'), x: 64, z: 4, blocks: true },
    ]),
    ...inRoom('bath', [
      { id: 'b-sink', boxes: rotateBoxes(M.sinkVanity(), 3), x: 21, z: 26, blocks: true },
      { id: 'b-toilet-1', boxes: rotateBoxes(M.toilet(), 1), x: 2, z: 80, blocks: true },
      { id: 'b-toilet-2', boxes: rotateBoxes(M.toilet(), 1), x: 2, z: 108, blocks: true },
      { id: 'b-part-1', boxes: M.stallPartition(20), x: 2, z: 72, blocks: true },
      { id: 'b-part-2', boxes: M.stallPartition(20), x: 2, z: 99, blocks: true },
    ]),
    ...inRoom('lounge', [
      { id: 'l-rug', boxes: rug(60, 44, '#2f4a5e', '#d9a85b', '#3b5b73'), x: 10, z: 54 },
      { id: 'l-sofa', boxes: M.sofa('#a35d3d'), x: 18, z: 112, blocks: true },
      { id: 'l-coffee', boxes: M.coffeeTable(), x: 30, z: 88, blocks: true },
      { id: 'l-arm', boxes: rotateBoxes(M.armchair(), 1), x: 2, z: 66, blocks: true },
      { id: 'l-bean', boxes: M.beanbag('#4ade80'), x: 56, z: 58, blocks: true },
      { id: 'l-lamp', boxes: M.floorLamp(), x: 66, z: 118, blocks: true },
      { id: 'l-plant', boxes: M.plant('large'), x: 2, z: 108, blocks: true },
      { id: 'l-shelf', boxes: rotateBoxes(M.bookshelf(), 1), x: 2, z: 24, blocks: true },
    ]),
    ...inRoom('reception', [
      ...ws('nova'),
      { id: 'r-desk', boxes: rotateBoxes(M.receptionDesk(), 3), x: 50, z: 30, blocks: true },
      { id: 'r-totem', boxes: rotateBoxes(M.logoTotem(), 3), x: 68, z: 36, blocks: true },
      { id: 'r-wait-1', boxes: rotateBoxes(M.waitingChair(), 2), x: 6, z: 30, blocks: true },
      { id: 'r-wait-2', boxes: rotateBoxes(M.waitingChair(), 2), x: 20, z: 30, blocks: true },
      { id: 'r-plant', boxes: M.plant('large'), x: 62, z: 108, blocks: true },
      { id: 'r-plant-2', boxes: M.plant('small'), x: 2, z: 108, blocks: true },
      { id: 'r-mat', boxes: [box(0, 0, 0, 24, 0.4, 9, P.dirtDark), box(1.5, 0.4, 1.5, 21, 0.1, 6, P.dirt)], x: 24, z: 116 },
    ]),
  ];
}

export function tree(seed = 0): Box[] {
  const out: Box[] = [{ x: 6, y: 0, z: 6, w: 4, h: 14, d: 4, c: '#6b4a2f' }];
  const greens = ['#4f8a3f', '#5e9e4f', '#3f7a3a', '#6fae5a'];
  const blobs: Array<[number, number, number, number, number]> = [[1, 12, 1, 14, 8], [3, 19, 3, 10, 6], [0, 15, 4, 6, 5], [10, 14, 2, 6, 6], [5, 24, 5, 6, 3]];
  blobs.forEach(([x, y, z, s, h], i) => out.push({ x, y, z, w: s, h, d: s, c: greens[(i + seed) % greens.length]! }));
  return out;
}

export const MARGIN = 4; // tiles of garden around the building
export function outdoor(): Placement[] {
  const o = (id: string, boxes: Box[], x: number, z: number): Placement => ({ id, room: 'corridor', boxes, x, z });
  const path: Box[] = [];
  for (let z = 0; z < 60; z += 10) path.push(box(0, -2.6, z, 24, 1, 8.6, z % 20 ? P.stone : P.stoneDark));
  return [
    o('tree-1', tree(0), -40, -42), o('tree-2', tree(1), 110, -48), o('tree-3', tree(2), 270, -44), o('tree-4', tree(3), 430, -50),
    o('tree-5', tree(1), -50, 110), o('tree-6', tree(0), -46, 250), o('tree-7', tree(2), 506, 40), o('tree-8', tree(3), 510, 190),
    o('tree-9', tree(0), 60, 320), o('tree-10', tree(2), 230, 326),
    o('bush-1', M.bush(0), 30, 294), o('bush-2', M.bush(1), 160, 294), o('bush-3', M.bush(2), 300, 294), o('bush-4', M.bush(1), 470, 120),
    o('path', path, 424, 292),
    o('lamp-1', M.lampPost(), 410, 300), o('lamp-2', M.lampPost(), 454, 330),
    o('bench', rotateBoxes(M.bench(), 2), 350, 304),
  ];
}

/** Local lights (decorative), tiles. Kept few for modest GPUs. */
export const LAMPS: Array<{ pos: [number, number, number]; color: string; kind: 'lamp' | 'glow' }> = [
  { pos: [21.55, 1.7, 4.15], color: '#ffd59a', kind: 'lamp' },
  { pos: [18.8, 1.15, 1.75], color: '#ffd59a', kind: 'lamp' },
  { pos: [24.35, 1.7, 17.4], color: '#ffd59a', kind: 'lamp' },
  { pos: [6.4, 1.7, 11.4], color: '#ffd59a', kind: 'lamp' },
  { pos: [28.9, 1.4, 13.2], color: '#a78bfa', kind: 'glow' },
  { pos: [25.8, 2.2, 18.9], color: '#ffd59a', kind: 'lamp' },
];

// ─────────────────────────── navigation ───────────────────────────
const V = 1 / 16;

/** Seat point for a chair at world voxel (x, z) with given quarter turns. */
function seatFor(id: string, boxes: Box[], x: number, z: number, q: number): InteractionPoint {
  const fp = footprint(boxes);
  const cx = x + (fp.x0 + fp.x1) / 2, cz = z + (fp.z0 + fp.z1) / 2;
  const facing = [Math.PI, -Math.PI / 2, 0, Math.PI / 2][((q % 4) + 4) % 4]!;
  const bx = -Math.sin(facing), bz = -Math.cos(facing);
  return { id, kind: 'seat', facing, pos: { x: (cx + bx * 1.2) * V, z: (cz + bz * 1.2) * V }, approach: { x: (cx + bx * 13.2) * V, z: (cz + bz * 13.2) * V } };
}

export interface AgentSpots { desk: InteractionPoint; meeting: InteractionPoint; wander: InteractionPoint[] }

/** Navigation grid + interaction points, derived from the same placements (single source of truth). */
export function buildNav() {
  const nav = new NavGrid(BUILDING.w, BUILDING.d, 0.25);
  for (const p of furniture()) {
    if (!p.blocks) continue;
    const fp = footprint(p.boxes);
    nav.blockRect((fp.x0 + p.x) * V, (fp.z0 + p.z) * V, (fp.x1 + p.x) * V, (fp.z1 + p.z) * V, 0.18);
  }
  const half = BUILDING.t / 2 / 16;
  for (const s of WALLS) {
    let u = s.from;
    const spans: Array<[number, number]> = [];
    for (const o of [...s.openings].sort((a, b) => a.from - b.from)) { if (o.kind !== 'window') { spans.push([u, o.from]); u = o.to; } }
    spans.push([u, s.to]);
    for (const [a, b] of spans) {
      if (s.axis === 'x') nav.blockRect(a - half, s.line - half, b + half, s.line + half, 0.1);
      else nav.blockRect(s.line - half, a - half, s.line + half, b + half, 0.1);
    }
  }

  const meetingRoom = roomById('meeting');
  const meetingSeats = MEETING_CHAIRS.map(([x, z, q], i) => seatFor(`meeting-${i}`, rotateBoxes(M.officeChair(), q), x + meetingRoom.x0 * 16, z + meetingRoom.z0 * 16, q));
  const shared: InteractionPoint[] = [
    { id: 'kitchen', kind: 'wander', pos: { x: 15.2, z: 15.6 }, facing: 0 },
    { id: 'water', kind: 'wander', pos: { x: 4.1, z: 9.0 }, facing: Math.PI },
    { id: 'lounge', kind: 'wander', pos: { x: 22.4, z: 14.6 }, facing: 0 },
  ];
  const own: Record<string, InteractionPoint[]> = {
    atlas: [{ id: 'kanban', kind: 'wander', pos: { x: 0.9, z: 3.0 }, facing: -Math.PI / 2 }, { id: 'p-shelf', kind: 'wander', pos: { x: 5.5, z: 1.15 }, facing: Math.PI }],
    iris: [{ id: 'easel', kind: 'wander', pos: { x: 8.6, z: 4.4 }, facing: -Math.PI / 2 }, { id: 'mood', kind: 'wander', pos: { x: 8.9, z: 1.2 }, facing: Math.PI }],
    orion: [{ id: 'whiteboard', kind: 'wander', pos: { x: 15.3, z: 2.1 }, facing: -Math.PI / 2 }, { id: 'rack', kind: 'wander', pos: { x: 21.0, z: 1.9 }, facing: Math.PI }],
    nova: [{ id: 'waiting', kind: 'wander', pos: { x: 26.5, z: 13.0 }, facing: Math.PI }, { id: 'entrance', kind: 'wander', pos: { x: 27.0, z: 16.6 }, facing: 0 }],
    lyra: [{ id: 'poster', kind: 'wander', pos: { x: 12.0, z: 1.2 }, facing: Math.PI }, { id: 'd-rug', kind: 'wander', pos: { x: 10.4, z: 6.4 }, facing: 0 }],
    hermes: [{ id: 'p-window', kind: 'wander', pos: { x: 6.0, z: 4.6 }, facing: Math.PI / 2 }],
    sentinel: [{ id: 'devices', kind: 'wander', pos: { x: 23.6, z: 4.4 }, facing: -Math.PI / 2 }, { id: 'bugs', kind: 'wander', pos: { x: 28.2, z: 1.3 }, facing: Math.PI }],
  };
  const spots: Record<string, AgentSpots> = {};
  WORKSTATIONS.forEach((w, i) => {
    const r = roomById(w.room);
    spots[w.agentId] = {
      desk: seatFor(`desk-${w.agentId}`, M.officeChair(), w.x + 8 + r.x0 * 16, w.z + 18 + r.z0 * 16, 0),
      meeting: meetingSeats[MEETING_SEAT_ORDER[i % MEETING_SEAT_ORDER.length]!]!,
      wander: [...(own[w.agentId] ?? []), ...shared.map((s) => ({ ...s, pos: { x: s.pos.x + (i - (WORKSTATIONS.length - 1) / 2) * 0.3, z: s.pos.z } }))],
    };
  });
  return { nav, spots, spawn: { x: 27.25, z: 17.35 } };
}
