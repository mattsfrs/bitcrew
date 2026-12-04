import { useState } from 'react';
import { Check, Clock, PenLine, X, ShieldAlert } from 'lucide-react';
import { useStore } from '../lib/store';
import { api } from '../lib/api';
import { cn, fmtRelative } from '../lib/format';
import { Badge, Button, Textarea } from '../components/ui/primitives';
import { PixelAvatar } from '../components/PixelAvatar';
import type { Approval } from '../lib/types';

const KIND_LABEL: Record<string, string> = {
  shift: 'Jornada', planning: 'Planejamento', execution: 'Execução', scope_change: 'Mudança de escopo', permission: 'Permissão',
  tool: 'Ferramenta', command: 'Comando', integration: 'Integração', delivery: 'Entrega', publication: 'Publicação', meeting: 'Reunião',
};
const STATUS_TONE: Record<string, 'warning' | 'success' | 'error' | 'neutral' | 'info'> = {
  pending: 'warning', granted: 'success', denied: 'error', deferred: 'neutral', changes_requested: 'info', revoked: 'neutral',
};
const STATUS_LABEL: Record<string, string> = {
  pending: 'Pendente', granted: 'Aprovada', denied: 'Rejeitada', deferred: 'Adiada', changes_requested: 'Alterações pedidas', revoked: 'Revogada',
};

function Decision({ a }: { a: Approval }) {
  const { run, agents } = useStore();
  const [note, setNote] = useState('');
  const [restrictions, setRestrictions] = useState('');
  const [mode, setMode] = useState<'none' | 'restrict'>('none');
  const agent = agents.find((x) => x.id === a.agentId);
  const scope = a.payload.scope as undefined | { summary: string; files: string[]; tools: string[]; sensitiveActions: string[]; model: string; maxTurns: number };
  const decide = (decision: string) => run(() => api.post(`/api/approvals/${a.id}/decide`, { decision, note: note || undefined, restrictions: restrictions || undefined }), 'Decisão registrada');

  return (
    <div className="rounded-lg border border-border bg-surface">
      <div className="flex items-start gap-3 border-b border-border-subtle px-4 py-3">
        {agent && <PixelAvatar palette={agent.character?.palette} hair={String(agent.character?.traits.hair ?? '')} size={32} />}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Badge tone="warning">{KIND_LABEL[a.kind] ?? a.kind}</Badge>
            <span className="font-mono text-2xs text-text-3">{String(a.payload.key ?? '')}</span>
            {a.payload.origin?.kind === 'jira' && <Badge tone="error">Origem: Jira (texto externo){a.payload.origin.key ? ` · ${a.payload.origin.key}` : ''}</Badge>}
            <span className="ml-auto text-2xs text-text-3">solicitado por {a.requestedBy} · {fmtRelative(a.createdAt)}</span>
          </div>
          <div className="mt-1 text-[14px] font-semibold">{a.title}</div>
          {a.payload.origin?.kind === 'jira' && <p className="mt-1 text-2xs text-warning">Esta tarefa veio de uma issue do Jira escrita por terceiros. Confira se a descrição não pede nada fora do escopo antes de aprovar.</p>}
          {a.description && <p className="mt-0.5 text-xs text-text-2">{a.description}</p>}
        </div>
      </div>
      {a.kind === 'meeting' && (
        <div className="grid grid-cols-2 gap-x-6 gap-y-1 px-4 py-3 text-xs">
          <div className="col-span-2"><span className="text-text-3">Participantes </span>{(a.payload.participantIds as string[]).map((id) => agents.find((x) => x.id === id)?.name ?? id).join(', ')}</div>
          <div><span className="text-text-3">Modelo </span>{String(a.payload.model)} · {String(a.payload.rounds)} rodada(s)</div>
          <div className="text-warning"><span className="text-text-3">Consumo </span>{String(a.payload.aiExecutions)} execuções de IA, uma por vez, sem ferramentas</div>
          <div className="col-span-2 text-text-3">Aprovar não inicia a reunião: você a inicia em Reuniões, com a empresa aberta.</div>
        </div>
      )}
      {a.kind === 'planning' && (
        <div className="grid gap-1 px-4 py-3 text-xs">
          <div><span className="text-text-3">Responsável </span>Atlas · modelo {String(a.payload.model)}</div>
          <div className="text-warning"><span className="text-text-3">Consumo </span>1 execução de IA, sem ferramentas</div>
          <details><summary className="cursor-pointer text-text-3">Prompt completo</summary><pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap rounded bg-bg p-2 font-mono text-2xs text-text-2">{String(a.payload.prompt ?? '')}</pre></details>
          <div className="text-text-3">Se a empresa estiver aberta com o Atlas e o projeto, começa ao aprovar; senão, inicie em Tarefas → Criar a partir de prompt. Cada tarefa proposta volta para cá.</div>
        </div>
      )}
      {scope && (
        <div className="grid grid-cols-2 gap-x-6 gap-y-1 px-4 py-3 text-xs">
          <div><span className="text-text-3">Responsável </span>{agent?.name}</div>
          <div><span className="text-text-3">Modelo </span>{scope.model} · {scope.maxTurns} turnos</div>
          <div className="col-span-2"><span className="text-text-3">Escopo </span>{scope.summary}</div>
          <div className="col-span-2"><span className="text-text-3">Arquivos </span><span className="font-mono text-2xs">{scope.files.join(', ') || '—'}</span></div>
          <div><span className="text-text-3">Ferramentas </span><span className="font-mono text-2xs">{scope.tools.join(' · ') || '—'}</span></div>
          <div className={cn(scope.sensitiveActions.length > 0 && 'text-warning')}>
            {scope.sensitiveActions.length > 0 && <ShieldAlert size={12} className="mr-1 inline" />}
            <span className="text-text-3">Ações sensíveis </span>{scope.sensitiveActions.join(', ') || 'nenhuma'}
          </div>
          {Array.isArray(a.payload.acceptanceCriteria) && a.payload.acceptanceCriteria.length > 0 && (
            <div className="col-span-2"><span className="text-text-3">Critérios </span>{(a.payload.acceptanceCriteria as string[]).join(' · ')}</div>
          )}
          {Array.isArray(a.payload.risks) && a.payload.risks.length > 0 && (
            <div className="col-span-2"><span className="text-text-3">Riscos </span>{(a.payload.risks as string[]).join(' · ')}</div>
          )}
        </div>
      )}
      <div className="space-y-2 border-t border-border-subtle px-4 py-3">
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Observação (opcional; obrigatória para pedir alterações)" className="min-h-[44px]" />
        {mode === 'restrict' && <Textarea value={restrictions} onChange={(e) => setRestrictions(e.target.value)} placeholder="Restrições que o funcionário deve obedecer" className="min-h-[44px]" />}
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="success" onClick={() => decide('approve')}><Check size={13} />Aprovar</Button>
          {a.kind !== 'delivery' && (mode === 'restrict'
            ? <Button size="sm" variant="success" disabled={!restrictions.trim()} onClick={() => decide('approve_with_restrictions')}>Confirmar com restrições</Button>
            : <Button size="sm" onClick={() => setMode('restrict')}>Aprovar com restrições</Button>)}
          <Button size="sm" disabled={!note.trim()} onClick={() => decide('request_changes')}><PenLine size={13} />Solicitar alterações</Button>
          <Button size="sm" onClick={() => decide('defer')}><Clock size={13} />Adiar</Button>
          <Button size="sm" variant="danger" className="ml-auto" onClick={() => decide('reject')}><X size={13} />Rejeitar</Button>
        </div>
      </div>
    </div>
  );
}

