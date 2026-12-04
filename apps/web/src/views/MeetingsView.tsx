import { useState } from 'react';
import { CirclePlay, FileText, Plus, Square, ShieldCheck } from 'lucide-react';
import { AGENT_IDS } from '@nexus/shared';
import { useStore } from '../lib/store';
import { useLive } from '../lib/useLive';
import { api } from '../lib/api';
import { cn, fmtRelative, fmtTime } from '../lib/format';
import { Badge, Button, Field, Input, Select, Textarea } from '../components/ui/primitives';
import { PixelAvatar } from '../components/PixelAvatar';
import { Markdown } from '../components/Markdown';
import type { Meeting, MeetingMessage } from '../lib/types';

const STATUS: Record<Meeting['status'], { label: string; tone: 'warning' | 'success' | 'error' | 'neutral' | 'info' }> = {
  awaiting_approval: { label: 'Aguardando aprovação', tone: 'warning' }, approved: { label: 'Aprovada', tone: 'success' },
  rejected: { label: 'Não aprovada', tone: 'error' }, running: { label: 'Em andamento', tone: 'info' },
  completed: { label: 'Concluída', tone: 'success' }, cancelled: { label: 'Cancelada', tone: 'neutral' }, interrupted: { label: 'Interrompida', tone: 'warning' },
};

function NewMeeting({ onCreated }: { onCreated: (id: string) => void }) {
  const { agents, projects, run } = useStore();
  const [title, setTitle] = useState('');
  const [agenda, setAgenda] = useState('');
  const [projectId, setProjectId] = useState('');
  const [participants, setParticipants] = useState<string[]>(['atlas']);
  const [rounds, setRounds] = useState(1);
  const [model, setModel] = useState<'haiku' | 'sonnet'>('haiku');
  const ai = participants.length * rounds;
  const submit = async () => {
    const m = await run(() => api.post<Meeting>('/api/meetings', { title, agenda, projectId: projectId || null, participantIds: participants, rounds, model }), 'Reunião enviada para aprovação');
    if (m) onCreated(m.id);
  };
  return (
    <div className="mx-auto max-w-[640px] space-y-3 p-6">
      <h2 className="text-sm font-semibold">Nova reunião</h2>
      <Field label="Título"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Kickoff do MVP" /></Field>
      <Field label="Pauta" hint="O que os participantes devem discutir. Cada um recebe a pauta e as falas anteriores."><Textarea value={agenda} onChange={(e) => setAgenda(e.target.value)} /></Field>
      <Field label="Projeto (opcional)">
        <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">Nenhum</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      </Field>
      <Field group label="Participantes">
        <div className="flex flex-wrap gap-1.5">
          {AGENT_IDS.map((id) => {
            const a = agents.find((x) => x.id === id);
            const on = participants.includes(id);
            return (
              <button key={id} type="button" aria-pressed={on} onClick={() => setParticipants(on ? participants.filter((p) => p !== id) : [...participants, id])}
                className={cn('flex h-8 items-center gap-1.5 rounded-md border px-2 text-xs', on ? 'border-accent-2 bg-elevated text-text' : 'border-border-subtle text-text-2')}>
                {a && <PixelAvatar palette={a.character?.palette} hair={String(a.character?.traits.hair ?? '')} size={18} />}{a?.name ?? id}
              </button>
            );
          })}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Rodadas"><Select value={rounds} onChange={(e) => setRounds(Number(e.target.value))}>{[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
        <Field label="Modelo"><Select value={model} onChange={(e) => setModel(e.target.value as 'haiku')}><option value="haiku">haiku (mais econômico)</option><option value="sonnet">sonnet</option></Select></Field>
      </div>
      <div className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-text-2">
        <ShieldCheck size={14} className="mt-0.5 shrink-0 text-warning" />
        <span>Esta reunião usará <strong className="text-text">{ai} execuç{ai === 1 ? 'ão' : 'ões'} de IA</strong> ({participants.length} participante{participants.length === 1 ? '' : 's'} × {rounds} rodada{rounds === 1 ? '' : 's'}), uma por vez, sem ferramentas. Nada roda até você aprovar <em>e</em> iniciar com a empresa aberta.</span>
      </div>
      <Button variant="primary" disabled={title.trim().length < 3 || agenda.trim().length < 3 || !participants.length} onClick={submit}>Enviar para aprovação</Button>
    </div>
  );
}

