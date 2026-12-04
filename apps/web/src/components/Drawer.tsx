import { useEffect, useState } from 'react';
import { X, Pause, Send, Ban, ListPlus, ExternalLink } from 'lucide-react';
import { AGENT_STATUS_LABEL, AGENT_STATUS_TONE, TASK_STATUS_LABEL } from '@nexus/shared';
import { useStore } from '../lib/store';
import { api } from '../lib/api';
import { fmtRelative } from '../lib/format';
import { Badge, Button, Select, Textarea } from './ui/primitives';
import { PixelAvatar } from './PixelAvatar';
import type { Approval, Task } from '../lib/types';

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] gap-2 py-1 text-xs">
      <span className="text-text-3">{k}</span><span className="text-text">{children}</span>
    </div>
  );
}

function AgentDetail({ id }: { id: string }) {
  const { agents, departments, tasks, events, state, run, setDialog, selectTask } = useStore();
  const a = agents.find((x) => x.id === id);
  if (!a) return null;
  const dept = departments.find((d) => d.id === a.departmentId);
  const running = state?.running.find((r) => r.agentId === id);
  const current = running ? tasks.find((t) => t.id === running.taskId) : undefined;
  const mine = tasks.filter((t) => t.assigneeId === id).slice(0, 8);
  const history = events.filter((e) => e.agentId === id).slice(-12).reverse();
  return (
    <>
      <div className="flex items-center gap-3 border-b border-border-subtle p-4">
        <PixelAvatar palette={a.character?.palette} hair={String(a.character?.traits.hair ?? '')} size={52} ring={a.accentColor} />
        <div className="min-w-0">
          <div className="text-[15px] font-semibold">{a.name}</div>
          <div className="text-xs text-text-2">{a.role}</div>
          <div className="mt-1 flex items-center gap-1.5">
            <Badge tone={AGENT_STATUS_TONE[a.status]}>{AGENT_STATUS_LABEL[a.status]}</Badge>
            <span className="text-2xs" style={{ color: dept?.color }}>{dept?.name}</span>
          </div>
        </div>
      </div>
      <div className="flex gap-1.5 border-b border-border-subtle px-4 py-2.5">
        <Button size="sm" onClick={() => setDialog('new-task')}><ListPlus size={13} />Solicitar tarefa</Button>
        <Button size="sm" disabled={!running} onClick={() => run(() => api.post(`/api/agents/${id}/pause`), `${a.name} pausado`)}><Pause size={13} />Pausar</Button>
        <Button size="sm" disabled title="Conversa direta não implementada. Use uma tarefa ou uma reunião (ambas com aprovação).">Conversar</Button>
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto px-4 py-3">
        <Row k="Tarefa atual">{current ? <button className="text-accent hover:underline" onClick={() => selectTask(current.id)}>{current.key} {current.title}</button> : '—'}</Row>
        <Row k="Personalidade">{a.personality.join(', ')}</Row>
        <Row k="Modelo">{a.preferredModel}</Row>
        <Row k="Ferramentas"><span className="font-mono text-2xs">{a.allowedTools.join(' · ')}</span></Row>
        <Row k="Proibidas"><span className="font-mono text-2xs text-error/80">{a.forbiddenTools.join(' · ')}</span></Row>
        <Row k="Skills"><span className="font-mono text-2xs">{a.skills.join(' · ')}</span></Row>
        <Row k="Configuração"><span className="font-mono text-2xs">{a.agentFile}</span></Row>
        <Row k="Uso">Informação indisponível</Row>

        <h4 className="mt-4 mb-1 text-2xs font-semibold uppercase tracking-wider text-text-3">Tarefas</h4>
        {mine.length === 0 && <p className="text-xs text-text-3">Nenhuma tarefa atribuída.</p>}
        {mine.map((t) => (
          <button key={t.id} onClick={() => selectTask(t.id)} className="flex w-full items-center gap-2 rounded px-1 py-1 text-left text-xs hover:bg-hover/50">
            <span className="font-mono text-2xs text-text-3">{t.key}</span><span className="flex-1 truncate">{t.title}</span>
            <span className="text-2xs text-text-2">{TASK_STATUS_LABEL[t.status]}</span>
          </button>
        ))}

        <h4 className="mt-4 mb-1 text-2xs font-semibold uppercase tracking-wider text-text-3">Histórico</h4>
        {history.length === 0 && <p className="text-xs text-text-3">Sem eventos.</p>}
        {history.map((e) => (
          <div key={e.id} className="flex gap-2 py-0.5 text-xs"><span className="w-12 shrink-0 text-text-3">{fmtRelative(e.ts)}</span><span className="text-text-2">{e.message}</span></div>
        ))}
      </div>
    </>
  );
}

