import { useEffect, useState } from 'react';
import { Archive, ArchiveRestore, Trash2 } from 'lucide-react';
import { useStore } from '../lib/store';
import { api } from '../lib/api';
import { fmtRelative } from '../lib/format';
import { Badge, Button, Dialog, Input } from './ui/primitives';
import type { Project } from '../lib/types';

type Row = Project & { archived: boolean; deleteBlocker: string | null };

/** Archive (reversible) or delete (records only, never the folder on disk) projects. */
export function ManageProjectsDialog() {
  const { dialog, setDialog, refresh, toast } = useStore();
  const open = dialog === 'manage-projects';
  const [rows, setRows] = useState<Row[]>([]);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<{ id: string; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => api.get<Row[]>('/api/projects?include=all').then((r) => setRows(r.sort((a, b) => Number(a.archived) - Number(b.archived) || b.createdAt - a.createdAt)));
  useEffect(() => { if (open) { setConfirming(null); setTyped(''); setError(null); void load(); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (id: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      toast({ tone: 'success', title: ok });
      setConfirming(null);
      setTyped('');
      await Promise.all([load(), refresh()]);
    } catch (err) {
      setError({ id, msg: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const active = rows.filter((r) => !r.archived);
  const archived = rows.filter((r) => r.archived);
  const section = (title: string, list: Row[]) => list.length > 0 && (
    <div>
      <div className="mb-1 text-2xs font-semibold uppercase tracking-wider text-text-3">{title} · {list.length}</div>
      <ul className="divide-y divide-border-subtle rounded-md border border-border-subtle">
        {list.map((p) => (
          <li key={p.id} className="px-3 py-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="truncate text-[13px] font-medium">{p.name}</span>
              {p.archived && <Badge tone="neutral">Arquivado</Badge>}
              <span className="text-2xs text-text-3">criado {fmtRelative(p.createdAt)}</span>
              <div className="ml-auto flex shrink-0 gap-1.5">
                {p.archived
                  ? <Button size="sm" disabled={busy} onClick={() => act(p.id, () => api.post(`/api/projects/${p.id}/archive`, { archived: false }), `Projeto desarquivado: ${p.name}`)}><ArchiveRestore size={13} />Desarquivar</Button>
                  : <Button size="sm" disabled={busy} onClick={() => act(p.id, () => api.post(`/api/projects/${p.id}/archive`, { archived: true }), `Projeto arquivado: ${p.name}`)}><Archive size={13} />Arquivar</Button>}
                <Button size="sm" variant="danger" disabled={busy || Boolean(p.deleteBlocker)} title={p.deleteBlocker ?? undefined}
                  onClick={() => { setConfirming(p.id); setTyped(''); setError(null); }}><Trash2 size={13} />Excluir</Button>
              </div>
            </div>
            {p.localPath && <div className="mt-0.5 truncate font-mono text-2xs text-text-3">{p.localPath}</div>}
            {p.deleteBlocker && <div className="mt-0.5 text-2xs text-text-3">Exclusão indisponível: {p.deleteBlocker}</div>}
            {confirming === p.id && (
              <div className="mt-2 space-y-2 rounded-md border border-error/40 bg-error/5 p-2.5">
                <p className="text-text-2">
                  Isto apaga <b>definitivamente</b> o projeto e as tarefas, aprovações e reuniões dele <b>do banco da Bitcrew</b>. Não pode ser desfeito.
                  {' '}A pasta no disco{p.localPath ? <> (<span className="font-mono">{p.localPath}</span>)</> : ''} <b>não</b> é apagada. O registro de auditoria é mantido.
                </p>
                <label className="block text-text-2">Digite <span className="font-mono text-text">{p.name}</span> para confirmar
                  <Input value={typed} onChange={(e) => setTyped(e.target.value)} className="mt-1" aria-label="Nome do projeto para confirmar" autoFocus />
                </label>
                <div className="flex justify-end gap-1.5">
                  <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>Cancelar</Button>
                  <Button size="sm" variant="danger" disabled={busy || typed.trim() !== p.name.trim()}
                    onClick={() => act(p.id, () => api.post(`/api/projects/${p.id}/delete`, { confirmName: typed }), `Projeto excluído: ${p.name}`)}>
                    <Trash2 size={13} />Excluir definitivamente
                  </Button>
                </div>
              </div>
            )}
            {error?.id === p.id && <div role="alert" className="mt-1.5 text-error">{error.msg}</div>}
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => !o && setDialog(null)} wide title="Gerenciar projetos"
      description="Arquivar esconde o projeto e congela o trabalho dele (dá para desfazer). Excluir apaga os registros do banco e só é possível sem execuções de IA. Nenhuma das opções apaga a pasta no disco.">
      <div className="grid gap-4">
        {rows.length === 0 && <p className="py-6 text-center text-xs text-text-3">Nenhum projeto cadastrado.</p>}
        {section('Ativos', active)}
        {section('Arquivados', archived)}
        <p className="text-2xs text-text-3">Ao arquivar: aprovações pendentes das tarefas são revogadas (as tarefas voltam a rascunho), reuniões e planejamentos pendentes são cancelados e o projeto sai da jornada atual. Não é possível arquivar com trabalho em andamento ou na fila.</p>
      </div>
    </Dialog>
  );
}
