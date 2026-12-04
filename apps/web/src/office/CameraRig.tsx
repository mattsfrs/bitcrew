import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3, type OrthographicCamera } from 'three';
import { characterPositions, DEFAULT_VIEW, useOffice } from './officeStore';
import { BUILDING } from './layout';

const ELEVATION = Math.atan(1 / Math.SQRT2); // 35.264° — true isometric
const DIST = 40;

/** Orthographic isometric camera: smooth 90° rotations, zoom, pan, focus. Never passes under the floor. */
export function CameraRig() {
  const camera = useThree((s) => s.camera) as OrthographicCamera;
  const cur = useRef({ az: Math.PI / 4, zoom: DEFAULT_VIEW.zoom, target: new Vector3(DEFAULT_VIEW.target.x, 0.4, DEFAULT_VIEW.target.z) });
  const followUntil = useRef(0);
  const { focusNonce, focusAgentId } = useOffice();

  useEffect(() => {
    if (!focusAgentId) return;
    const p = characterPositions.get(focusAgentId);
    if (p) useOffice.setState({ target: { x: p.x, z: p.z }, zoom: Math.max(useOffice.getState().zoom, 95) });
    followUntil.current = performance.now() + 1200;
  }, [focusNonce, focusAgentId]);

  useFrame((_, dt) => {
    const s = useOffice.getState();
    const k = 1 - Math.exp(-Math.min(dt, 0.05) * 8);
    const goalAz = Math.PI / 4 + (s.azIndex * Math.PI) / 2;
    cur.current.az += (goalAz - cur.current.az) * k;
    cur.current.zoom += (s.zoom - cur.current.zoom) * k;
    cur.current.target.x += (s.target.x - cur.current.target.x) * k;
    cur.current.target.z += (s.target.z - cur.current.target.z) * k;
    const t = cur.current.target;
    const ce = Math.cos(ELEVATION), se = Math.sin(ELEVATION);
    camera.position.set(t.x + DIST * ce * Math.sin(cur.current.az), t.y + DIST * se, t.z + DIST * ce * Math.cos(cur.current.az));
    camera.lookAt(t);
    if (Math.abs(camera.zoom - cur.current.zoom) > 1e-3) {
      camera.zoom = cur.current.zoom;
      camera.updateProjectionMatrix();
    }
  });
  return null;
}

/** Converts a screen-space drag (CSS px) into a ground-plane pan for the current azimuth. */
export function panBy(dxPx: number, dyPx: number) {
  const s = useOffice.getState();
  const az = Math.PI / 4 + (s.azIndex * Math.PI) / 2;
  const right = { x: Math.cos(az), z: -Math.sin(az) };
  const fwd = { x: -Math.sin(az), z: -Math.cos(az) };
  const u = 1 / s.zoom;
  const sy = 1 / Math.sin(ELEVATION);
  const nx = s.target.x - right.x * dxPx * u + fwd.x * dyPx * u * sy;
  const nz = s.target.z - right.z * dxPx * u + fwd.z * dyPx * u * sy;
  useOffice.setState({ target: { x: Math.min(BUILDING.w + 2, Math.max(-2, nx)), z: Math.min(BUILDING.d + 2, Math.max(-2, nz)) } });
}
