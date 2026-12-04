import { useMemo } from 'react';
import { Html } from '@react-three/drei';
import { MeshBasicMaterial, MeshLambertMaterial } from 'three';
import { buildVoxels, VOXEL, type Box } from './voxel';
import { dioramaBase } from './models';
import { BUILDING, CENTER, furniture, MARGIN, outdoor, ROOMS, wallBoxes, wallIsFull, WALLS, type RoomId } from './layout';
import { useOffice } from './officeStore';

const solidMat = new MeshLambertMaterial({ vertexColors: true });
const glowMat = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });

function Voxels({ boxes, at = [0, 0, 0], cast = true, receive = true }: { boxes: Box[]; at?: [number, number, number]; cast?: boolean; receive?: boolean }) {
  const g = useMemo(() => buildVoxels(boxes), [boxes]);
  return (
    <group position={[at[0] * VOXEL, at[1] * VOXEL, at[2] * VOXEL]}>
      {g.solid && <mesh geometry={g.solid} material={solidMat} castShadow={cast} receiveShadow={receive} />}
      {g.glow && <mesh geometry={g.glow} material={glowMat} />}
    </group>
  );
}

const shift = (boxes: Box[], x: number, y: number, z: number) => boxes.map((b) => ({ ...b, x: b.x + x, y: b.y + y, z: b.z + z }));

/** Camera horizontal direction for an azimuth index (camera sits at +dir from the target). */
export const camDir = (azIndex: number): [number, number] => {
  const az = Math.PI / 4 + (azIndex * Math.PI) / 2;
  return [Math.sin(az), Math.cos(az)];
};

/**
 * Whole office. Static furniture is merged into one geometry per room (2 draw calls per room),
 * walls switch between full height and low stubs (cutaway), wall decorations follow their wall.
 */
/** Room sign sits over its corridor door (corridor walls are cut by default, so it never hides furniture). */
function labelPos(r: (typeof ROOMS)[number]): [number, number, number] {
  const north = r.z1 <= 8;
  const wall = WALLS.find((w) => w.id === (north ? 'c8' : 'c10'))!;
  const door = wall.openings.find((o) => o.from >= r.x0 && o.to <= r.x1);
  const x = door ? (door.from + door.to) / 2 : (r.x0 + r.x1) / 2;
  return [x, 0.75, north ? r.z1 : r.z0];
}

export function Office() {
  const azIndex = useOffice((s) => s.azIndex);
  const wallMode = useOffice((s) => s.wallMode);
  const showLabels = useOffice((s) => s.labels);
  const cam = camDir(azIndex);

  const statics = useMemo(() => {
    const floors: Box[] = [];
    for (const r of ROOMS) floors.push(...shift(r.floor((r.x1 - r.x0) * 16, (r.z1 - r.z0) * 16), r.x0 * 16, 0, r.z0 * 16));
    const byRoom = new Map<RoomId, Box[]>();
    const decor = [] as ReturnType<typeof furniture>;
    for (const p of furniture()) {
      if (p.wall) { decor.push(p); continue; }
      const list = byRoom.get(p.room) ?? [];
      list.push(...shift(p.boxes, p.x, p.y ?? 0, p.z));
      byRoom.set(p.room, list);
    }
    return {
      base: dioramaBase(BUILDING.w, BUILDING.d, MARGIN, 260),
      floors,
      rooms: [...byRoom.entries()],
      decor,
      walls: WALLS.map((w) => ({ seg: w, full: wallBoxes(w, true), stub: wallBoxes(w, false) })),
      outside: outdoor(),
    };
  }, []);

  const fullWalls = new Set(WALLS.filter((w) => wallIsFull(w, cam, wallMode)).map((w) => w.id));
  // extent of the building along the camera direction (voxels) — outdoor props beyond it would cover the interior
  const reach = (Math.abs(cam[0]) * BUILDING.w + Math.abs(cam[1]) * BUILDING.d) * 8 + 24;

  return (
    <group>
      <Voxels boxes={statics.base} cast={false} />
      <Voxels boxes={statics.floors} cast={false} />
      {statics.walls.map((w) => (fullWalls.has(w.seg.id)
        ? <Voxels key={w.seg.id} boxes={w.full} />
        : <Voxels key={w.seg.id + '-stub'} boxes={w.stub} />))}
      {statics.rooms.map(([id, boxes]) => <Voxels key={id} boxes={boxes} />)}
      {statics.decor.map((p) => (fullWalls.has(p.wall!) ? <Voxels key={p.id} boxes={p.boxes} at={[p.x, p.y ?? 0, p.z]} /> : null))}
      {statics.outside.map((p) => {
        const ox = p.x + 8 - CENTER.x * 16, oz = p.z + 8 - CENTER.z * 16;
        if (ox * cam[0] + oz * cam[1] > reach) return null;
        return <Voxels key={p.id} boxes={p.boxes} at={[p.x, 0, p.z]} />;
      })}
      {showLabels && ROOMS.filter((r) => r.id !== 'corridor').map((r) => (
        <Html key={r.id} position={labelPos(r)} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
          <div className="whitespace-nowrap rounded-[3px] border border-[#1b1f26] bg-[#101419]/75 px-1.5 font-pixel text-[11px] leading-[15px] text-[#e9e1d3]">{r.name}</div>
        </Html>
      ))}
    </group>
  );
}
