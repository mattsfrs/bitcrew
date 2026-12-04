import { useEffect, useMemo, useState } from 'react';
import { AGENT_IDS, AGENT_TOOL_ALLOWLIST, POLICY, SENSITIVE_ACTIONS, type AgentId } from '@nexus/shared';
import { useStore } from '../lib/store';
import { api } from '../lib/api';
import { fmtDuration } from '../lib/format';
import { Button, Dialog, Field, Input, Select, Textarea } from './ui/primitives';
import { PixelAvatar } from './PixelAvatar';
import { JiraSettings } from './JiraSettings';

const SENSITIVE_LABEL: Record<string, string> = {
  install_dependencies: 'Instalar dependências', destructive_command: 'Comandos destrutivos', delete_files: 'Excluir arquivos',
  database_change: 'Alterar banco de dados', external_service: 'Serviços externos', use_credentials: 'Usar credenciais',
  infrastructure_change: 'Infraestrutura', git_commit: 'Commit', git_push: 'Push', git_merge: 'Merge', deploy: 'Deploy',
  may_incur_cost: 'Ações com custo', network_access: 'Acesso à rede',
};

function Checks<T extends string>({ options, value, onChange, label }: { options: readonly T[]; value: T[]; onChange(v: T[]): void; label: (o: T) => React.ReactNode }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button type="button" key={o} aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
            className={`flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs ${on ? 'border-accent-2 bg-accent-2/10 text-text' : 'border-border text-text-2 hover:text-text'}`}>
            {label(o)}
          </button>
        );
      })}
    </div>
  );
}

