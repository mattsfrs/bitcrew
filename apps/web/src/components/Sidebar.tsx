import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, FolderCog, FolderPlus, Plus, Search } from 'lucide-react';
import { AGENT_STATUS_LABEL, AGENT_STATUS_TONE } from '@nexus/shared';
import { useStore } from '../lib/store';
import { cn } from '../lib/format';
import { Button, Dot, SectionLabel } from './ui/primitives';
import { PixelAvatar } from './PixelAvatar';
import type { Agent } from '../lib/types';

function AgentRow({ a, current }: { a: Agent; current?: string }) {
  const { selectAgent, selectedAgentId } = useStore();
  const tone = AGENT_STATUS_TONE[a.status];
  return (
    <button onClick={() => selectAgent(a.id)}
      className={cn('flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors', selectedAgentId === a.id ? 'bg-elevated' : 'hover:bg-hover/60')}>
      <PixelAvatar palette={a.character?.palette} hair={String(a.character?.traits.hair ?? '')} size={30} ring={selectedAgentId === a.id ? a.accentColor : undefined} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[13px] font-medium">{a.name}</span>
          <Dot tone={tone} pulse={tone === 'agent'} />
        </div>
        <div className="truncate text-2xs text-text-3">{current ?? a.role}</div>
      </div>
      <span className="text-2xs text-text-2">{AGENT_STATUS_LABEL[a.status]}</span>
    </button>
  );
}

export function Sidebar() {
  const { agents, projects, tasks, departments, setDialog, selectTask, state } = useStore();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const events = useStore((s) => s.events);
  const lastActivity = useMemo(() => {
    const m: Record<string, string> = {};
    for (const e of events) if (e.agentId) m[e.agentId] = e.message;
    return m;
  }, [events]);

  const filteredAgents = useMemo(() => agents.filter((a) => !q || `${a.name} ${a.role}`.toLowerCase().includes(q.toLowerCase())), [agents, q]);
  const filteredProjects = useMemo(() => projects.filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase())), [projects, q]);

  return (
    <aside className="flex w-[272px] shrink-0 flex-col border-r border-border bg-surface">
      <div className="p-2.5">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar funcionários, projetos…" aria-label="Buscar"
            className="h-8 w-full rounded-md border border-border bg-bg pl-8 pr-2 text-[13px] placeholder:text-text-3 outline-none focus:border-accent-2" />
        </div>
      </div>

      <div className="scroll-thin flex-1 overflow-y-auto pb-3">
        <SectionLabel>Funcionários</SectionLabel>
        <div className="px-1.5">
          {departments.filter((d) => d.id !== 'executive').map((d) => {
            const list = filteredAgents.filter((a) => a.departmentId === d.id);
            if (!list.length) return null;
            return (
              <div key={d.id} className="mb-1">
                <div className="flex items-center gap-1.5 px-2 pt-1.5 text-[10px] uppercase tracking-wider text-text-3">
                  <span className="h-1.5 w-1.5 rounded-sm" style={{ background: d.color }} />{d.name}
                </div>
                {list.map((a) => <AgentRow key={a.id} a={a} current={lastActivity[a.id]} />)}
              </div>
            );
          })}
        </div>

        <SectionLabel action={<span className="flex">
          <Button variant="ghost" size="icon" aria-label="Gerenciar projetos (arquivar ou excluir)" title="Gerenciar projetos (arquivar ou excluir)" onClick={() => setDialog('manage-projects')}><FolderCog size={14} /></Button>
          <Button variant="ghost" size="icon" aria-label="Novo projeto" title="Novo projeto" onClick={() => setDialog('new-project')}><FolderPlus size={14} /></Button>
        </span>}>
          Projetos
        </SectionLabel>
        <div className="px-1.5">
          {filteredProjects.length === 0 && (
            <div className="mx-2 rounded-md border border-dashed border-border px-3 py-3 text-xs text-text-2">
              Nenhum projeto cadastrado.
              <button className="mt-1 block text-accent hover:underline" onClick={() => setDialog('new-project')}>Cadastrar primeiro projeto</button>
            </div>
          )}
          {filteredProjects.map((p) => {
            const ptasks = tasks.filter((t) => t.projectId === p.id);
            const done = ptasks.filter((t) => t.status === 'done').length;
            const expanded = open[p.id] ?? true;
            const authorized = state?.shift?.projectIds.includes(p.id);
            return (
              <div key={p.id} className="mb-0.5">
                <button className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left hover:bg-hover/60" onClick={() => setOpen((o) => ({ ...o, [p.id]: !expanded }))}>
                  {expanded ? <ChevronDown size={13} className="text-text-3" /> : <ChevronRight size={13} className="text-text-3" />}
                  <span className="flex-1 truncate text-[13px] font-medium">{p.name}</span>
                  {authorized && <span className="text-[10px] text-success" title="Autorizado na jornada">●</span>}
                  <span className="font-mono text-2xs text-text-3" title="Tarefas concluídas / total">{done}/{ptasks.length}</span>
                </button>
                {expanded && (
                  <div className="ml-4 border-l border-border-subtle pl-2">
                    {ptasks.slice(0, 6).map((t) => (
                      <button key={t.id} onClick={() => selectTask(t.id)} className="flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-xs text-text-2 hover:bg-hover/60 hover:text-text">
                        <span className="font-mono text-[10px] text-text-3">{t.key}</span><span className="truncate">{t.title}</span>
                      </button>
                    ))}
                    <button onClick={() => setDialog('new-task')} className="flex items-center gap-1 px-1.5 py-1 text-xs text-text-3 hover:text-accent">
                      <Plus size={12} />Nova tarefa
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
