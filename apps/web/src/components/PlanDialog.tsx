import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Bot, FileText, Play, X } from 'lucide-react';
import { parseStructuredPlan, resolvePlanTools, type PlanState } from '@nexus/shared/plan';
import { useStore } from '../lib/store';
import { api } from '../lib/api';
import { cn, fmtRelative } from '../lib/format';
import { Badge, Button, Dialog, Field, Input, Select, Textarea } from './ui/primitives';
import { PixelAvatar } from './PixelAvatar';

const EXAMPLE = `## Atlas
- PRD da landing page: objetivo, público, seções e métricas de sucesso
  - PRD em docs/landing/PRD.md
  prioridade: alta

## Lyra
- Identidade visual: logotipo em SVG e paleta
  - Versões positiva, negativa e monocromática
  depois de: 1

## Nova
- Copy da landing: títulos, seções e chamadas para ação
  - 3 variações de título
  depois de: 1

## Orion
- Implementar a landing page conforme o PRD
  ferramentas: Read, Glob, Grep, Write, Edit, Bash
  depois de: 2, 3

## Sentinel
- Revisar acessibilidade e testes da landing
  depois de: 4`;

const PRIORITY_LABEL: Record<string, string> = { low: 'baixa', medium: 'média', high: 'alta', urgent: 'urgente' };
const PLAN_STATE: Record<PlanState, { label: string; tone: 'warning' | 'success' | 'error' | 'neutral' | 'info' }> = {
  awaiting_approval: { label: 'Aguardando aprovação', tone: 'warning' },
  approved: { label: 'Aprovado — aguardando início', tone: 'info' },
  running: { label: 'Atlas planejando', tone: 'info' },
  completed: { label: 'Concluído', tone: 'success' },
  failed: { label: 'Falhou', tone: 'error' },
  rejected: { label: 'Não aprovado', tone: 'neutral' },
  cancelled: { label: 'Cancelado', tone: 'neutral' },
};