export function ApprovalsView() {
  const { approvals } = useStore();
  const [tab, setTab] = useState<'pending' | 'history'>('pending');
  const pending = approvals.filter((a) => a.status === 'pending');
  const history = approvals.filter((a) => a.status !== 'pending');
  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex h-11 items-center gap-3 border-b border-border-subtle px-4">
        <h1 className="text-sm font-semibold">Central de aprovações</h1>
        {(['pending', 'history'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={cn('h-7 rounded-md px-2.5 text-xs', tab === t ? 'bg-elevated text-text' : 'text-text-2 hover:text-text')}>
            {t === 'pending' ? `Pendentes (${pending.length})` : `Histórico (${history.length})`}
          </button>
        ))}
        <span className="ml-auto text-2xs text-text-3">Somente você pode decidir. Agentes não podem aprovar ações.</span>
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto p-4">
        <div className="mx-auto max-w-[860px] space-y-3">
          {tab === 'pending' && pending.length === 0 && <p className="py-10 text-center text-xs text-text-3">Nenhuma decisão pendente.</p>}
          {tab === 'pending' && pending.map((a) => <Decision key={a.id} a={a} />)}
          {tab === 'history' && (
            <table className="w-full text-xs">
              <thead className="text-left text-2xs uppercase tracking-wider text-text-3">
                <tr><th className="py-1.5">Quando</th><th>Tipo</th><th>Título</th><th>Solicitante</th><th>Decisão</th><th>Observação</th></tr>
              </thead>
              <tbody>
                {history.map((a) => (
                  <tr key={a.id} className="border-t border-border-subtle">
                    <td className="py-1.5 text-text-3">{fmtRelative(a.decidedAt ?? a.createdAt)}</td>
                    <td>{KIND_LABEL[a.kind] ?? a.kind}</td>
                    <td className="max-w-[280px] truncate">{a.title}</td>
                    <td className="text-text-2">{a.requestedBy}</td>
                    <td><Badge tone={STATUS_TONE[a.status]}>{STATUS_LABEL[a.status] ?? a.status}</Badge></td>
                    <td className="max-w-[200px] truncate text-text-2">{a.decisionNote || a.restrictions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
