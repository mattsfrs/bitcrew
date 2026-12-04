import type { ReactNode } from 'react';
import { TASK_STATUS_LABEL, type TaskStatus } from '@nexus/shared';
import { useStore } from '../lib/store';
import { useLive } from '../lib/useLive';
import { fmtDuration, fmtRelative } from '../lib/format';
import { PixelAvatar } from '../components/PixelAvatar';
import type { Dashboard } from '../lib/types';

const UNAVAILABLE = 'Informação indisponível';

function Tile({ label, value, hint, children }: { label: string; value: ReactNode; hint?: string; children?: ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-surface p-3.5">
      <h2 className="text-2xs font-semibold uppercase tracking-wider text-text-3">{label}</h2>
      <div className="mt-1 font-mono text-2xl tabular-nums text-text">{value}</div>
      {hint && <p className="mt-0.5 text-2xs text-text-3">{hint}</p>}
      {children && <div className="mt-3">{children}</div>}
    </section>
  );
}

/** Single-hue magnitude bars, every bar labelled with its value (identity never by color). */
function Bars({ rows }: { rows: Array<{ label: string; value: number }> }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="text-2xs text-text-3">Nenhum registro.</p>;
  return (
    <ul className="space-y-1.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(96px,40%)_1fr_32px] items-center gap-2 text-xs" title={`${r.label}: ${r.value}`}>
          <span className="truncate text-text-2">{r.label}</span>
          <span className="h-2 rounded-sm bg-elevated">
            <span className="block h-2 rounded-sm bg-accent-2" style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
          <span className="text-right font-mono tabular-nums text-text">{r.value}</span>
        </li>
      ))}
    </ul>
  );
}

const APPROVAL_KIND: Record<string, string> = {
  execution: 'Execução', scope_change: 'Mudança de escopo', delivery: 'Entrega', meeting: 'Reunião', planning: 'Planejamento', permission: 'Permissão',
};
const MEETING_STATUS: Record<string, string> = {
  awaiting_approval: 'Aguardando aprovação', approved: 'Aprovada', rejected: 'Não aprovada', running: 'Em andamento',
  completed: 'Concluída', cancelled: 'Cancelada', interrupted: 'Interrompida',
};
const EXEC_STATUS: Record<string, string> = { completed: 'Concluídas', failed: 'Falhas', cancelled: 'Canceladas', running: 'Em execução', starting: 'Iniciando', blocked: 'Bloqueadas' };