function MeetingDetail({ id }: { id: string }) {
  const { agents, run, setView, openReport, state } = useStore();
  const { data, reload } = useLive<{ meeting: Meeting; messages: MeetingMessage[] }>(`/api/meetings/${id}`);
  if (!data) return <p className="p-6 text-xs text-text-3">Carregando…</p>;
  const { meeting: m, messages } = data;
  const name = (aid: string) => agents.find((a) => a.id === aid)?.name ?? aid;
  const minutes = m.minutesPath ? `meetings/${m.minutesPath.split(/[\\/]/).pop()}` : null;
  const act = async (path: string, msg: string) => { await run(() => api.post(`/api/meetings/${id}/${path}`), msg); reload(); };
  return (
    <div className="mx-auto max-w-[820px] space-y-4 px-8 py-6">
      <div>
        <div className="flex items-center gap-2">
          <Badge tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Badge>
          <span className="text-2xs text-text-3">{m.model} · {m.rounds} rodada{m.rounds > 1 ? 's' : ''} · {m.participantIds.length * m.rounds} execuções de IA aprovadas</span>
        </div>
        <h2 className="mt-1.5 text-base font-semibold">{m.title}</h2>
        <p className="mt-1 whitespace-pre-wrap text-xs text-text-2">{m.agenda}</p>
        <p className="mt-1 text-2xs text-text-3">Participantes: {m.participantIds.map(name).join(', ')}</p>
        {m.error && <p className="mt-1 text-2xs text-warning">{m.error}</p>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {m.status === 'awaiting_approval' && <Button size="sm" onClick={() => setView('approvals')}><ShieldCheck size={13} />Decidir na Central de aprovações</Button>}
        {m.status === 'approved' && (
          <Button size="sm" variant="primary" disabled={state?.company.status !== 'open'} title={state?.company.status !== 'open' ? 'Abra a empresa para iniciar' : undefined}
            onClick={() => act('start', 'Reunião iniciada')}><CirclePlay size={13} />Iniciar reunião</Button>
        )}
        {['awaiting_approval', 'approved', 'running'].includes(m.status) && (
          <Button size="sm" variant="danger" onClick={() => act('cancel', 'Reunião cancelada')}><Square size={12} />Cancelar</Button>
        )}
        {minutes && <Button size="sm" onClick={() => openReport(minutes)}><FileText size={13} />Abrir ata</Button>}
      </div>
      <div className="space-y-2">
        {messages.length === 0 && <p className="text-2xs text-text-3">Nenhuma fala ainda.</p>}
        {messages.map((x) => {
          const a = agents.find((g) => g.id === x.agentId);
          return (
            <div key={x.id} className="rounded-lg border border-border-subtle bg-surface p-3">
              <div className="mb-1.5 flex items-center gap-2 text-xs">
                {a && <PixelAvatar palette={a.character?.palette} hair={String(a.character?.traits.hair ?? '')} size={20} />}
                <span className="font-medium">{name(x.agentId)}</span>
                <span className="text-2xs text-text-3">rodada {x.round} · {fmtTime(x.startedAt)}</span>
                {x.status === 'running' && <Badge tone="info" className="ml-auto">falando…</Badge>}
                {x.status === 'failed' && <Badge tone="error" className="ml-auto">falhou</Badge>}
                {x.status === 'cancelled' && <Badge tone="neutral" className="ml-auto">interrompido</Badge>}
              </div>
              {x.content ? <Markdown source={x.content} /> : x.error ? <p className="text-2xs text-error">{x.error}</p> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MeetingsView() {
  const { data: list } = useLive<Meeting[]>('/api/meetings');
  const [selected, setSelected] = useState<string | 'new' | null>(null);
  const current = selected ?? list?.[0]?.id ?? 'new';
  return (
    <div className="flex flex-1 overflow-hidden">
      <aside className="flex w-[300px] shrink-0 flex-col border-r border-border-subtle">
        <div className="flex h-11 items-center gap-2 border-b border-border-subtle px-3">
          <h1 className="text-sm font-semibold">Reuniões</h1>
          <span className="font-mono text-2xs text-text-3">{list?.length ?? 0}</span>
          <Button size="sm" variant="primary" className="ml-auto" onClick={() => setSelected('new')}><Plus size={13} />Nova</Button>
        </div>
        <nav className="scroll-thin flex-1 overflow-y-auto p-2" aria-label="Reuniões">
          {list?.length === 0 && <p className="px-2 py-6 text-center text-2xs text-text-3">Nenhuma reunião. Reuniões só consomem IA após sua aprovação e início.</p>}
          {list?.map((m) => (
            <button key={m.id} onClick={() => setSelected(m.id)} className={cn('mb-1 block w-full rounded-md px-2 py-1.5 text-left', current === m.id ? 'bg-elevated' : 'hover:bg-elevated/60')}>
              <div className="flex items-center gap-2">
                <Badge tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Badge>
                <span className="ml-auto text-2xs text-text-3">{fmtRelative(m.createdAt)}</span>
              </div>
              <div className="mt-0.5 truncate text-xs">{m.title}</div>
            </button>
          ))}
        </nav>
      </aside>
      <section className="scroll-thin flex-1 overflow-y-auto">
        {current === 'new' ? <NewMeeting onCreated={(id) => setSelected(id)} /> : <MeetingDetail key={current} id={current} />}
      </section>
    </div>
  );
}
