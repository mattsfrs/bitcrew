/**
 * Deterministic navigation on the office floor. No AI is ever used for movement.
 * World units: 1 tile. The grid samples the floor at `cell` resolution.
 */
export interface Vec2 { x: number; z: number }

export class NavGrid {
  readonly cols: number;
  readonly rows: number;
  private blocked: Uint8Array;

  constructor(readonly width: number, readonly depth: number, readonly cell = 0.25, readonly origin: Vec2 = { x: 0, z: 0 }) {
    this.cols = Math.round(width / cell);
    this.rows = Math.round(depth / cell);
    this.blocked = new Uint8Array(this.cols * this.rows);
  }

  /** Blocks an axis-aligned world rectangle, inflated by `pad` (agent radius). */
  blockRect(x0: number, z0: number, x1: number, z1: number, pad = 0.15) {
    const c0 = Math.max(0, Math.floor((x0 - pad - this.origin.x) / this.cell));
    const c1 = Math.min(this.cols - 1, Math.ceil((x1 + pad - this.origin.x) / this.cell) - 1);
    const r0 = Math.max(0, Math.floor((z0 - pad - this.origin.z) / this.cell));
    const r1 = Math.min(this.rows - 1, Math.ceil((z1 + pad - this.origin.z) / this.cell) - 1);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) this.blocked[r * this.cols + c] = 1;
  }

  clearRect(x0: number, z0: number, x1: number, z1: number) {
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const p = this.toWorld(c, r);
      if (p.x >= x0 && p.x <= x1 && p.z >= z0 && p.z <= z1) this.blocked[r * this.cols + c] = 0;
    }
  }

  inBounds(c: number, r: number) { return c >= 0 && r >= 0 && c < this.cols && r < this.rows; }
  isFree(c: number, r: number) { return this.inBounds(c, r) && this.blocked[r * this.cols + c] === 0; }
  toCell(p: Vec2) { return { c: Math.floor((p.x - this.origin.x) / this.cell), r: Math.floor((p.z - this.origin.z) / this.cell) }; }
  toWorld(c: number, r: number): Vec2 { return { x: this.origin.x + (c + 0.5) * this.cell, z: this.origin.z + (r + 0.5) * this.cell }; }
  isWalkable(p: Vec2) { const { c, r } = this.toCell(p); return this.isFree(c, r); }

  /** Nearest free cell to a point (BFS ring search). */
  nearestFree(p: Vec2): { c: number; r: number } | null {
    const s = this.toCell(p);
    if (this.isFree(s.c, s.r)) return s;
    for (let rad = 1; rad < Math.max(this.cols, this.rows); rad++) {
      for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
        if (this.isFree(s.c + dc, s.r + dr)) return { c: s.c + dc, r: s.r + dr };
      }
    }
    return null;
  }

  /** A* with 8 directions, no corner cutting, octile heuristic. Returns smoothed world waypoints (excluding start). */
  findPath(from: Vec2, to: Vec2): Vec2[] | null {
    const s = this.nearestFree(from);
    const g = this.nearestFree(to);
    if (!s || !g) return null;
    const N = this.cols * this.rows;
    const idx = (c: number, r: number) => r * this.cols + c;
    const gScore = new Float32Array(N).fill(Infinity);
    const came = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const open: number[] = []; // binary heap of indices by f
    const f = new Float32Array(N).fill(Infinity);
    const h = (c: number, r: number) => { const dx = Math.abs(c - g.c), dy = Math.abs(r - g.r); return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy); };
    const push = (i: number) => { open.push(i); let k = open.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (f[open[p]!]! <= f[open[k]!]!) break; [open[p], open[k]] = [open[k]!, open[p]!]; k = p; } };
    const pop = () => { const top = open[0]!; const last = open.pop()!; if (open.length) { open[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < open.length && f[open[l]!]! < f[open[m]!]!) m = l; if (r < open.length && f[open[r]!]! < f[open[m]!]!) m = r; if (m === k) break; [open[m], open[k]] = [open[k]!, open[m]!]; k = m; } } return top; };

    const si = idx(s.c, s.r), gi = idx(g.c, g.r);
    gScore[si] = 0; f[si] = h(s.c, s.r); push(si);
    const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]] as const;
    while (open.length) {
      const cur = pop();
      if (cur === gi) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const c = cur % this.cols, r = (cur / this.cols) | 0;
      for (const [dc, dr, cost] of dirs) {
        const nc = c + dc, nr = r + dr;
        if (!this.isFree(nc, nr)) continue;
        if (dc !== 0 && dr !== 0 && (!this.isFree(c + dc, r) || !this.isFree(c, r + dr))) continue; // no corner cutting
        const ni = idx(nc, nr);
        const t = gScore[cur]! + cost;
        if (t < gScore[ni]!) { gScore[ni] = t; came[ni] = cur; f[ni] = t + h(nc, nr); push(ni); }
      }
    }
    if (si !== gi && came[gi] === -1) return null;
    const cells: Array<{ c: number; r: number }> = [];
    for (let i = gi; i !== -1; i = came[i]!) { cells.push({ c: i % this.cols, r: (i / this.cols) | 0 }); if (i === si) break; }
    cells.reverse();
    return this.smooth(cells).slice(1).map((p) => this.toWorld(p.c, p.r));
  }

  /** Line of sight on the grid (supercover), used for string-pulling. */
  lineFree(a: { c: number; r: number }, b: { c: number; r: number }): boolean {
    const steps = Math.max(Math.abs(b.c - a.c), Math.abs(b.r - a.r)) * 2;
    for (let i = 0; i <= steps; i++) {
      const t = steps === 0 ? 0 : i / steps;
      const c = a.c + (b.c - a.c) * t, r = a.r + (b.r - a.r) * t;
      for (const [cc, rr] of [[Math.floor(c + 0.25), Math.floor(r + 0.25)], [Math.floor(c + 0.75), Math.floor(r + 0.75)], [Math.floor(c + 0.25), Math.floor(r + 0.75)], [Math.floor(c + 0.75), Math.floor(r + 0.25)]] as const) {
        if (!this.isFree(cc, rr)) return false;
      }
    }
    return true;
  }

  private smooth(cells: Array<{ c: number; r: number }>) {
    if (cells.length <= 2) return cells;
    const out = [cells[0]!];
    let anchor = 0;
    for (let i = 2; i < cells.length; i++) {
      if (!this.lineFree(cells[anchor]!, cells[i]!)) { out.push(cells[i - 1]!); anchor = i - 1; }
    }
    out.push(cells[cells.length - 1]!);
    return out;
  }
}

/** Interaction points (seats, desks, coffee machine…) with exclusive reservations. */
export interface InteractionPoint { id: string; kind: 'seat' | 'stand' | 'wander'; pos: Vec2; facing: number; approach?: Vec2; seatY?: number }

export class Reservations {
  private owner = new Map<string, string>();
  reserve(pointId: string, agentId: string): boolean {
    const cur = this.owner.get(pointId);
    if (cur && cur !== agentId) return false;
    for (const [p, a] of this.owner) if (a === agentId && p !== pointId) this.owner.delete(p);
    this.owner.set(pointId, agentId);
    return true;
  }
  release(agentId: string) { for (const [p, a] of this.owner) if (a === agentId) this.owner.delete(p); }
  ownerOf(pointId: string) { return this.owner.get(pointId) ?? null; }
}