export function DashboardView() {
  const { agents } = useStore();
  const { data: d, error } = useLive<Dashboard>('/api/dashboard');
  if (error) return <div className="flex-1 p-6 text-xs text-error">Não foi possível carregar o painel: {error}</div>;
  if (!d) return <div className="flex-1 p-6 text-xs text-text-3">Carregando…</div>;

  const pct = (v: number | null | undefined) => (v == null ? null : `${Math.round(v * 100)}%`);
  const five = d.usage.plan?.windows?.five_hour?.utilization;
  const seven = d.usage.plan?.windows?.seven_day?.utilization;
  const tokens = d.usage.inputTokens == null && d.usage.outputTokens == null ? null : (d.usage.inputTokens ?? 0) + (d.usage.outputTokens ?? 0);

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex h-11 items-center gap-3 border-b border-border-subtle px-4">
        <h1 className="text-sm font-semibold">Painel</h1>
        <span className="text-2xs text-text-3">Calculado do banco local. Sem dado de origem = “{UNAVAILABLE}”.</span>
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto p-4">
        <div className="mx-auto grid max-w-[1180px] grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Tile label="Tarefas" value={d.tasks.total} hint={`${d.tasks.byStatus.done ?? 0} concluídas`} />
          <Tile label="Execuções" value={d.executions.total} hint={`${d.executions.today} hoje · ${d.executions.running} em andamento`} />
          <Tile label="Tempo de jornada hoje" value={fmtDuration(d.time.usedTodayMs)} hint={`limite diário ${fmtDuration(d.time.limitMs)} · ${d.time.shiftsTotal} jornadas no total`} />
          <Tile label="Aprovações pendentes" value={d.approvals.pending} hint="Somente o CEO decide" />

          <Tile label="Duração média de execução" value={d.executions.avgDurationMs == null ? '—' : fmtDuration(d.executions.avgDurationMs)}
            hint={d.executions.avgDurationMs == null ? `${UNAVAILABLE} (nenhuma execução concluída)` : 'execuções concluídas'} />
          <Tile label="Tokens (oficial)" value={tokens == null ? '—' : tokens.toLocaleString('pt-BR')}
            hint={tokens == null ? UNAVAILABLE : `entrada ${d.usage.inputTokens?.toLocaleString('pt-BR') ?? '—'} · saída ${d.usage.outputTokens?.toLocaleString('pt-BR') ?? '—'} (relatado pelo Claude Code)`} />
          <Tile label="Uso do plano (oficial)" value={five == null && seven == null ? '—' : `${pct(five) ?? '—'} · ${pct(seven) ?? '—'}`}
            hint={d.usage.limited ? 'Limite atingido: novas execuções bloqueadas' : five == null && seven == null ? `${UNAVAILABLE} (sem sinal do Claude Code)` : 'janela 5h · janela 7d'} />
          <Tile label="Bloqueios do guardião" value={d.guard.deniedTotal} hint="ações fora do escopo impedidas" />

          <Tile label="Estimativa de preço de lista" value={d.usage.listPriceEstimateUsd == null ? '—' : `US$ ${d.usage.listPriceEstimateUsd.toFixed(4)}`}
            hint={d.usage.listPriceEstimateUsd == null ? UNAVAILABLE : 'Estimativa informada pelo Claude Code; não é cobrança da assinatura'} />
          <Tile label="Reuniões" value={d.meetings.total}>
            <Bars rows={Object.entries(d.meetings.byStatus).map(([k, v]) => ({ label: MEETING_STATUS[k] ?? k, value: v }))} />
          </Tile>
          <Tile label="Execuções por resultado" value={d.executions.total}>
            <Bars rows={Object.entries(d.executions.byStatus).map(([k, v]) => ({ label: EXEC_STATUS[k] ?? k, value: v }))} />
          </Tile>
          <Tile label="Pendências por tipo" value={d.approvals.pending}>
            <Bars rows={Object.entries(d.approvals.pendingByKind).map(([k, v]) => ({ label: APPROVAL_KIND[k] ?? k, value: v }))} />
          </Tile>

          <section className="rounded-lg border border-border bg-surface p-3.5 md:col-span-2">
            <h2 className="text-2xs font-semibold uppercase tracking-wider text-text-3">Tarefas por status</h2>
            <div className="mt-3">
              <Bars rows={Object.entries(d.tasks.byStatus).map(([k, v]) => ({ label: TASK_STATUS_LABEL[k as TaskStatus] ?? k, value: v }))} />
            </div>
          </section>

          <section className="rounded-lg border border-border bg-surface p-3.5 md:col-span-2">
            <h2 className="text-2xs font-semibold uppercase tracking-wider text-text-3">Por funcionário</h2>
            <table className="mt-2 w-full text-xs">
              <thead className="text-left text-2xs text-text-3">
                <tr><th className="py-1 font-normal">Funcionário</th><th className="font-normal">Abertas</th><th className="font-normal">Concluídas</th><th className="font-normal">Execuções</th><th className="font-normal">Falhas</th></tr>
              </thead>
              <tbody>
                {Object.entries(d.agents).map(([id, a]) => {
                  const ag = agents.find((x) => x.id === id);
                  return (
                    <tr key={id} className="border-t border-border-subtle">
                      <td className="py-1.5">
                        <span className="flex items-center gap-2">
                          {ag && <PixelAvatar palette={ag.character?.palette} hair={String(ag.character?.traits.hair ?? '')} size={20} />}
                          {ag?.name ?? id}
                        </span>
                      </td>
                      <td className="font-mono tabular-nums">{a.tasksOpen}</td>
                      <td className="font-mono tabular-nums">{a.tasksDone}</td>
                      <td className="font-mono tabular-nums">{a.executions}</td>
                      <td className="font-mono tabular-nums">{a.failed}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          <section className="rounded-lg border border-border bg-surface p-3.5 md:col-span-2 xl:col-span-4">
            <h2 className="text-2xs font-semibold uppercase tracking-wider text-text-3">Entregas aprovadas recentes</h2>
            {d.deliveries.length === 0
              ? <p className="mt-2 text-2xs text-text-3">Nenhuma entrega aprovada ainda.</p>
              : (
                <ul className="mt-2 divide-y divide-border-subtle text-xs">
                  {d.deliveries.map((t) => (
                    <li key={t.id} className="flex items-center gap-2 py-1.5">
                      <span className="font-mono text-2xs text-text-3">{t.key}</span>
                      <span className="truncate">{t.title}</span>
                      <span className="ml-auto text-2xs text-text-3">{agents.find((a) => a.id === t.assigneeId)?.name ?? t.assigneeId} · {fmtRelative(t.updatedAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
          </section>
        </div>
      </div>
    </div>
  );
}
