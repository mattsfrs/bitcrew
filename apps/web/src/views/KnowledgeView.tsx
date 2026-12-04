import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useLive } from '../lib/useLive';
import { cn, fmtRelative } from '../lib/format';
import { Input } from '../components/ui/primitives';
import { Markdown } from '../components/Markdown';
import type { KnowledgeEntry, MarkdownFile } from '../lib/types';

const GROUP_LABEL: Record<string, string> = {
  company: 'Empresa', docs: 'Documentação técnica', 'company/knowledge/adrs': 'Decisões (ADRs)', 'company/knowledge/policies': 'Políticas',
  'company/knowledge/procedures': 'Procedimentos', 'company/knowledge/standards': 'Padrões', 'company/knowledge/learnings': 'Aprendizados',
  'company/departments': 'Departamentos', 'company/employees': 'Funcionários', 'company/reports': 'Relatórios da empresa',
};

/** Read-only view of company/ and docs/ markdown. Editing happens in the repository, never here. */
export function KnowledgeView() {
  const { data: list, error } = useLive<KnowledgeEntry[]>('/api/knowledge');
  const [selected, setSelected] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const current = selected ?? list?.[0]?.path ?? null;
  const { data: doc, error: docError } = useLive<MarkdownFile>(current ? `/api/knowledge/file?path=${encodeURIComponent(current)}` : null);

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const items = (list ?? []).filter((e) => !needle || e.title.toLowerCase().includes(needle) || e.path.toLowerCase().includes(needle));
    const map = new Map<string, KnowledgeEntry[]>();
    for (const e of items) map.set(e.group, [...(map.get(e.group) ?? []), e]);
    return [...map.entries()];
  }, [list, q]);

  return (
    <div className="flex flex-1 overflow-hidden">
      <aside className="flex w-[290px] shrink-0 flex-col border-r border-border-subtle">
        <div className="flex h-11 items-center gap-2 border-b border-border-subtle px-3">
          <h1 className="text-sm font-semibold">Conhecimento</h1>
          <span className="font-mono text-2xs text-text-3">{list?.length ?? 0}</span>
        </div>
        <div className="relative px-3 py-2">
          <Search size={13} className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-text-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrar por título ou caminho" className="w-full pl-7" aria-label="Filtrar documentos" />
        </div>
        <nav className="scroll-thin flex-1 overflow-y-auto px-2 pb-3" aria-label="Documentos">
          {error && <p className="px-2 text-2xs text-error">{error}</p>}
          {groups.map(([group, items]) => (
            <div key={group} className="mt-2">
              <div className="px-2 pb-1 text-2xs font-semibold uppercase tracking-wider text-text-3">{GROUP_LABEL[group] ?? group}</div>
              {items.map((e) => (
                <button key={e.path} onClick={() => setSelected(e.path)} title={e.path}
                  className={cn('block w-full truncate rounded-md px-2 py-1 text-left text-xs', current === e.path ? 'bg-elevated text-text' : 'text-text-2 hover:text-text')}>
                  {e.title}
                </button>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <article className="scroll-thin flex-1 overflow-y-auto">
        {docError && <p className="p-6 text-xs text-error">{docError}</p>}
        {doc && (
          <div className="mx-auto max-w-[820px] px-8 py-6">
            <div className="mb-4 flex items-center gap-2 text-2xs text-text-3">
              <span className="font-mono">{doc.path}</span>
              <span className="ml-auto">atualizado {fmtRelative(doc.updatedAt)} · somente leitura</span>
            </div>
            <Markdown source={doc.content} />
          </div>
        )}
      </article>
    </div>
  );
}
