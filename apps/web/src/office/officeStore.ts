import { create } from 'zustand';
import type { AgentOpStatus } from '@nexus/shared';
import type { Vec2 } from './nav';
import type { WallMode } from './layout';

export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export type LightPreset = 'morning' | 'afternoon' | 'night';

export const QUALITY: Record<Quality, { pixel: number; shadows: boolean; shadowMap: number; label: string }> = {
  low: { pixel: 4, shadows: false, shadowMap: 512, label: 'Baixa' },
  medium: { pixel: 3, shadows: true, shadowMap: 1024, label: 'Média' },
  high: { pixel: 2, shadows: true, shadowMap: 2048, label: 'Alta' },
  ultra: { pixel: 1.5, shadows: true, shadowMap: 2048, label: 'Ultra' },
};

const saved = (() => { try { return JSON.parse(localStorage.getItem('nexus.office') ?? '{}'); } catch { return {}; } })();

interface OfficeView {
  quality: Quality;
  light: LightPreset;
  wallMode: WallMode;
  labels: boolean;
  azIndex: number; // camera azimuth = 45° + 90°·azIndex
  zoom: number;
  target: Vec2;
  animate: boolean;
  /** Zoom that fits the whole building in the canvas (measured). */
  fit: number;
  focusNonce: number;
  focusAgentId: string | null;
  /** Local, visual-only preview of a status. Never sent to the server; always labelled "prévia". */
  preview: Record<string, AgentOpStatus | null>;
  set(p: Partial<OfficeView>): void;
  rotate(dir: 1 | -1): void;
  zoomBy(f: number): void;
  focus(agentId: string | null): void;
  reset(): void;
}

export const DEFAULT_VIEW = { azIndex: 0, zoom: 30, target: { x: 15, z: 9.5 } };

export const useOffice = create<OfficeView>((set, get) => ({
  quality: saved.quality ?? 'medium',
  light: saved.light ?? 'afternoon',
  wallMode: saved.wallMode ?? 'cutaway',
  labels: saved.labels ?? true,
  ...DEFAULT_VIEW,
  animate: true,
  fit: DEFAULT_VIEW.zoom,
  focusNonce: 0,
  focusAgentId: null,
  preview: {},
  set: (p) => {
    set(p);
    const { quality, light, wallMode, labels } = get();
    localStorage.setItem('nexus.office', JSON.stringify({ quality, light, wallMode, labels }));
  },
  rotate: (dir) => set((s) => ({ azIndex: s.azIndex + dir })),
  zoomBy: (f) => set((s) => ({ zoom: Math.min(180, Math.max(16, s.zoom * f)) })),
  focus: (focusAgentId) => set((s) => ({ focusAgentId, focusNonce: s.focusNonce + 1 })),
  reset: () => set((s) => ({ ...DEFAULT_VIEW, zoom: s.fit, target: { ...DEFAULT_VIEW.target }, focusAgentId: null })),
}));

/** Live character positions, written by characters each frame (no React re-render). */
export const characterPositions = new Map<string, Vec2>();
