import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Pause, Play, Search } from 'lucide-react';
import { useStore } from '../lib/store';
import { cn, fmtTime } from '../lib/format';
import { PixelAvatar } from './PixelAvatar';

const TYPE_TONE: Record<string, string> = {
  'agent.failed': 'text-error', 'usage.limit_detected': 'text-error', 'emergency.stop': 'text-error',
  'approval.requested': 'text-warning', 'task.blocked': 'text-warning', 'execution.blocked': 'text-warning',
  'agent.completed': 'text-success', 'task.completed': 'text-success', 'approval.granted': 'text-success',
};

export function ActivityPanel() {
  const { events, agents, projects } = useStore();
  const [open, setOpen] = useState(true);
  const [paused, setPaused] = useState(false);
  const [q, setQ] = useState('');
  const [agentFilter, setAgentFilter] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => events.filter((e) =>
    (!agentFilter || e.agentId === agentFilter) && (!q || `${e.message} ${e.type}`.toLowerCase().includes(q.toLowerCase())),
  ), [events, q, agentFilter]);

  useEffect(() => {
    if (!paused && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [rows.length, paused]);

  return (
    <section className={cn('shrink-0 border-t border-border bg-surface transition-[height]', open ? 'h-[200px]' : 'h-8')} aria-label="Atividades">
      <div className="flex h-8 items-center gap-2 border-b border-border-subtle px-3">
        <button className="flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wider text-text-2" onClick={() => setOpen(!open)}>
          {open ? <ChevronDown size={13} /> : <ChevronUp size={13} />}Atividades
          <span className="font-mono font-normal text-text-3">{rows.length}</span>
        </button>
        {open && (
          <>
            <div className="relative ml-2">
              <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-3" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrar" aria-label="Filtrar atividades"
                className="h-6 w-44 rounded border border-border bg-bg pl-6 pr-2 text-xs outline-none focus:border-accent-2" />
            </div>
            <select value={agentFilter} onChange={(e) => setAgentFilter(e.target.value)} aria-label="Funcionário"
              className="h-6 rounded border border-border bg-bg px-1.5 text-xs outline-none">
              <option value="">Todos</option>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <button onClick={() => setPaused(!paused)} className="ml-auto flex items-center gap-1 text-xs text-text-2 hover:text-text" aria-pressed={paused}>
              {paused ? <Play size={12} /> : <Pause size={12} />}{paused ? 'Retomar rolagem' : 'Pausar rolagem'}
            </button>
          </>
        )}
      </div>
      {open && (
        <div ref={listRef} className="scroll-thin h-[calc(100%-2rem)] overflow-y-auto font-mono text-xs">
          {rows.length === 0 && <div className="px-3 py-4 font-sans text-text-3">Sem atividades registradas.</div>}
          {rows.map((e) => {
            const a = agents.find((x) => x.id === e.agentId);
            const p = projects.find((x) => x.id === e.projectId);
            return (
              <div key={e.id} className="flex items-center gap-3 px-3 py-[3px] hover:bg-hover/40">
                <span className="w-16 shrink-0 tabular-nums text-text-3">{fmtTime(e.ts)}</span>
                <span className="flex w-24 shrink-0 items-center gap-1.5 font-sans">
                  {a ? <><PixelAvatar palette={a.character?.palette} hair={String(a.character?.traits.hair ?? '')} size={16} /><span className="text-text-2">{a.name}</span></>
                    : <span className="text-text-3">{e.source === 'ceo' ? 'CEO' : 'Sistema'}</span>}
                </span>
                <span className="w-28 shrink-0 truncate text-text-3">{p?.name ?? ''}</span>
                <span className={cn('w-36 shrink-0 truncate', TYPE_TONE[e.type] ?? 'text-text-3')}>{e.type}</span>
                <span className="truncate font-sans text-text">{e.message}</span>
                {e.simulated && <span className="ml-auto shrink-0 rounded bg-agent/15 px-1 font-sans text-[10px] text-agent">SIM</span>}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
