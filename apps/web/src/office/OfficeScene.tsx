import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { AGENT_STATUS_LABEL, AGENT_STATUS_TONE, type AgentOpStatus } from '@nexus/shared';
import { Focus, Maximize, Minus, Plus, RotateCcw, RotateCw, Sun, Sunset, Moon, Home, Gauge, Layers, Tag, MapPin } from 'lucide-react';
import { useStore } from '../lib/store';
import { cn } from '../lib/format';
import { Office } from './Room';
import { Lights } from './Lights';
import { CameraRig, panBy } from './CameraRig';
import { Character } from './Character';
import { BUILDING, buildNav, roomAt, ROOMS, type WallMode } from './layout';
import { Reservations } from './nav';
import { QUALITY, useOffice, type LightPreset, type Quality } from './officeStore';
import type { CharacterLook } from './characterModel';

const WALL_MODES: Array<[WallMode, string]> = [['cutaway', 'Paredes: recorte'], ['up', 'Paredes: altas'], ['down', 'Paredes: baixas']];

function FpsMeter({ onSample }: { onSample(fps: number): void }) {
  const acc = useRef({ frames: 0, t: 0 });
  useFrame((_, dt) => {
    acc.current.frames++; acc.current.t += dt;
    if (acc.current.t >= 1) { onSample(acc.current.frames / acc.current.t); acc.current = { frames: 0, t: 0 }; }
  });
  return null;
}

const PREVIEW_STATES: AgentOpStatus[] = ['available', 'task_approved', 'editing', 'reading', 'running_command', 'awaiting_approval', 'blocked', 'completed', 'in_meeting', 'offline'];

