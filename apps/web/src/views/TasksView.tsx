import { ExternalLink, ListPlus, Plus } from 'lucide-react';
import { TASK_STATUS_LABEL, type TaskStatus } from '@nexus/shared';
import { useStore } from '../lib/store';
import { cn } from '../lib/format';
import { Button } from '../components/ui/primitives';
import { PixelAvatar } from '../components/PixelAvatar';

const COLUMNS: Array<{ title: string; statuses: TaskStatus[] }> = [
  { title: 'Backlog', statuses: ['draft', 'proposed'] },
  { title: 'Aprovação', statuses: ['awaiting_approval'] },
  { title: 'Aprovadas / fila', statuses: ['approved', 'queued'] },
  { title: 'Em andamento', statuses: ['in_progress', 'blocked'] },
  { title: 'Revisão / entrega', statuses: ['in_review', 'awaiting_final_approval'] },
  { title: 'Encerradas', statuses: ['done', 'rejected', 'cancelled'] },
];

export function TasksView() {
  const { tasks, agents, projects, selectTask, selectedTaskId, setDialog } = useStore();
  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex h-11 items-center gap-2 border-b border-border-subtle px-4">
        <h1 className="text-sm font-semibold">Tarefas</h1>
        <span className="font-mono text-2xs text-text-3">{tasks.length}</span>
        <Button size="sm" className="ml-auto" disabled={!projects.length} title={projects.length ? undefined : 'Cadastre um projeto primeiro'} onClick={() => setDialog('plan-tasks')}><ListPlus size={13} />Criar a partir de prompt</Button>
        <Button size="sm" variant="primary" disabled={!projects.length} onClick={() => setDialog('new-task')}><Plus size={13} />Nova tarefa</Button>
      </div>
      <div className="scroll-thin flex flex-1 gap-3 overflow-x-auto p-3">
        {COLUMNS.map((col) => {
          const list = tasks.filter((t) => col.statuses.includes(t.status));
          return (
            <div key={col.title} className="flex w-[250px] shrink-0 flex-col rounded-lg bg-surface/60">
              <div className="flex h-8 items-center gap-2 px-3 text-2xs font-semibold uppercase tracking-wider text-text-2">
                {col.title}<span className="font-mono font-normal text-text-3">{list.length}</span>
              </div>
              <div className="scroll-thin flex-1 space-y-1.5 overflow-y-auto px-2 pb-2">
                {list.map((t) => {
                  const a = agents.find((x) => x.id === t.assigneeId);
                  return (
                    <div key={t.id} className={cn('relative rounded-md border bg-elevated transition-colors', selectedTaskId === t.id ? 'border-accent-2' : 'border-border-subtle hover:border-border')}>
                      {/* The Jira link sits outside the card button (no link nested in a button). */}
                      {t.jira && (
                        <a href={t.jira.url} target="_blank" rel="noopener noreferrer" title="Abrir a issue no Jira"
                          className="absolute left-[60px] top-[7px] z-10 inline-flex items-center gap-0.5 rounded bg-accent-2/12 px-1 font-mono text-[10px] text-accent-2 hover:underline">
                          {t.jira.key}<ExternalLink size={9} />
                        </a>
                      )}
                      <button onClick={() => selectTask(t.id)} className="w-full px-2.5 py-2 text-left">
                        <div className="flex items-center gap-1.5">
                          <span className="w-[52px] shrink-0 truncate font-mono text-[10px] text-text-3">{t.key}</span>
                          <span className={cn('ml-auto text-[10px]', t.status === 'blocked' ? 'text-warning' : t.status === 'rejected' ? 'text-error' : 'text-text-3')}>{TASK_STATUS_LABEL[t.status]}</span>
                        </div>
                        <div className="mt-0.5 line-clamp-2 text-[13px] leading-snug">{t.title}</div>
                        <div className="mt-1.5 flex items-center gap-1.5 text-2xs text-text-3">
                          {a && <PixelAvatar palette={a.character?.palette} hair={String(a.character?.traits.hair ?? '')} size={16} />}
                          {a?.name ?? (t.assigneeId ? '' : <span className="text-warning">Sem responsável</span>)}<span className="ml-auto">{projects.find((p) => p.id === t.projectId)?.name}</span>
                        </div>
                      </button>
                    </div>
                  );
                })}
                {list.length === 0 && <div className="px-1 py-2 text-2xs text-text-3">Vazio</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
