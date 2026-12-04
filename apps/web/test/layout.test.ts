import { describe, expect, it } from 'vitest';
import { buildNav, furniture, ROOMS, WALLS, wallIsFull } from '../src/office/layout';

describe('office floor plan', () => {
  const { nav, spots, spawn } = buildNav();

  it('has workstations for the four employees', () => {
    expect(Object.keys(spots).sort()).toEqual(['atlas', 'hermes', 'iris', 'lyra', 'nova', 'orion', 'sentinel']);
  });

  it('every interaction point is reachable from the entrance', () => {
    expect(nav.isWalkable(spawn)).toBe(true);
    for (const [id, s] of Object.entries(spots)) {
      const targets = [s.desk.approach!, s.meeting.approach!, ...s.wander.map((w) => w.pos)];
      for (const t of targets) {
        const path = nav.findPath(spawn, t);
        expect(path, `${id} → ${JSON.stringify(t)}`).not.toBeNull();
        const end = path!.length ? path![path!.length - 1]! : spawn;
        expect(Math.hypot(end.x - t.x, end.z - t.z), `${id} reaches ${JSON.stringify(t)}`).toBeLessThan(0.45);
      }
    }
  });

  it('meeting seats are distinct per employee', () => {
    const ids = Object.values(spots).map((s) => s.meeting.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('furniture stays inside its room', () => {
    for (const p of furniture()) {
      const r = ROOMS.find((x) => x.id === p.room)!;
      const xs = p.boxes.map((b) => [b.x + p.x, b.x + b.w + p.x]).flat();
      const zs = p.boxes.map((b) => [b.z + p.z, b.z + b.d + p.z]).flat();
      expect(Math.min(...xs), p.id).toBeGreaterThanOrEqual(r.x0 * 16);
      expect(Math.max(...xs), p.id).toBeLessThanOrEqual(r.x1 * 16);
      expect(Math.min(...zs), p.id).toBeGreaterThanOrEqual(r.z0 * 16);
      expect(Math.max(...zs), p.id).toBeLessThanOrEqual(r.z1 * 16);
    }
  });

  it('cutaway keeps exactly the two back exterior walls full', () => {
    const cam: [number, number] = [Math.SQRT1_2, Math.SQRT1_2];
    const full = WALLS.filter((w) => wallIsFull(w, cam, 'cutaway')).map((w) => w.id).sort();
    expect(full).toEqual(['n', 'w1', 'w2', 'w3']);
    expect(WALLS.filter((w) => wallIsFull(w, cam, 'down'))).toHaveLength(0);
  });
});