export default function OfficeScene() {
  const { agents, events, selectedAgentId, selectAgent } = useStore();
  const view = useOffice();
  const q = QUALITY[view.quality];
  const world = useMemo(() => buildNav(), []);
  const reservations = useMemo(() => new Reservations(), []);
  const [fps, setFps] = useState(0);
  const [showPerf, setShowPerf] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const lastMessage = useMemo(() => {
    const m: Record<string, { msg: string; ts: number }> = {};
    for (const e of events) if (e.agentId) m[e.agentId] = { msg: e.message, ts: e.ts };
    return m;
  }, [events]);

  // keyboard: Q/E rotate, +/- zoom, 0 reset
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'q' || e.key === 'Q') view.rotate(-1);
      if (e.key === 'e' || e.key === 'E') view.rotate(1);
      if (e.key === '+' || e.key === '=') view.zoomBy(1.15);
      if (e.key === '-') view.zoomBy(1 / 1.15);
      if (e.key === '0') view.reset();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view]);

  useEffect(() => { if (selectedAgentId) view.focus(selectedAgentId); }, [selectedAgentId]); // eslint-disable-line

  // overview zoom fitted to the canvas: iso footprint of the building + wall height
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    let first = true;
    const ro = new ResizeObserver(() => {
      const span = (BUILDING.w + BUILDING.d) * Math.SQRT1_2;
      const fit = Math.max(16, Math.min(el.clientWidth / (span + 2), el.clientHeight / (span * 0.58 + 3.5)));
      useOffice.setState(first ? { fit, zoom: fit } : { fit });
      first = false;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const officeAgents = agents.filter((a) => world.spots[a.id]);
  const [previewTarget, setPreviewTarget] = useState<string>('orion');
  const [roomsOpen, setRoomsOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const here = roomAt(view.target);
  const previewFor = (st: AgentOpStatus) => view.set({ preview: previewTarget === 'all' ? Object.fromEntries(officeAgents.map((a) => [a.id, st])) : { ...view.preview, [previewTarget]: st } });
  const activePreview = previewTarget === 'all' ? null : view.preview[previewTarget];
  const anyPreview = Object.values(view.preview).some(Boolean);

  return (
    <div
      ref={wrap}
      className="relative min-h-0 flex-1 overflow-hidden"
      onWheel={(e) => view.zoomBy(e.deltaY > 0 ? 1 / 1.1 : 1.1)}
      onPointerDown={(e) => { if (e.button === 0 || e.button === 1 || e.button === 2) drag.current = { x: e.clientX, y: e.clientY, moved: false }; }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) < 4) return;
        d.moved = true;
        panBy(dx, dy);
        d.x = e.clientX; d.y = e.clientY;
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerLeave={() => { drag.current = null; }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Canvas
        orthographic
        flat
        shadows={q.shadows ? 'basic' : false}
        dpr={1 / q.pixel}
        gl={{ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
        camera={{ zoom: 62, near: 0.1, far: 200, position: [30, 30, 30] }}
        style={{ imageRendering: 'pixelated' }}
        onPointerMissed={() => selectAgent(null)}
        frameloop={view.animate ? 'always' : 'demand'}
      >
        <Suspense fallback={null}>
          <CameraRig />
          <Lights />
          <Office />
          {officeAgents.map((a) => {
            const preview = view.preview[a.id] ?? null;
            const status = preview ?? a.status;
            const traits = (a.character?.traits ?? {}) as Record<string, string>;
            const look: CharacterLook = { palette: a.character?.palette ?? {}, hair: traits.hair ?? 'short', outfit: traits.outfit ?? 'hoodie', accessory: traits.accessory ?? '' };
            const last = lastMessage[a.id];
            const bubble = preview ? AGENT_STATUS_LABEL[preview] : (status !== 'offline' && status !== 'available' && last ? last.msg : null);
            return (
              <group key={a.id}>
                <Character
                  agentId={a.id} name={a.name} role={a.role} look={look} accent={a.accentColor}
                  status={status} statusLabel={AGENT_STATUS_LABEL[status]} bubble={bubble} preview={Boolean(preview)}
                  nav={world.nav} reservations={reservations} spots={world.spots[a.id]!} spawn={world.spawn}
                  selected={selectedAgentId === a.id} onSelect={() => selectAgent(a.id)} animate={view.animate}
                />
              </group>
            );
          })}
          {showPerf && <FpsMeter onSample={setFps} />}
        </Suspense>
      </Canvas>

      {/* ── overlays (crisp DOM, not pixelated) ── */}
      <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1.5">
        <div className="pointer-events-auto flex items-center gap-2 rounded-md border border-border-subtle bg-surface/85 px-2.5 py-1.5 text-xs backdrop-blur">
          <span className="font-pixel text-[13px] text-accent">{here?.name ?? 'Área externa'}</span>
          <span className="text-text-3">Bitcrew</span>
          <button className="ml-1 flex items-center gap-1 rounded px-1 text-text-2 hover:bg-hover hover:text-text" onClick={() => setRoomsOpen(!roomsOpen)} aria-expanded={roomsOpen}><MapPin size={12} />Ir para</button>
        </div>
        {roomsOpen && (
          <div className="pointer-events-auto grid grid-cols-2 gap-0.5 rounded-md border border-border-subtle bg-surface/90 p-1 text-xs backdrop-blur">
            {ROOMS.filter((r) => r.id !== 'corridor').map((r) => (
              <button key={r.id} className={cn('rounded px-2 py-1 text-left text-text-2 hover:bg-hover hover:text-text', here?.id === r.id && 'bg-elevated text-text')}
                onClick={() => { useOffice.setState({ target: { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 }, zoom: Math.max(view.zoom, 64) }); setRoomsOpen(false); }}>{r.name}</button>
            ))}
          </div>
        )}
        {anyPreview && (
          <div className="pointer-events-auto rounded-md border border-agent/50 bg-agent/15 px-2.5 py-1 text-2xs font-semibold uppercase tracking-wider text-agent">
            Prévia visual local — não é atividade real
          </div>
        )}
      </div>

      <div onPointerDown={(e) => e.stopPropagation()} className="absolute right-3 top-3 flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-0.5 rounded-md border border-border-subtle bg-surface/85 p-0.5 backdrop-blur">
          <Btn label="Girar à esquerda (Q)" onClick={() => view.rotate(-1)}><RotateCcw size={14} /></Btn>
          <Btn label="Girar à direita (E)" onClick={() => view.rotate(1)}><RotateCw size={14} /></Btn>
          <Sep />
          <Btn label="Afastar (-)" onClick={() => view.zoomBy(1 / 1.2)}><Minus size={14} /></Btn>
          <Btn label="Aproximar (+)" onClick={() => view.zoomBy(1.2)}><Plus size={14} /></Btn>
          <Btn label="Visão geral (0)" onClick={() => view.reset()}><Home size={14} /></Btn>
          <Btn label="Focar no funcionário selecionado" onClick={() => view.focus(selectedAgentId ?? 'orion')}><Focus size={14} /></Btn>
          <Btn label="Tela cheia" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : wrap.current?.requestFullscreen())}><Maximize size={14} /></Btn>
        </div>
        <div className="flex items-center gap-0.5 rounded-md border border-border-subtle bg-surface/85 p-0.5 backdrop-blur">
          {([['morning', <Sun size={14} key="m" />, 'Manhã'], ['afternoon', <Sunset size={14} key="a" />, 'Tarde'], ['night', <Moon size={14} key="n" />, 'Noite']] as Array<[LightPreset, React.ReactNode, string]>).map(([id, icon, label]) => (
            <Btn key={id} label={label} active={view.light === id} onClick={() => view.set({ light: id })}>{icon}</Btn>
          ))}
          <Sep />
          <select aria-label="Qualidade gráfica" value={view.quality} onChange={(e) => view.set({ quality: e.target.value as Quality })}
            className="h-7 rounded bg-transparent px-1 text-xs text-text-2 outline-none hover:text-text">
            {(Object.keys(QUALITY) as Quality[]).map((k) => <option key={k} value={k}>{QUALITY[k].label}</option>)}
          </select>
          <Btn label={WALL_MODES.find(([m]) => m === view.wallMode)![1]} active={view.wallMode !== 'cutaway'} onClick={() => { const i = WALL_MODES.findIndex(([m]) => m === view.wallMode); view.set({ wallMode: WALL_MODES[(i + 1) % WALL_MODES.length]![0] }); }}><Layers size={14} /></Btn>
          <Btn label="Nomes das salas" active={view.labels} onClick={() => view.set({ labels: !view.labels })}><Tag size={14} /></Btn>
          <Btn label="Medir FPS" active={showPerf} onClick={() => setShowPerf(!showPerf)}><Gauge size={14} /></Btn>
        </div>
        {showPerf && <div className="rounded bg-surface/85 px-2 py-0.5 font-mono text-2xs text-text-2">{fps ? `${fps.toFixed(0)} FPS` : '…'} · pixel {q.pixel}× · sombras {q.shadows ? 'on' : 'off'}</div>}
      </div>

      {/* visual preview panel — local only, labelled, never touches the server */}
      <div onPointerDown={(e) => e.stopPropagation()} className="absolute bottom-3 left-3 max-w-[560px] rounded-md border border-border-subtle bg-surface/85 p-2 backdrop-blur">
        <div className={cn('flex items-center justify-between gap-3 text-2xs', (previewOpen || anyPreview) && 'mb-1')}>
          <button aria-expanded={previewOpen || anyPreview} onClick={() => setPreviewOpen(!previewOpen)} className="font-semibold uppercase tracking-wider text-text-3 hover:text-text">{previewOpen || anyPreview ? '▾' : '▸'} Prévia de animações (local, sem IA)</button>
          <select aria-label="Funcionário da prévia" value={previewTarget} onChange={(e) => setPreviewTarget(e.target.value)} className="h-6 rounded border border-border bg-transparent px-1 text-2xs text-text-2 outline-none">
            {officeAgents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            <option value="all">Todos</option>
          </select>
          <button className="ml-auto text-text-3 hover:text-text" onClick={() => view.set({ preview: {} })}>usar estado real</button>
        </div>
        {(previewOpen || anyPreview) && <div className="flex flex-wrap gap-1">
          {PREVIEW_STATES.map((st) => (
            <button key={st} onClick={() => previewFor(st)}
              className={cn('h-6 rounded border px-1.5 text-2xs', activePreview === st ? 'border-agent bg-agent/15 text-text' : 'border-border text-text-2 hover:text-text')}>
              <span className={cn('mr-1 inline-block h-1.5 w-1.5 rounded-full', { neutral: 'bg-text-3', info: 'bg-accent-2', success: 'bg-success', warning: 'bg-warning', error: 'bg-error', agent: 'bg-agent' }[AGENT_STATUS_TONE[st]])} />
              {AGENT_STATUS_LABEL[st]}
            </button>
          ))}
        </div>}
      </div>
    </div>
  );
}

function Btn({ label, onClick, children, active }: { label: string; onClick(): void; children: React.ReactNode; active?: boolean }) {
  return (
    <button aria-label={label} title={label} onClick={onClick} onPointerDown={(e) => e.stopPropagation()}
      className={cn('grid h-7 w-7 place-items-center rounded text-text-2 hover:bg-hover hover:text-text', active && 'bg-elevated text-accent')}>
      {children}
    </button>
  );
}
const Sep = () => <span className="mx-0.5 h-4 w-px bg-border" />;
