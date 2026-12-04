import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { Color, Group, MeshLambertMaterial, MeshBasicMaterial } from 'three';
import type { AgentOpStatus } from '@nexus/shared';
import { buildVoxels, VOXEL, box, type Box } from './voxel';
import { arm, head, RIG, shin, thigh, torso, type CharacterLook } from './characterModel';
import { intentFor, STATUS_GLYPH, type Intent } from './behaviour';
import type { InteractionPoint, NavGrid, Reservations, Vec2 } from './nav';
import type { AgentSpots } from './layout';
import { characterPositions } from './officeStore';

const V = VOXEL;

function Part({ boxes, mat, glowMat }: { boxes: Box[]; mat: MeshLambertMaterial; glowMat: MeshBasicMaterial }) {
  const g = useMemo(() => buildVoxels(boxes), [boxes]);
  return (
    <>
      {g.solid && <mesh geometry={g.solid} material={mat} castShadow />}
      {g.glow && <mesh geometry={g.glow} material={glowMat} />}
    </>
  );
}

export interface CharacterProps {
  agentId: string;
  name: string;
  role: string;
  look: CharacterLook;
  accent: string;
  status: AgentOpStatus;
  statusLabel: string;
  bubble: string | null;
  preview: boolean;
  nav: NavGrid;
  reservations: Reservations;
  spots: AgentSpots;
  spawn: Vec2;
  selected: boolean;
  onSelect(): void;
  animate: boolean;
}

type Mode = 'stand' | 'walk' | 'sit';
interface Sim {
  pos: Vec2;
  heading: number;
  path: Vec2[];
  mode: Mode;
  /** what to do on arrival */
  arrive: 'sit' | 'stand' | null;
  seatT: number; // 0..1 blend into seat
  phase: number;
  nextWander: number;
  wanderIdx: number;
  celebrateUntil: number;
  seat: InteractionPoint | null;
}

const damp = (cur: number, target: number, k: number) => cur + (target - cur) * k;
const angleDamp = (cur: number, target: number, k: number) => {
  let d = target - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return cur + d * k;
};

