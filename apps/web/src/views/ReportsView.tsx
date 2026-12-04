import { FilePlus2 } from 'lucide-react';
import { useStore } from '../lib/store';
import { useLive } from '../lib/useLive';
import { api } from '../lib/api';
import { cn, fmtRelative } from '../lib/format';
import { Badge, Button } from '../components/ui/primitives';
import { Markdown } from '../components/Markdown';
import type { MarkdownFile, ReportEntry } from '../lib/types';

const KIND: Record<ReportEntry['kind'], { label: string; tone: 'info' | 'success' | 'neutral' }> = {
  shift: { label: 'Jornada', tone: 'neutral' }, meeting: { label: 'Ata', tone: 'info' }, status: { label: 'Status', tone: 'success' },
};

/** Deterministic reports (no AI): shift reports, meeting minutes and on-demand status reports. */
export function ReportsView() {
  const { reportPath, openReport, run } = useStore();
  const { data: list, error, reload } = useLive<ReportEntry[]>('/api/reports');
  const current = reportPath ?? list?.[0]?.path ?? null;
  const { data: doc, error: docError } = useLive<MarkdownFile>(current ? `/api/reports/file?path=${encodeURIComponent(current)}` : null);

  const generate = async () => {
    const r = await run(() => api.post<{ path: string }>('/api/reports/status'), 'Relatório de status gerado');
    if (r) { reload(); openReport(r.path); }
  };

  return (
    <div className="flex flex-1 overflow-hidden">
      <aside className="flex w-[310px] shrink-0 flex-col border-r border-border-subtle">
        <div className="flex h-11 items-center gap-2 border-b border-border-subtle px-3">
          <h1 className="text-sm font-semibold">Relatórios</h1>
          <span className="font-mono text-2xs text-text-3">{list?.length ?? 0}</span>
          <Button size="sm" className="ml-auto" onClick={generate} title="Gera um relatório a partir do banco local, sem IA"><FilePlus2 size={13} />Gerar status</Button>
        </div>
        <p className="border-b border-border-subtle px-3 py-2 text-2xs text-text-3">Gerados localmente de forma determinística, sem IA.</p>
        <nav className="scroll-thin flex-1 overflow-y-auto p-2" aria-label="Relatórios">
          {error && <p className="px-2 text-2xs text-error">{error}</p>}
          {list?.length === 0 && <p className="px-2 py-6 text-center text-2xs text-text-3">Nenhum relatório ainda. Encerrar uma jornada, concluir uma reunião ou “Gerar status” cria um.</p>}
          {list?.map((r) => (
            <button key={r.path} onClick={() => openReport(r.path)}
              className={cn('mb-1 block w-full rounded-md px-2 py-1.5 text-left', current === r.path ? 'bg-elevated' : 'hover:bg-elevated/60')}>
              <div className="flex items-center gap-2">
                <Badge tone={KIND[r.kind].tone}>{KIND[r.kind].label}</Badge>
                <span className="ml-auto text-2xs text-text-3">{fmtRelative(r.createdAt)}</span>
              </div>
              <div className="mt-0.5 truncate text-xs text-text">{r.title}</div>
            </button>
          ))}
        </nav>
      </aside>
      <article className="scroll-thin flex-1 overflow-y-auto">
        {docError && <p className="p-6 text-xs text-error">{docError}</p>}
        {doc && (
          <div className="mx-auto max-w-[860px] px-8 py-6">
            <div className="mb-4 font-mono text-2xs text-text-3">{doc.path}</div>
            <Markdown source={doc.content} />
          </div>
        )}
      </article>
    </div>
  );
}
