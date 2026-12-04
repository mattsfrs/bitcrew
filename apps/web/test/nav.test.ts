import { describe, expect, it } from 'vitest';
import { NavGrid, Reservations } from '../src/office/nav';

describe('NavGrid A*', () => {
  it('finds a straight path in an empty room', () => {
    const g = new NavGrid(8, 8, 0.25);
    const p = g.findPath({ x: 1, z: 1 }, { x: 7, z: 1 })!;
    expect(p.length).toBe(1); // smoothed to a single segment
    expect(p[0]!.x).toBeCloseTo(7.125);
  });

  it('never routes through blocked furniture', () => {
    const g = new NavGrid(8, 8, 0.25);
    g.blockRect(3, 0, 5, 6, 0); // a wall-like desk row with a gap at z>6
    const p = g.findPath({ x: 1, z: 1 }, { x: 7, z: 1 })!;
    expect(p).not.toBeNull();
    // every segment must be walkable when sampled densely
    let prev = { x: 1, z: 1 };
    for (const w of p) {
      for (let t = 0; t <= 1; t += 0.02) {
        const q = { x: prev.x + (w.x - prev.x) * t, z: prev.z + (w.z - prev.z) * t };
        expect(g.isWalkable(q)).toBe(true);
      }
      prev = w;
    }
    expect(Math.max(...p.map((w) => w.z))).toBeGreaterThan(6);
  });

  it('returns null when the goal is enclosed', () => {
    const g = new NavGrid(8, 8, 0.5);
    g.blockRect(4, 0, 4.5, 8, 0);
    expect(g.findPath({ x: 1, z: 1 }, { x: 6, z: 1 })).toBeNull();
  });

  it('does not cut corners diagonally between two blocked cells', () => {
    const g = new NavGrid(2, 2, 1);
    g.blockRect(1, 0, 2, 1, 0); // top-right
    g.blockRect(0, 1, 1, 2, 0); // bottom-left
    expect(g.findPath({ x: 0.5, z: 0.5 }, { x: 1.5, z: 1.5 })).toBeNull();
  });

  it('snaps a blocked start/goal to the nearest free cell', () => {
    const g = new NavGrid(4, 4, 0.5);
    g.blockRect(2, 2, 3, 3, 0);
    expect(g.findPath({ x: 0.5, z: 0.5 }, { x: 2.5, z: 2.5 })).not.toBeNull();
  });
});

describe('seat reservations', () => {
  it('prevents two agents from taking the same seat', () => {
    const r = new Reservations();
    expect(r.reserve('chair-1', 'orion')).toBe(true);
    expect(r.reserve('chair-1', 'iris')).toBe(false);
    expect(r.reserve('chair-2', 'orion')).toBe(true); // moving releases the previous seat
    expect(r.ownerOf('chair-1')).toBeNull();
    expect(r.reserve('chair-1', 'iris')).toBe(true);
  });
});