export function Character(p: CharacterProps) {
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const torsoRef = useRef<Group>(null);
  const headRef = useRef<Group>(null);
  const armL = useRef<Group>(null);
  const armR = useRef<Group>(null);
  const thighL = useRef<Group>(null);
  const thighR = useRef<Group>(null);
  const shinL = useRef<Group>(null);
  const shinR = useRef<Group>(null);
  const [hovered, setHovered] = useState(false);

  const mat = useMemo(() => new MeshLambertMaterial({ vertexColors: true }), []);
  const glowMat = useMemo(() => new MeshBasicMaterial({ vertexColors: true, toneMapped: false }), []);
  useEffect(() => {
    mat.emissive = new Color(hovered || p.selected ? p.accent : '#000000');
    mat.emissiveIntensity = hovered ? 0.22 : p.selected ? 0.12 : 0;
  }, [hovered, p.selected, p.accent, mat]);

  const parts = useMemo(() => ({
    thigh: thigh(p.look), shin: shin(p.look), torso: torso(p.look), arm: arm(p.look), head: head(p.look),
  }), [p.look]);
  const ring = useMemo(() => [box(-7, 0.2, -7, 14, 0.3, 1, p.accent), box(-7, 0.2, 6, 14, 0.3, 1, p.accent), box(-7, 0.2, -6, 1, 0.3, 12, p.accent), box(6, 0.2, -6, 1, 0.3, 12, p.accent)].map((b) => ({ ...b, glow: true })), [p.accent]);
  const ringGeo = useMemo(() => buildVoxels(ring).glow!, [ring]);

  const sim = useRef<Sim>({ pos: { ...p.spawn }, heading: Math.PI, path: [], mode: 'stand', arrive: null, seatT: 0, phase: 0, nextWander: 0, wanderIdx: 0, celebrateUntil: 0, seat: null });
  const intent: Intent = intentFor(p.status);
  const intentKey = JSON.stringify(intent);
  const clock = useRef(0);

  const wanderPoints = p.spots.wander;
  const goTo = (target: Vec2, arrive: Sim['arrive'], seat: InteractionPoint | null = null) => {
    const s = sim.current;
    if (s.mode === 'sit' && s.seat) { // stand up first: step back to the approach point
      s.mode = 'stand';
      s.pos = { ...(s.seat.approach ?? s.seat.pos) };
      p.reservations.release(p.agentId);
    }
    if (seat) s.seat = seat;
    const path = p.nav.findPath(s.pos, target);
    s.path = path ?? [];
    s.arrive = arrive;
    s.mode = s.path.length ? 'walk' : 'stand';
    if (!s.path.length && arrive === 'sit') sitDown();
  };

  const sitDown = () => {
    const s = sim.current;
    if (!s.seat || !p.reservations.reserve(s.seat.id, p.agentId)) { s.mode = 'stand'; return; }
    s.mode = 'sit';
    s.pos = { ...s.seat.pos };
    s.seatT = 0;
  };

  // React to *real* status changes only.
  useEffect(() => {
    const s = sim.current;
    switch (intent.kind) {
      case 'absent':
        p.reservations.release(p.agentId);
        s.path = []; s.mode = 'stand'; s.pos = { ...p.spawn };
        break;
      case 'seat': {
        const target = intent.at === 'meeting' ? p.spots.meeting : p.spots.desk;
        if (s.mode !== 'sit' || s.seat?.id !== target.id) goTo(target.approach ?? target.pos, 'sit', target);
        break;
      }
      case 'wander':
        s.nextWander = clock.current + 1.5 + (p.agentId.charCodeAt(0) % 5) * 1.3;
        if (s.mode === 'sit') goTo(wanderPoints[s.wanderIdx % wanderPoints.length]!.pos, 'stand');
        break;
      case 'celebrate':
        s.celebrateUntil = clock.current + 2.6;
        break;
      case 'stand':
        if (s.mode === 'walk') { s.path = []; s.mode = 'stand'; }
        break;
    }
  }, [intentKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    clock.current += dt;
    const t = clock.current;
    const s = sim.current;
    const k = 1 - Math.exp(-dt * 12);

    // ── locomotion ──
    if (s.mode === 'walk' && s.path.length) {
      const target = s.path[0]!;
      const dx = target.x - s.pos.x, dz = target.z - s.pos.z;
      const dist = Math.hypot(dx, dz);
      const speed = 1.7;
      if (dist < 0.04) {
        s.path.shift();
        if (!s.path.length) {
          if (s.arrive === 'sit') sitDown(); else s.mode = 'stand';
        }
      } else {
        const step = Math.min(dist, speed * dt);
        s.pos.x += (dx / dist) * step;
        s.pos.z += (dz / dist) * step;
        s.heading = angleDamp(s.heading, Math.atan2(dx, dz), 1 - Math.exp(-dt * 10));
        s.phase += dt * 9.5;
      }
    }
    if (s.mode === 'sit') {
      s.seatT = Math.min(1, s.seatT + dt * 3);
      s.heading = angleDamp(s.heading, s.seat?.facing ?? s.heading, 1 - Math.exp(-dt * 10));
    }
    // decorative wandering — only while status is "available"; never implies AI activity
    if (intent.kind === 'wander' && s.mode === 'stand' && t > s.nextWander && wanderPoints.length) {
      s.wanderIdx = (s.wanderIdx + 1) % wanderPoints.length;
      goTo(wanderPoints[s.wanderIdx]!.pos, 'stand');
      s.nextWander = t + 7 + (s.wanderIdx % 3) * 2.5;
    }
    if (intent.kind === 'wander' && s.mode === 'stand' && !s.path.length) {
      const wp = wanderPoints[s.wanderIdx % wanderPoints.length];
      if (wp && Math.hypot(wp.pos.x - s.pos.x, wp.pos.z - s.pos.z) < 0.3) s.heading = angleDamp(s.heading, wp.facing, 1 - Math.exp(-dt * 4));
    }

    if (!root.current || !body.current) return;
    root.current.position.set(s.pos.x, 0, s.pos.z);
    root.current.rotation.y = s.heading;
    characterPositions.set(p.agentId, s.pos);
    if (!p.animate) return;

    // ── pose targets ──
    const walking = s.mode === 'walk';
    const sitting = s.mode === 'sit';
    const celebrating = t < s.celebrateUntil;
    const sw = Math.sin(s.phase);
    const tg = {
      bodyY: 0, torsoX: 0, headX: 0, headY: 0, headZ: 0,
      armLX: 0, armRX: 0, armLZ: 0.06, armRZ: -0.06,
      thighLX: 0, thighRX: 0, shinLX: 0, shinRX: 0,
    };
    if (walking) {
      tg.thighLX = -sw * 0.55; tg.thighRX = sw * 0.55;
      tg.shinLX = Math.max(0, sw) * 0.7; tg.shinRX = Math.max(0, -sw) * 0.7;
      tg.armLX = sw * 0.5; tg.armRX = -sw * 0.5;
      tg.bodyY = Math.abs(Math.cos(s.phase)) * 0.6;
    } else if (!sitting) {
      tg.bodyY = Math.sin(t * 2) * 0.15;
      tg.headY = Math.sin(t * 0.45) * 0.25;
    }
    if (sitting) {
      const st = s.seatT;
      tg.bodyY = RIG.seatDrop * st;
      tg.thighLX = tg.thighRX = (-Math.PI / 2) * st;
      tg.shinLX = tg.shinRX = (Math.PI / 2) * st;
      const action = intent.kind === 'seat' ? intent.action : 'idle';
      if (action === 'type') {
        tg.torsoX = 0.14; tg.headX = 0.1;
        tg.armLX = -1.25 + Math.sin(t * 19) * 0.06; tg.armRX = -1.25 + Math.sin(t * 19 + 1.7) * 0.06;
        tg.armLZ = 0.18; tg.armRZ = -0.18;
        tg.headY = Math.sin(t * 0.8) * 0.12;
      } else if (action === 'read') {
        tg.torsoX = 0.06; tg.headX = 0.22 + Math.sin(t * 0.7) * 0.04; tg.headY = Math.sin(t * 0.5) * 0.18;
        tg.armLX = -0.9; tg.armRX = -0.55; tg.armLZ = 0.12; tg.armRZ = -0.1;
      } else {
        tg.armLX = tg.armRX = -0.45; tg.headY = Math.sin(t * 0.4) * 0.3;
        tg.torsoX = -0.05 + Math.sin(t * 1.6) * 0.01;
      }
    }
    if (intent.kind === 'stand' && !walking && !sitting) {
      if (intent.pose === 'worried') { tg.armRX = -2.5; tg.armRZ = -0.5; tg.headZ = 0.14; tg.headX = 0.1; }
      if (intent.pose === 'waiting') { tg.armLX = tg.armRX = 0.15; tg.armLZ = 0.25; tg.armRZ = -0.25; tg.headY = Math.sin(t * 0.9) * 0.4; }
    }
    if (celebrating && !walking) {
      const b = Math.abs(Math.sin(t * 7));
      tg.armLX = tg.armRX = -2.9 + b * 0.25; tg.armLZ = 0.35; tg.armRZ = -0.35;
      if (!sitting) tg.bodyY = b * 1.4;
    }

    const kk = sitting && s.seatT < 1 ? 1 - Math.exp(-dt * 18) : k;
    body.current.position.y = damp(body.current.position.y, tg.bodyY * V, kk);
    torsoRef.current!.rotation.x = damp(torsoRef.current!.rotation.x, tg.torsoX, k);
    headRef.current!.rotation.x = damp(headRef.current!.rotation.x, tg.headX, k);
    headRef.current!.rotation.y = damp(headRef.current!.rotation.y, tg.headY, k * 0.5);
    headRef.current!.rotation.z = damp(headRef.current!.rotation.z, tg.headZ, k);
    armL.current!.rotation.x = damp(armL.current!.rotation.x, tg.armLX, k);
    armR.current!.rotation.x = damp(armR.current!.rotation.x, tg.armRX, k);
    armL.current!.rotation.z = damp(armL.current!.rotation.z, tg.armLZ, k);
    armR.current!.rotation.z = damp(armR.current!.rotation.z, tg.armRZ, k);
    thighL.current!.rotation.x = damp(thighL.current!.rotation.x, tg.thighLX, kk);
    thighR.current!.rotation.x = damp(thighR.current!.rotation.x, tg.thighRX, kk);
    shinL.current!.rotation.x = damp(shinL.current!.rotation.x, tg.shinLX, kk);
    shinR.current!.rotation.x = damp(shinR.current!.rotation.x, tg.shinRX, kk);
  });

  if (intent.kind === 'absent') return null;
  const glyph = STATUS_GLYPH[p.status];

  return (
    <group ref={root}>
      {p.selected && <mesh geometry={ringGeo} material={glowMat} />}
      <group
        ref={body}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { setHovered(false); document.body.style.cursor = ''; }}
        onClick={(e) => { e.stopPropagation(); if (e.delta > 4) return; p.onSelect(); }}
      >
        <group position={[0, RIG.hipY * V, 0]}>
          <group ref={thighL} position={[-2.4 * V, 0, 0]}>
            <Part boxes={parts.thigh} mat={mat} glowMat={glowMat} />
            <group ref={shinL} position={[0, -RIG.thigh * V, 0]}><Part boxes={parts.shin} mat={mat} glowMat={glowMat} /></group>
          </group>
          <group ref={thighR} position={[2.4 * V, 0, 0]}>
            <Part boxes={parts.thigh} mat={mat} glowMat={glowMat} />
            <group ref={shinR} position={[0, -RIG.thigh * V, 0]}><Part boxes={parts.shin} mat={mat} glowMat={glowMat} /></group>
          </group>
          <group ref={torsoRef}>
            <Part boxes={parts.torso} mat={mat} glowMat={glowMat} />
            <group ref={armL} position={[-RIG.shoulderX * V, RIG.shoulderY * V, 0]}><Part boxes={parts.arm} mat={mat} glowMat={glowMat} /></group>
            <group ref={armR} position={[RIG.shoulderX * V, RIG.shoulderY * V, 0]}><Part boxes={parts.arm} mat={mat} glowMat={glowMat} /></group>
            <group ref={headRef} position={[0, RIG.torsoH * V, 0]}><Part boxes={parts.head} mat={mat} glowMat={glowMat} /></group>
          </group>
        </group>
        <Html position={[0, 2.45, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className="flex flex-col items-center gap-1" style={{ transform: 'translateY(-50%)' }}>
            {(p.bubble || glyph) && (
              <div className="flex max-w-[220px] items-center gap-1.5 whitespace-nowrap rounded-[3px] border-2 border-[#1b1f26] bg-[#f5f0e6] px-1.5 py-[1px] font-pixel text-[12px] leading-[16px] text-[#1b1f26] shadow-[2px_2px_0_#1b1f26]">
                {glyph && <span style={{ color: glyph.color }} className="font-bold [text-shadow:1px_1px_0_#1b1f26]">{glyph.glyph}</span>}
                {p.bubble && <span className="truncate">{p.preview ? '[Prévia] ' : ''}{p.bubble}</span>}
              </div>
            )}
            {(hovered || p.selected) && (
              <div className="whitespace-nowrap rounded bg-[#101419]/90 px-1.5 py-0.5 text-center text-[11px] leading-tight text-[#f2f4f7]">
                <b>{p.name}</b> · {p.role}<br /><span className="text-[#9ca8b5]">{p.statusLabel}{p.preview ? ' (prévia visual)' : ''}</span>
              </div>
            )}
          </div>
        </Html>
      </group>
    </group>
  );
}