export function OpenCompanyDialog() {
  const { dialog, setDialog, agents, projects, state, run } = useStore();
  const maxMin = Math.floor((state?.daily.remainingMs ?? 0) / 60000);
  const [objective, setObjective] = useState('');
  const [agentIds, setAgentIds] = useState<string[]>([]);
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [duration, setDuration] = useState(120);
  const [concurrency, setConcurrency] = useState(2);
  const [sensitive, setSensitive] = useState<string[]>([]);
  const [restrictions, setRestrictions] = useState('');
  useEffect(() => { if (dialog === 'open-company') { setAgentIds(agents.map((a) => a.id)); setProjectIds(projects.map((p) => p.id)); setDuration(Math.min(120, maxMin)); } }, [dialog]); // eslint-disable-line
  const endsAt = new Date(Date.now() + duration * 60000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const valid = objective.trim().length >= 3 && agentIds.length > 0 && duration >= 5 && duration <= maxMin;

  return (
    <Dialog open={dialog === 'open-company'} onOpenChange={(o) => !o && setDialog(null)} wide
      title="Abrir empresa" description="Abrir a empresa não aprova tarefas. Os funcionários ficam disponíveis e aguardam tarefas aprovadas por você."
      footer={<>
        <Button variant="ghost" onClick={() => setDialog(null)}>Cancelar</Button>
        <Button variant="primary" disabled={!valid} onClick={() => run(() => api.post('/api/company/open', {
          objective, agentIds, projectIds, durationMinutes: duration, maxConcurrency: concurrency, allowedSensitiveActions: sensitive, restrictions,
        }), 'Empresa aberta').then((r) => r && setDialog(null))}>Confirmar abertura</Button>
      </>}>
      <div className="grid gap-4">
        <Field label="Objetivo da jornada"><Textarea value={objective} onChange={(e) => setObjective(e.target.value)} placeholder="Ex.: Finalizar o fluxo de login do app Atlas" /></Field>
        <Field group label="Funcionários autorizados">
          <Checks options={agents.map((a) => a.id)} value={agentIds} onChange={setAgentIds} label={(id) => {
            const a = agents.find((x) => x.id === id)!;
            return <><PixelAvatar palette={a.character?.palette} hair={String(a.character?.traits.hair ?? '')} size={16} />{a.name}</>;
          }} />
        </Field>
        <Field group label="Projetos autorizados" hint={projects.length ? undefined : 'Nenhum projeto cadastrado ainda.'}>
          <Checks options={projects.map((p) => p.id)} value={projectIds} onChange={setProjectIds} label={(id) => projects.find((p) => p.id === id)!.name} />
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Duração (min)" hint={`Saldo de hoje: ${fmtDuration(state?.daily.remainingMs ?? 0)}`}>
            <Input type="number" min={5} max={maxMin} value={duration} onChange={(e) => setDuration(Number(e.target.value))} />
          </Field>
          <Field label="Agentes simultâneos" hint={concurrency > 3 ? 'Atenção: mais memória e o limite do plano acaba mais rápido.' : `Máximo ${POLICY.maxConcurrency}`}>
            <Select value={concurrency} onChange={(e) => setConcurrency(Number(e.target.value))}>
              {Array.from({ length: POLICY.maxConcurrency }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </Field>
          <Field label="Encerramento"><div className="flex h-8 items-center font-mono text-sm">{endsAt}</div></Field>
        </div>
        <Field group label="Ações sensíveis permitidas nesta jornada" hint="Cada tarefa ainda precisa declarar e ter aprovada a ação específica.">
          <Checks options={SENSITIVE_ACTIONS} value={sensitive} onChange={setSensitive} label={(o) => SENSITIVE_LABEL[o]} />
        </Field>
        <Field label="Restrições"><Textarea value={restrictions} onChange={(e) => setRestrictions(e.target.value)} placeholder="Ex.: não alterar a pasta /legacy" /></Field>
      </div>
    </Dialog>
  );
}

const EMPTY_PROJECT = { name: '', description: '', objective: '', type: 'web', stack: '', localPath: '', priority: 'medium', restrictions: '' };

export function NewProjectDialog() {
  const { dialog, setDialog, agents, refresh, toast } = useStore();
  const open = dialog === 'new-project';
  const [f, setF] = useState(EMPTY_PROJECT);
  const [members, setMembers] = useState<string[]>([...AGENT_IDS]);
  const [createDir, setCreateDir] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Every "Novo projeto" starts from a clean form (it used to keep the previous project's data).
  useEffect(() => { if (open) { setF(EMPTY_PROJECT); setMembers([...AGENT_IDS]); setCreateDir(true); setError(null); } }, [open]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setError(null); };
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.post('/api/projects', { ...f, memberIds: members, createDir });
      toast({ tone: 'success', title: `Projeto criado: ${f.name.trim()}` });
      setDialog(null);
      await refresh();
    } catch (err) {
      setError((err as Error).message); // stays visible in the form instead of a toast that disappears
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && setDialog(null)} title="Novo projeto"
      footer={<>
        <Button variant="ghost" onClick={() => setDialog(null)}>Cancelar</Button>
        <Button variant="primary" disabled={busy || f.name.trim().length < 2} onClick={() => void submit()}>Criar projeto</Button>
      </>}>
      <div className="grid gap-3">
        {error && <div role="alert" className="rounded-md border border-error/40 bg-error/5 px-3 py-2 text-xs text-error">{error}</div>}
        <Field label="Nome"><Input value={f.name} onChange={set('name')} autoFocus /></Field>
        <Field label="Descrição"><Textarea value={f.description} onChange={set('description')} /></Field>
        <Field label="Objetivo"><Input value={f.objective} onChange={set('objective')} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tipo"><Select value={f.type} onChange={set('type')}>{['web', 'mobile', 'saas', 'erp', 'landing', 'api', 'design-system', 'automacao', 'docs'].map((t) => <option key={t}>{t}</option>)}</Select></Field>
          <Field label="Prioridade"><Select value={f.priority} onChange={set('priority')}><option value="low">Baixa</option><option value="medium">Média</option><option value="high">Alta</option><option value="urgent">Urgente</option></Select></Field>
        </div>
        <Field label="Stack"><Input value={f.stack} onChange={set('stack')} placeholder="React, Node, Postgres…" /></Field>
        <Field label="Caminho local" hint='Caminho absoluto; pode colar com aspas ("Copiar como caminho" do Windows). Vazio = projects/<id> neste workspace.'>
          <Input value={f.localPath} onChange={set('localPath')} placeholder="C:\\Users\\…\\meu-projeto" className="font-mono" />
        </Field>
        {f.localPath.trim() && (
          <label className="-mt-1 flex items-center gap-1.5 text-xs text-text-2">
            <input type="checkbox" checked={createDir} onChange={(e) => setCreateDir(e.target.checked)} className="accent-[var(--color-accent)]" />
            Criar a pasta se ela ainda não existir
          </label>
        )}
        <Field group label="Equipe"><Checks options={agents.map((a) => a.id)} value={members} onChange={setMembers} label={(id) => agents.find((a) => a.id === id)!.name} /></Field>
        <Field label="Restrições"><Textarea value={f.restrictions} onChange={set('restrictions')} /></Field>
      </div>
    </Dialog>
  );
}

export function NewTaskDialog() {
  const { dialog, setDialog, agents, projects, selectedAgentId, run, selectTask } = useStore();
  const [f, setF] = useState({ projectId: '', title: '', description: '', objective: '', assigneeId: 'orion', priority: 'medium', complexity: 'M', expectedResult: '' });
  const [criteria, setCriteria] = useState('');
  const [scope, setScope] = useState({ summary: '', files: '', model: 'sonnet', maxTurns: 20 });
  const [tools, setTools] = useState<string[]>(['Read', 'Glob', 'Grep']);
  const [sensitive, setSensitive] = useState<string[]>([]);
  useEffect(() => {
    if (dialog !== 'new-task') return;
    setF((x) => ({ ...x, projectId: x.projectId || projects[0]?.id || '', assigneeId: selectedAgentId ?? x.assigneeId }));
  }, [dialog]); // eslint-disable-line
  const allow = useMemo(() => AGENT_TOOL_ALLOWLIST[f.assigneeId as AgentId] ?? [], [f.assigneeId]);
  useEffect(() => setTools((t) => t.filter((x) => allow.includes(x))), [allow]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const valid = f.projectId && f.title.trim().length >= 3 && scope.summary.trim();

  const submit = () => run(async () => {
    const t = await api.post<{ id: string }>('/api/tasks', {
      ...f,
      acceptanceCriteria: criteria.split('\n').map((s) => s.trim()).filter(Boolean),
      scope: { summary: scope.summary, files: scope.files.split(/[\n,]/).map((s) => s.trim()).filter(Boolean), tools, sensitiveActions: sensitive, model: scope.model, maxTurns: scope.maxTurns },
    });
    return t;
  }, 'Tarefa criada como rascunho').then((t) => { if (t) { setDialog(null); selectTask(t.id); } });

  return (
    <Dialog open={dialog === 'new-task'} onOpenChange={(o) => !o && setDialog(null)} wide title="Nova tarefa"
      description="A tarefa nasce como rascunho. Nada é executado até você enviá-la para aprovação, aprová-la e colocá-la na fila de uma jornada aberta."
      footer={<><Button variant="ghost" onClick={() => setDialog(null)}>Cancelar</Button><Button variant="primary" disabled={!valid} onClick={submit}>Criar rascunho</Button></>}>
      <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Projeto"><Select value={f.projectId} onChange={set('projectId')}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
          <Field label="Responsável"><Select value={f.assigneeId} onChange={set('assigneeId')}>{agents.map((a) => <option key={a.id} value={a.id}>{a.name} — {a.role}</option>)}</Select></Field>
        </div>
        <Field label="Título"><Input value={f.title} onChange={set('title')} /></Field>
        <Field label="Descrição"><Textarea value={f.description} onChange={set('description')} /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Prioridade"><Select value={f.priority} onChange={set('priority')}><option value="low">Baixa</option><option value="medium">Média</option><option value="high">Alta</option><option value="urgent">Urgente</option></Select></Field>
          <Field label="Complexidade"><Select value={f.complexity} onChange={set('complexity')}><option>S</option><option>M</option><option>L</option></Select></Field>
          <Field label="Modelo"><Select value={scope.model} onChange={(e) => setScope({ ...scope, model: e.target.value })}><option value="haiku">Haiku (simples)</option><option value="sonnet">Sonnet (padrão)</option><option value="opus">Opus (complexo)</option></Select></Field>
        </div>
        <Field label="Escopo autorizado"><Textarea value={scope.summary} onChange={(e) => setScope({ ...scope, summary: e.target.value })} placeholder="O que o funcionário pode e deve fazer" /></Field>
        <Field label="Arquivos potencialmente afetados" hint="Um por linha ou separados por vírgula"><Textarea value={scope.files} onChange={(e) => setScope({ ...scope, files: e.target.value })} className="font-mono" /></Field>
        <Field group label="Ferramentas" hint="Limitadas ao que este funcionário pode usar"><Checks options={allow} value={tools} onChange={setTools} label={(t) => t === 'Figma' ? <span title="MCP remoto oficial do Figma. Leitura; criar ou alterar arquivos exige também a ação sensível external_service."><span className="font-mono">Figma</span> · leitura</span> : <span className="font-mono">{t}</span>} /></Field>
        <Field group label="Ações sensíveis necessárias"><Checks options={SENSITIVE_ACTIONS} value={sensitive} onChange={setSensitive} label={(o) => SENSITIVE_LABEL[o]} /></Field>
        <div className="grid grid-cols-[1fr_120px] gap-3">
          <Field label="Critérios de aceitação" hint="Um por linha"><Textarea value={criteria} onChange={(e) => setCriteria(e.target.value)} /></Field>
          <Field label="Máx. turnos"><Input type="number" min={1} max={60} value={scope.maxTurns} onChange={(e) => setScope({ ...scope, maxTurns: Number(e.target.value) })} /></Field>
        </div>
      </div>
    </Dialog>
  );
}

const fmtPct = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v * 100)}%`);

export function SettingsDialog() {
  const { dialog, setDialog, state, run } = useStore();
  const [usage, setUsage] = useState<{ planUsage: { available?: false; reason?: string; windows?: Record<string, { utilization: number | null }>; at?: number; status?: string | null }; records: any[] } | null>(null);
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  useEffect(() => {
    if (dialog !== 'settings') return;
    void api.get<typeof usage>('/api/usage').then(setUsage);
    void api.get<Array<{ key: string; value: unknown }>>('/api/settings').then((rows) => setSettings(Object.fromEntries(rows.map((r) => [r.key, r.value]))));
  }, [dialog]);
  const rt = state?.runtime;
  const enabled = settings['runtime.enabled'] === true;
  return (
    <Dialog open={dialog === 'settings'} onOpenChange={(o) => !o && setDialog(null)} title="Configurações" wide>
      <div className="grid gap-5 text-xs">
        <section>
          <h3 className="mb-2 text-2xs font-semibold uppercase tracking-wider text-text-3">Runtime de agentes</h3>
          <div className="rounded-md border border-border bg-bg p-3">
            <div>Modo: <b>{state?.mode === 'demo' ? 'Simulação' : 'Real (Claude Code CLI)'}</b></div>
            <div>CLI detectado: <b>{rt?.detected ? `sim — ${rt.version}` : 'não'}</b></div>
            <div className="mt-1 text-text-2">{rt?.detail}</div>
            <div className="mt-2 flex gap-2">
              <Button size="sm" onClick={() => run(() => api.post('/api/runtime/detect'), 'Detecção concluída')}>Detectar novamente</Button>
              {state?.mode === 'real' && (
                <Button size="sm" variant={enabled ? 'danger' : 'success'} disabled={!rt?.detected}
                  onClick={() => run(() => api.put('/api/settings/runtime.enabled', { value: !enabled }), enabled ? 'Execução real desabilitada' : 'Execução real habilitada').then(() => setSettings({ ...settings, 'runtime.enabled': !enabled }))}>
                  {enabled ? 'Desabilitar execução real' : 'Habilitar execução real'}
                </Button>
              )}
            </div>
            <p className="mt-2 text-2xs text-text-3">Mesmo habilitada, nenhuma execução acontece sem empresa aberta, tarefa aprovada e vaga de concorrência. API paga: desabilitada.</p>
          </div>
        </section>
        <section>
          <h3 className="mb-2 text-2xs font-semibold uppercase tracking-wider text-text-3">Uso do plano</h3>
          <div className="rounded-md border border-border bg-bg p-3">
            {usage?.planUsage.windows ? (
              <div className="font-medium">
                Oficial (Claude Code): 5h {fmtPct(usage.planUsage.windows.five_hour?.utilization)} · 7d {fmtPct(usage.planUsage.windows.seven_day?.utilization)}
                <span className="ml-2 font-normal text-text-3">recebido {usage.planUsage.at ? new Date(usage.planUsage.at).toLocaleTimeString('pt-BR') : '—'}</span>
              </div>
            ) : (
              <>
                <div className="font-medium">Informação indisponível</div>
                <div className="mt-1 text-text-2">{usage?.planUsage.reason}</div>
              </>
            )}
            <div className="mt-2 text-text-3">Registros oficiais de execuções: {usage?.records.filter((r) => r.origin === 'official').length ?? 0} · estimativas: {usage?.records.filter((r) => r.origin === 'estimate').length ?? 0} · manuais: {usage?.records.filter((r) => r.origin === 'manual').length ?? 0}</div>
          </div>
        </section>
        <section>
          <h3 className="mb-2 text-2xs font-semibold uppercase tracking-wider text-text-3">Integrações</h3>
          <JiraSettings open={dialog === 'settings'} />
        </section>
        <section>
          <h3 className="mb-2 text-2xs font-semibold uppercase tracking-wider text-text-3">Dados</h3>
          <Button size="sm" onClick={() => run(() => api.post('/api/backup'), 'Backup criado em data/backups')}>Criar backup do banco</Button>
        </section>
      </div>
    </Dialog>
  );
}
