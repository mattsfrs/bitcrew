import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { AGENT_IDS } from '@nexus/shared';
import { JIRA_INTERVALS, JIRA_MATCH_KINDS, JIRA_MATCH_LABEL, type JiraPublicConfig, type JiraRoute } from '@nexus/shared/jira';
import { useStore } from '../lib/store';
import { api } from '../lib/api';
import { Badge, Button, Field, Input, Select, Textarea } from './ui/primitives';

type Form = Omit<JiraPublicConfig, 'status' | 'configured' | 'tokenMask' | 'tokenStorage' | 'simulated'> & { apiToken: string };

const HEALTH: Record<JiraPublicConfig['status']['health'], { tone: 'neutral' | 'success' | 'warning' | 'error' | 'info'; label: string }> = {
  off: { tone: 'neutral', label: 'Desligada' },
  idle: { tone: 'info', label: 'Aguardando' },
  ok: { tone: 'success', label: 'Conectada' },
  error: { tone: 'error', label: 'Com erro' },
  paused: { tone: 'warning', label: 'Parada (empresa fechada)' },
};

const fmtTime = (t: number | null) => (t ? new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—');

/** Configurações → Integrações → Jira. The token field is write-only: the server only ever returns a mask. */
export function JiraSettings({ open }: { open: boolean }) {
  const { projects, agents, run, toast } = useStore();
  const [cfg, setCfg] = useState<JiraPublicConfig | null>(null);
  const [f, setF] = useState<Form | null>(null);
  const [testing, setTesting] = useState(false);

  const load = () => api.get<JiraPublicConfig>('/api/integrations/jira').then((c) => {
    setCfg(c);
    const { status: _s, configured: _c, tokenMask: _t, tokenStorage: _k, simulated: _m, ...rest } = c;
    setF({ ...rest, projectId: rest.projectId || projects[0]?.id || '', apiToken: '' });
  });
  useEffect(() => { if (open) void load(); }, [open]); // eslint-disable-line
  // Keep the status line fresh while the dialog is open.
  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => void api.get<JiraPublicConfig>('/api/integrations/jira').then(setCfg), 10_000);
    return () => clearInterval(t);
  }, [open]);

  if (!f || !cfg) return <div className="text-text-3">Carregando…</div>;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF({ ...f, [k]: v });
  const setRoute = (i: number, patch: Partial<JiraRoute>) => set('routes', f.routes.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const agentName = (id: string) => agents.find((a) => a.id === id)?.name ?? id;
  const h = HEALTH[cfg.status.health];

  const save = () => run(() => api.put<JiraPublicConfig>('/api/integrations/jira', f), 'Integração com o Jira salva').then((c) => { if (c) void load(); });
  const test = async () => {
    setTesting(true);
    try {
      const r = await api.post<{ ok: boolean; message: string }>('/api/integrations/jira/test', { baseUrl: f.baseUrl, email: f.email, apiToken: f.apiToken });
      toast({ tone: r.ok ? 'success' : 'error', title: r.ok ? 'Conexão com o Jira funcionando' : 'Falha na conexão com o Jira', body: r.message });
    } catch (e) {
      toast({ tone: 'error', title: 'Falha na conexão com o Jira', body: (e as Error).message });
    } finally { setTesting(false); }
  };
  const removeCreds = () => {
    if (!window.confirm('Remover o token salvo e desligar a integração?')) return;
    void run(() => api.post('/api/integrations/jira/remove-credentials'), 'Credenciais do Jira removidas').then(() => void load());
  };

  return (
    <div className="grid gap-3 rounded-md border border-border bg-bg p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-semibold text-text">Jira Cloud</span>
        <Badge tone={h.tone}>{h.label}</Badge>
        {cfg.simulated && <Badge tone="warning">Simulação: issues fictícias, sem chamar o Jira</Badge>}
        <label className="ml-auto flex items-center gap-1.5 text-text-2">
          <input type="checkbox" checked={f.enabled} onChange={(e) => set('enabled', e.target.checked)} /> Ligada
        </label>
      </div>
      <div className="text-text-2">
        {cfg.status.message}
        <span className="ml-2 text-text-3">Última consulta: {fmtTime(cfg.status.lastPollAt)} · próxima: {fmtTime(cfg.status.nextPollAt)} · importadas: {cfg.status.imported}{cfg.status.pendingOutbox ? ` · a enviar: ${cfg.status.pendingOutbox}` : ''}</span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Endereço do Jira Cloud"><Input value={f.baseUrl} onChange={(e) => set('baseUrl', e.target.value)} placeholder="https://suaempresa.atlassian.net" /></Field>
        <Field label="E-mail da conta"><Input type="email" autoComplete="off" value={f.email} onChange={(e) => set('email', e.target.value)} placeholder="voce@empresa.com" /></Field>
        <Field label="Token de API" hint={cfg.tokenMask ? `Salvo: ${cfg.tokenMask}${cfg.tokenStorage === 'dpapi' ? ' (protegido pelo Windows)' : ''}. Deixe em branco para manter.` : 'Crie em id.atlassian.com → Segurança → Tokens de API.'}>
          <Input type="password" autoComplete="new-password" value={f.apiToken} onChange={(e) => set('apiToken', e.target.value)} placeholder={cfg.tokenMask ?? 'Cole o token aqui'} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Consultar a cada">
            <Select value={f.intervalMinutes} onChange={(e) => set('intervalMinutes', Number(e.target.value))}>
              {JIRA_INTERVALS.map((m) => <option key={m} value={m}>{m} min</option>)}
            </Select>
          </Field>
          <Field label="Projeto de destino">
            <Select value={f.projectId} onChange={(e) => set('projectId', e.target.value)}>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
        </div>
      </div>
      <Field label="Filtro JQL" hint="Só as issues que este filtro encontrar viram tarefas. Cada issue é importada uma única vez.">
        <Textarea value={f.jql} onChange={(e) => set('jql', e.target.value)} className="min-h-[44px] font-mono text-xs" />
      </Field>

      <Field group label="Regras de roteamento" hint="A primeira regra que combinar define o funcionário. Sem regra: a tarefa fica sem responsável até você escolher.">
        <div className="grid gap-1.5">
          {f.routes.map((r, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <Select value={r.kind} onChange={(e) => setRoute(i, { kind: e.target.value as JiraRoute['kind'] })} className="w-36" aria-label="Campo da issue">
                {JIRA_MATCH_KINDS.map((k) => <option key={k} value={k}>{JIRA_MATCH_LABEL[k]}</option>)}
              </Select>
              <Input value={r.value} onChange={(e) => setRoute(i, { value: e.target.value })} placeholder="ex.: design" className="flex-1" aria-label="Valor" />
              <span className="text-text-3">→</span>
              <Select value={r.agentId} onChange={(e) => setRoute(i, { agentId: e.target.value as JiraRoute['agentId'] })} className="w-36" aria-label="Funcionário">
                {AGENT_IDS.map((id) => <option key={id} value={id}>{agentName(id)}</option>)}
              </Select>
              <Button size="icon" variant="ghost" aria-label="Remover regra" onClick={() => set('routes', f.routes.filter((_, j) => j !== i))}><Trash2 size={13} /></Button>
            </div>
          ))}
          <div><Button size="sm" variant="ghost" onClick={() => set('routes', [...f.routes, { kind: 'label', value: '', agentId: 'iris' }])}><Plus size={13} />Adicionar regra</Button></div>
        </div>
      </Field>

      <div className="grid gap-2 rounded-md border border-border-subtle p-2.5">
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-0.5" checked={f.commentsEnabled} onChange={(e) => set('commentsEnabled', e.target.checked)} />
          <span><b className="text-text">Comentar no Jira automaticamente</b> <span className="text-text-2">quando a tarefa for criada, iniciada, concluída ou cancelada. Isso publica no Jira sem pedir confirmação a cada vez; ligar fica registrado na auditoria como sua autorização.</span></span>
        </label>
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-0.5" checked={f.transitionsEnabled} onChange={(e) => set('transitionsEnabled', e.target.checked)} />
          <span><b className="text-text">Mudar o status da issue no Jira</b> <span className="text-text-2">usando o nome da transição ou do status do seu fluxo.</span></span>
        </label>
        {f.transitionsEnabled && (
          <div className="grid grid-cols-2 gap-3 pl-6">
            <Field label="Ao iniciar"><Input value={f.transitionOnStart} onChange={(e) => set('transitionOnStart', e.target.value)} placeholder="ex.: Em andamento" /></Field>
            <Field label="Ao concluir"><Input value={f.transitionOnDone} onChange={(e) => set('transitionOnDone', e.target.value)} placeholder="ex.: Concluído" /></Field>
          </div>
        )}
      </div>

      <p className="text-2xs text-text-3">
        A consulta só acontece com a empresa aberta e para ao pausar, encerrar ou na parada de emergência. Cada issue vira uma tarefa <b>proposta</b>, que só roda depois da sua aprovação.
        O texto da issue chega ao funcionário marcado como conteúdo externo. O token fica só neste computador{cfg.tokenStorage === 'plain' ? ' (sem criptografia neste sistema)' : ', criptografado pelo Windows para o seu usuário'} e nunca aparece em logs nem na tela.
      </p>

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="primary" disabled={!f.projectId} onClick={() => void save()}>Salvar</Button>
        <Button size="sm" disabled={testing} onClick={() => void test()}>{testing ? 'Testando…' : 'Testar conexão'}</Button>
        {cfg.tokenMask && <Button size="sm" variant="danger" className="ml-auto" onClick={removeCreds}>Remover credenciais</Button>}
      </div>
    </div>
  );
}
