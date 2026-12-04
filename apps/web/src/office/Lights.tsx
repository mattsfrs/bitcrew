import { useEffect, useRef } from 'react';
import type { DirectionalLight } from 'three';
import { QUALITY, useOffice } from './officeStore';
import { CENTER, LAMPS } from './layout';

const PRESETS = {
  morning: { bg: '#1a2430', sky: '#cfe3ff', ground: '#6b5a48', hemi: 1.15, sun: '#fff1db', sunI: 2.3, sunPos: [10, 14, 6], lamp: 1.0, glow: 0.6 },
  afternoon: { bg: '#1f1b22', sky: '#ffe2bd', ground: '#5a4636', hemi: 1.0, sun: '#ffc98a', sunI: 2.4, sunPos: [12, 9, 9], lamp: 1.4, glow: 0.8 },
  night: { bg: '#0b0f16', sky: '#2b3a5c', ground: '#1a1a22', hemi: 0.5, sun: '#8aa6ff', sunI: 0.35, sunPos: [6, 12, 10], lamp: 5, glow: 2.2 },
} as const;

/** Local lighting only — changing it never involves AI. */
export function Lights() {
  const light = useOffice((s) => s.light);
  const quality = useOffice((s) => s.quality);
  const q = QUALITY[quality];
  const p = PRESETS[light];
  const sun = useRef<DirectionalLight>(null);

  useEffect(() => {
    if (!sun.current) return;
    sun.current.target.position.set(CENTER.x, 0, CENTER.z);
    sun.current.target.updateMatrixWorld();
  }, [quality]);

  const ext = 19;
  return (
    <>
      <color attach="background" args={[p.bg]} />
      <hemisphereLight args={[p.sky, p.ground, p.hemi]} />
      <directionalLight
        key={quality}
        ref={sun} shadow-mapSize={[q.shadowMap, q.shadowMap]} color={p.sun} intensity={p.sunI}
        position={[CENTER.x + p.sunPos[0] * 1.6, p.sunPos[1] * 1.6, CENTER.z + p.sunPos[2] * 1.6]}
        castShadow={q.shadows} shadow-bias={-0.0006} shadow-normalBias={0.03}
        shadow-camera-left={-ext} shadow-camera-right={ext} shadow-camera-top={ext} shadow-camera-bottom={-ext} shadow-camera-near={1} shadow-camera-far={80}
      />
      {LAMPS.map((l, i) => (
        <pointLight key={i} position={l.pos} color={l.color} intensity={l.kind === 'lamp' ? p.lamp : p.glow} distance={l.kind === 'lamp' ? 3.8 : 2.4} decay={2} />
      ))}
    </>
  );
}