export function PlanTasksDialog() {
  const { dialog, setDialog, projects, agents, approvals, run, state, setView } = useStore();
  const open = dialog === 'plan-tasks';
  const [tab, setTab] = useState<'structured' | 'atlas'>('structured');
  const [projectId, setProjectId] = useState('');
  const [text, setText] = useState('');
  const [submit, setSubmit] = useState(true);
  const [model, setModel] = useState<'haiku' | 'sonnet' | 'opus'>('sonnet');
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [planModel, setPlanModel] = useState<'haiku' | 'sonnet'>('sonnet');
  useEffect(() => { if (open && !projects.some((p) => p.id === projectId)) setProjectId(projects[0]?.id ?? ''); }, [open, projects]); // eslint-disable-line react-hooks/exhaustive-deps

  const parsed = useMemo(() => (text.trim() ? parseStructuredPlan(text) : { tasks: [], errors: [] }), [text]);
  const plans = approvals.filter((a) => a.kind === 'planning');
  const agentOf = (id: string) => agents.find((a) => a.id === id);
  const close = () => setDialog(null);

  const createStructured = () => run(() => api.post('/api/tasks/bulk', { projectId, submit, model, tasks: parsed.tasks }),
    `${parsed.tasks.length} tarefa(s) criada(s)${submit ? ' — aguardando sua aprovação' : ' como rascunho'}`)
    .then((r) => { if (r) { setText(''); close(); setView('tasks'); } });
  const requestPlan = () => run(() => api.post('/api/plans', { projectId, title, prompt, model: planModel }), 'Planejamento enviado para sua aprovação')
    .then((r) => { if (r) { setTitle(''); setPrompt(''); } });

  const atlasReady = state?.company.status === 'open' && state.shift?.agentIds.includes('atlas') && state.shift.projectIds.includes(projectId);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()} wide title="Criar tarefas a partir de um prompt"
      description="As tarefas nunca são aprovadas automaticamente: cada uma passa pela Central de aprovações antes de rodar."
      footer={tab === 'structured'
        ? <>
            <Button variant="ghost" onClick={close}>Cancelar</Button>
            <Button variant="primary" disabled={!projectId || !parsed.tasks.length || parsed.errors.length > 0} onClick={createStructured}>
              Criar {parsed.tasks.length || ''} tarefa{parsed.tasks.length === 1 ? '' : 's'}
            </Button>
          </>
        : <>
            <Button variant="ghost" onClick={close}>Fechar</Button>
            <Button variant="primary" disabled={!projectId || title.trim().length < 3 || prompt.trim().length < 10} onClick={requestPlan}>
              <Bot size={13} />Solicitar planejamento ao Atlas
            </Button>
          </>}>
      <div className="grid gap-3">
        <div role="tablist" aria-label="Modo" className="flex gap-1 rounded-md bg-bg p-1">
          {([['structured', 'Formato estruturado · sem IA'], ['atlas', 'Pedir ao Atlas · 1 execução de IA']] as const).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={cn('h-7 flex-1 rounded px-2 text-xs', tab === k ? 'bg-elevated text-text' : 'text-text-2 hover:text-text')}>{label}</button>
          ))}
        </div>
        <Field label="Projeto">
          <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
        </Field>

        {tab === 'structured' && <>
          <Field label="Prompt" hint='"## Nome do funcionário" e, abaixo, "- Título: descrição". Sub-itens viram critérios de aceitação. Opcional: prioridade, complexidade, ferramentas, depois de (nº da tarefa).'>
            <Textarea value={text} onChange={(e) => setText(e.target.value)} className="min-h-[200px] font-mono text-xs" placeholder={EXAMPLE} spellCheck={false} />
          </Field>
          <div className="flex items-center gap-3 text-xs">
            {!text.trim() && <Button size="sm" variant="ghost" onClick={() => setText(EXAMPLE)}><FileText size={13} />Usar exemplo</Button>}
            <label className="flex items-center gap-1.5 text-text-2">
              <input type="checkbox" checked={submit} onChange={(e) => setSubmit(e.target.checked)} className="accent-[var(--color-accent)]" />
              Enviar todas para aprovação (senão ficam como rascunho)
            </label>
            <label className="ml-auto flex items-center gap-1.5 text-text-2">Modelo
              <Select value={model} onChange={(e) => setModel(e.target.value as typeof model)} className="h-7 w-auto"><option value="haiku">Haiku</option><option value="sonnet">Sonnet</option><option value="opus">Opus</option></Select>
            </label>
          </div>
          {parsed.errors.length > 0 && (
            <ul className="space-y-0.5 rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-xs text-warning" aria-label="Problemas no prompt">
              {parsed.errors.map((e, i) => <li key={i}><AlertTriangle size={12} className="mr-1 inline" />Linha {e.line}: {e.message}</li>)}
            </ul>
          )}
          {parsed.tasks.length > 0 && (
            <div className="rounded-md border border-border-subtle" aria-label="Prévia das tarefas">
              <div className="border-b border-border-subtle px-3 py-1.5 text-2xs font-semibold uppercase tracking-wider text-text-3">Prévia · {parsed.tasks.length} tarefa(s)</div>
              <ol className="divide-y divide-border-subtle">
                {parsed.tasks.map((t, i) => {
                  const a = agentOf(t.assigneeId);
                  return (
                    <li key={i} className="flex items-start gap-2.5 px-3 py-2 text-xs">
                      <span className="w-4 shrink-0 pt-0.5 text-right font-mono text-text-3">{i + 1}</span>
                      {a && <PixelAvatar palette={a.character?.palette} hair={String(a.character?.traits.hair ?? '')} size={20} />}
                      <div className="min-w-0 flex-1">
                        <div><span className="text-text-2">{a?.name ?? t.assigneeId}</span> · <span className="font-medium text-text">{t.title}</span></div>
                        {t.description && <div className="line-clamp-2 text-text-2">{t.description}</div>}
                        <div className="mt-0.5 text-2xs text-text-3">
                          {PRIORITY_LABEL[t.priority]} · <span className="font-mono">{resolvePlanTools(t.assigneeId, t.tools).join(' · ')}</span>
                          {t.acceptanceCriteria.length > 0 && <> · {t.acceptanceCriteria.length} critério(s)</>}
                          {t.dependsOn.length > 0 && <> · depois de {t.dependsOn.map((d) => d + 1).join(', ')}</>}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
          <p className="text-2xs text-text-3">Nenhuma ação sensível é incluída; ferramentas fora da lista do funcionário são descartadas. Não consome IA.</p>
        </>}

        {tab === 'atlas' && <>
          <Field label="Título"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Lançamento da landing page" /></Field>
          <Field label="Prompt livre" hint="Descreva o que a equipe deve fazer. O Atlas divide em tarefas e escolhe o responsável de cada uma.">
            <Textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} className="min-h-[160px] text-xs" />
          </Field>
          <div className="grid grid-cols-[160px_1fr] items-start gap-3">
            <Field label="Modelo do Atlas"><Select value={planModel} onChange={(e) => setPlanModel(e.target.value as typeof planModel)}><option value="sonnet">Sonnet</option><option value="haiku">Haiku</option></Select></Field>
            <div className="rounded-md border border-border-subtle bg-bg px-3 py-2 text-xs text-text-2">
              <span className="text-warning">Consome 1 execução de IA do Atlas</span>, sem ferramentas, somente após a sua aprovação.
              {' '}{atlasReady ? 'A empresa está aberta com o Atlas e este projeto: começa assim que você aprovar.' : 'Para rodar, a empresa precisa estar aberta com o Atlas e este projeto autorizados; depois de aprovar, use Iniciar abaixo.'}
              {' '}As tarefas que ele propuser voltam para a Central de aprovações.
            </div>
          </div>
          {plans.length > 0 && (
            <div className="rounded-md border border-border-subtle">
              <div className="border-b border-border-subtle px-3 py-1.5 text-2xs font-semibold uppercase tracking-wider text-text-3">Planejamentos recentes</div>
              <ul className="divide-y divide-border-subtle">
                {plans.slice(0, 8).map((p) => {
                  const st = PLAN_STATE[(p.payload.planState as PlanState) ?? 'awaiting_approval'] ?? PLAN_STATE.awaiting_approval;
                  const created = (p.payload.createdTaskIds as string[] | undefined)?.length ?? 0;
                  const planState = p.payload.planState as PlanState;
                  return (
                    <li key={p.id} className="flex items-start gap-2 px-3 py-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-medium">{p.title.replace(/^Planejamento: /, '')}</span>
                          <Badge tone={st.tone}>{st.label}</Badge>
                          <span className="ml-auto shrink-0 text-2xs text-text-3">{fmtRelative(p.createdAt)}</span>
                        </div>
                        {planState === 'completed' && <div className="text-text-2">{created} tarefa(s) proposta(s) — veja em Aprovações.</div>}
                        {p.payload.error && <div className="text-error">{String(p.payload.error).slice(0, 240)}</div>}
                        {p.payload.outputPath && <div className="font-mono text-2xs text-text-3">Resposta: {String(p.payload.outputPath)}</div>}
                      </div>
                      {planState === 'approved' && <Button size="sm" variant="primary" onClick={() => run(() => api.post(`/api/plans/${p.id}/start`, {}), 'Planejamento iniciado')}><Play size={12} />Iniciar</Button>}
                      {(planState === 'awaiting_approval' || planState === 'approved' || planState === 'running') &&
                        <Button size="sm" variant="ghost" onClick={() => run(() => api.post(`/api/plans/${p.id}/cancel`, {}), 'Planejamento cancelado')}><X size={12} />Cancelar</Button>}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>}
      </div>
    </Dialog>
  );
}
