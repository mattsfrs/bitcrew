import { CirclePause, CirclePlay, DoorClosed, DoorOpen, OctagonX, Settings, ShieldCheck, Users, Clock3, Cpu, ListChecks } from 'lucide-react';
import { useStore, type View } from '../lib/store';
import { cn, fmtDuration } from '../lib/format';
import { api } from '../lib/api';
import { Button, Dot } from './ui/primitives';

function Stat({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="flex items-center gap-1.5 whitespace-nowrap px-2 text-xs" title={label}>
      <span className="text-text-3">{icon}</span>
      <span className="hidden text-text-2 2xl:inline">{label}</span>
      <span className={cn('font-mono tabular-nums text-text', tone)}>{value}</span>
    </div>
  );
}

const NAV: Array<{ id: View; label: string }> = [
  { id: 'dashboard', label: 'Painel' },
  { id: 'office', label: 'Escritório' },
  { id: 'tasks', label: 'Tarefas' },
  { id: 'approvals', label: 'Aprovações' },
  { id: 'meetings', label: 'Reuniões' },
  { id: 'knowledge', label: 'Conhecimento' },
  { id: 'reports', label: 'Relatórios' },
];

export function Header() {
  const { state, agents, view, setView, setDialog, run, connected } = useStore();
  if (!state) return <header className="h-12 border-b border-border bg-surface" />;
  const status = state.company.status;
  const active = state.running.length;
  const waiting = agents.filter((a) => a.status === 'awaiting_approval' || a.status === 'available').length;
  const statusMeta = {
    closed: { label: 'Fechada', tone: 'neutral' as const },
    open: { label: 'Aberta', tone: 'success' as const },
    paused: { label: 'Pausada', tone: 'warning' as const },
  }[status];

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-3">
      <div className="flex shrink-0 items-center gap-2 whitespace-nowrap pr-2">
        <div className="grid h-7 w-7 place-items-center rounded-md bg-accent font-pixel text-[15px] leading-none text-[#1a1408]">B</div>
        <div className="leading-tight">
          <div className="font-pixel text-[14px] tracking-wide">Bitcrew</div>
          <div className="text-[10px] text-text-3">AI Software House</div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 rounded-md border border-border-subtle bg-bg px-2 h-7" role="status" aria-label={`Empresa ${statusMeta.label}`}>
        <Dot tone={statusMeta.tone} pulse={status === 'open'} />
        <span className="text-xs font-medium">{statusMeta.label}</span>
        <span className={cn('ml-1 h-1.5 w-1.5 rounded-full', connected ? 'bg-success' : 'bg-error')} title={connected ? 'Conectado ao servidor local' : 'Sem conexão com o servidor local'} />
      </div>

      <nav className="ml-1 flex shrink-0 items-center gap-0.5" aria-label="Seções">
        {NAV.map((n) => (
          <button key={n.id} onClick={() => setView(n.id)}
            className={cn('h-7 whitespace-nowrap rounded-md px-2 text-[13px] transition-colors', view === n.id ? 'bg-elevated text-text' : 'text-text-2 hover:text-text')}>
            {n.label}
            {n.id === 'approvals' && state.pendingApprovals > 0 && (
              <span className="ml-1.5 rounded bg-warning/20 px-1 font-mono text-[10px] text-warning">{state.pendingApprovals}</span>
            )}
          </button>
        ))}
      </nav>

      <div className="mx-auto flex min-w-0 items-center divide-x divide-border-subtle overflow-hidden">
        <Stat icon={<Users size={13} />} label="Equipe" value={agents.length} />
        <Stat icon={<Cpu size={13} />} label="Ativos" value={`${active}/${state.shift?.maxConcurrency ?? 2}`} tone={active ? 'text-agent' : undefined} />
        <Stat icon={<ListChecks size={13} />} label="Aguardando" value={waiting} />
        <Stat icon={<ShieldCheck size={13} />} label="Aprovações" value={state.pendingApprovals} tone={state.pendingApprovals ? 'text-warning' : undefined} />
        <Stat icon={<Clock3 size={13} />} label="Jornada" value={state.shift ? fmtDuration(state.shift.remainingMs) : `${fmtDuration(state.daily.remainingMs)} hoje`} />
        <Stat icon={<Cpu size={13} />} label="Uso do plano" value={<PlanUsage u={state.planUsage ?? null} limited={state.usageLimited} />} />
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {status === 'closed' && (
          <Button variant="primary" onClick={() => setDialog('open-company')}><DoorOpen size={14} />Abrir empresa</Button>
        )}
        {status === 'open' && (
          <Button onClick={() => run(() => api.post('/api/company/pause'), 'Empresa pausada')}><CirclePause size={14} />Pausar</Button>
        )}
        {status === 'paused' && (
          <Button onClick={() => run(() => api.post('/api/company/resume'), 'Empresa retomada')}><CirclePlay size={14} />Retomar</Button>
        )}
        {status !== 'closed' && (
          <Button onClick={() => confirm('Encerrar a jornada? Execuções em andamento serão interrompidas e os arquivos preservados.') && run(() => api.post('/api/company/close'), 'Jornada encerrada')}>
            <DoorClosed size={14} />Encerrar
          </Button>
        )}
        <Button variant="danger" title="Parada de emergência: interrompe todos os processos controlados e fecha a empresa"
          onClick={() => confirm('PARADA DE EMERGÊNCIA: interromper todos os agentes agora?') && run(() => api.post('/api/company/emergency'), 'Parada de emergência executada')}>
          <OctagonX size={14} /><span className="sr-only">Parada de emergência</span>
        </Button>
        <Button variant="ghost" size="icon" aria-label="Configurações" onClick={() => setDialog('settings')}><Settings size={15} /></Button>
      </div>
    </header>
  );
}

const LIMIT_LABEL: Record<string, string> = { five_hour: '5h', seven_day: '7d', seven_day_opus: '7d Opus', seven_day_sonnet: '7d Sonnet' };

/** Shows only what the Claude Code stream officially reported. Nothing is estimated. */
function PlanUsage({ u, limited }: { u: NonNullable<import('../lib/types').AppState['planUsage']> | null; limited: boolean }) {
  if (limited) return <span className="font-sans text-error">limite atingido</span>;
  if (!u || (u.utilization == null && !u.status)) return <span className="font-sans text-text-3">indisponível</span>;
  const pctOf = (v: number) => `${Math.round(v <= 1 ? v * 100 : v)}%`;
  const wins = Object.entries(u.windows ?? {}).filter(([, w]) => w.utilization != null);
  const fmtReset = (t: number | null) => (t ? new Date(t).toLocaleString('pt-BR', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : null);
  const reset = fmtReset(u.resetsAt);
  const text = wins.length
    ? wins.map(([k, w]) => `${LIMIT_LABEL[k] ?? k} ${pctOf(w.utilization!)}`).join(' · ')
    : [u.utilization != null ? pctOf(u.utilization) : u.status === 'allowed_warning' ? 'alerta' : u.status === 'allowed' ? 'ok' : u.status, u.rateLimitType ? LIMIT_LABEL[u.rateLimitType] ?? u.rateLimitType : null].filter(Boolean).join(' · ');
  return (
    <span className={cn('font-sans', u.status === 'allowed_warning' ? 'text-warning' : 'text-text-2')}
      title={`Informado pelo Claude Code em ${new Date(u.at).toLocaleTimeString('pt-BR')}${reset ? ` · reinicia às ${reset}` : ''}`}>
      {text}
    </span>
  );
}