function TaskDetail({ id }: { id: string }) {
  const { agents, projects, state, run } = useStore();
  const [data, setData] = useState<{ task: Task; comments: any[]; approvals: Approval[]; executions: any[] } | null>(null);
  const [comment, setComment] = useState('');
  const version = useStore((s) => s.events.length);
  useEffect(() => { void api.get<typeof data>(`/api/tasks/${id}`).then(setData).catch(() => setData(null)); }, [id, version]);
  if (!data) return <div className="p-4 text-xs text-text-3">Carregando…</div>;
  const t = data.task;
  const agent = agents.find((a) => a.id === t.assigneeId);
  const project = projects.find((p) => p.id === t.projectId);
  const canSubmit = ['draft', 'proposed', 'blocked'].includes(t.status) && Boolean(t.assigneeId);
  const canAssign = ['draft', 'proposed'].includes(t.status);
  const canEnqueue = t.status === 'approved' && state?.company.status === 'open';
  return (
    <>
      <div className="border-b border-border-subtle p-4">
        <div className="flex items-center gap-1.5 font-mono text-2xs text-text-3">
          {t.key} · {project?.name}
          {t.jira && <a href={t.jira.url} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 rounded bg-accent-2/12 px-1.5 text-accent-2 hover:underline" title="Abrir a issue no Jira">Jira {t.jira.key}<ExternalLink size={11} /></a>}
        </div>
        <div className="mt-0.5 text-[15px] font-semibold">{t.title}</div>
        <div className="mt-1.5 flex items-center gap-1.5">
          <Badge tone="info">{TASK_STATUS_LABEL[t.status]}</Badge><Badge>{t.priority}</Badge><Badge>{t.complexity}</Badge>
          <span className="text-2xs text-text-2">{agent?.name ?? 'Sem responsável'}</span>
        </div>
        {t.createdBy === 'jira' && <p className="mt-2 rounded border border-warning/30 bg-warning/10 px-2 py-1 text-2xs text-warning">Origem: Jira (texto externo). Leia a descrição com atenção antes de aprovar.</p>}
        {canAssign && (
          <label className="mt-2 flex items-center gap-2 text-2xs text-text-2">
            {t.assigneeId ? 'Responsável' : <b className="text-warning">Definir responsável</b>}
            <Select className="h-7 w-40" value={t.assigneeId ?? ''} onChange={(e) => e.target.value && run(() => api.post(`/api/tasks/${id}/assign`, { assigneeId: e.target.value }), 'Responsável definido')}>
              {!t.assigneeId && <option value="">Escolher…</option>}
              {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </label>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5 border-b border-border-subtle px-4 py-2.5">
        {canSubmit && <Button size="sm" variant="primary" onClick={() => run(() => api.post(`/api/tasks/${id}/submit`), 'Enviada para aprovação')}><Send size={13} />Enviar para aprovação</Button>}
        {canEnqueue && <Button size="sm" variant="success" onClick={() => run(() => api.post(`/api/tasks/${id}/enqueue`), 'Tarefa na fila de execução')}>Executar nesta jornada</Button>}
        {t.status === 'approved' && state?.company.status !== 'open' && <span className="self-center text-2xs text-text-3">Aprovada. Abra a empresa para executar.</span>}
        {!['done', 'cancelled', 'rejected'].includes(t.status) && (
          <Button size="sm" variant="danger" onClick={() => confirm('Cancelar esta tarefa?') && run(() => api.post(`/api/tasks/${id}/cancel`), 'Tarefa cancelada')}><Ban size={13} />Cancelar</Button>
        )}
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto px-4 py-3">
        {t.description && <p className="mb-2 text-xs text-text-2 whitespace-pre-wrap">{t.description}</p>}
        <Row k="Objetivo">{t.objective || '—'}</Row>
        <Row k="Escopo">{t.scope.summary}</Row>
        <Row k="Arquivos"><span className="font-mono text-2xs">{t.scope.files.join(', ') || '—'}</span></Row>
        <Row k="Ferramentas"><span className="font-mono text-2xs">{t.scope.tools.join(' · ') || '—'}</span></Row>
        <Row k="Sensíveis">{t.scope.sensitiveActions.join(', ') || 'Nenhuma'}</Row>
        <Row k="Modelo">{t.scope.model} · máx. {t.scope.maxTurns} turnos</Row>
        {t.restrictions && <Row k="Restrições"><span className="text-warning">{t.restrictions}</span></Row>}
        <h4 className="mt-3 mb-1 text-2xs font-semibold uppercase tracking-wider text-text-3">Critérios de aceitação</h4>
        <ul className="list-disc pl-4 text-xs text-text-2">{t.acceptanceCriteria.map((c, i) => <li key={i}>{c}</li>)}</ul>
        <h4 className="mt-3 mb-1 text-2xs font-semibold uppercase tracking-wider text-text-3">Execuções</h4>
        {data.executions.length === 0 && <p className="text-xs text-text-3">Nenhuma.</p>}
        {data.executions.map((e) => (
          <div key={e.id} className="py-0.5 text-xs text-text-2"><span className="font-mono">{e.runtime}</span> · {e.status} · {fmtRelative(e.startedAt)}{e.error && <span className="text-error"> — {e.error}</span>}</div>
        ))}
        <h4 className="mt-3 mb-1 text-2xs font-semibold uppercase tracking-wider text-text-3">Comentários</h4>
        {data.comments.map((c) => (
          <div key={c.id} className="mb-1.5 rounded border border-border-subtle bg-bg px-2 py-1.5 text-xs">
            <span className="font-medium">{c.author}</span> <span className="text-text-3">{fmtRelative(c.createdAt)}</span>
            <div className="mt-0.5 whitespace-pre-wrap text-text-2">{c.body}</div>
          </div>
        ))}
        <Textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Comentar…" />
        <Button size="sm" className="mt-1.5" disabled={!comment.trim()} onClick={() => run(() => api.post(`/api/tasks/${id}/comments`, { body: comment })).then(() => setComment(''))}>Comentar</Button>
      </div>
    </>
  );
}

export function Drawer() {
  const { selectedAgentId, selectedTaskId, selectAgent } = useStore();
  if (!selectedAgentId && !selectedTaskId) return null;
  return (
    <aside className="flex w-[360px] shrink-0 flex-col border-l border-border bg-surface" aria-label="Detalhes">
      <div className="flex h-9 items-center justify-between border-b border-border-subtle px-3">
        <span className="text-2xs font-semibold uppercase tracking-wider text-text-3">{selectedAgentId ? 'Funcionário' : 'Tarefa'}</span>
        <Button variant="ghost" size="icon" aria-label="Fechar detalhes" onClick={() => selectAgent(null)}><X size={14} /></Button>
      </div>
      {selectedAgentId ? <AgentDetail id={selectedAgentId} /> : <TaskDetail id={selectedTaskId!} />}
    </aside>
  );
}
