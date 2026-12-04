import { X } from 'lucide-react';
import { useStore } from '../lib/store';
import { cn } from '../lib/format';

const BAR = { info: 'bg-accent-2', success: 'bg-success', warning: 'bg-warning', error: 'bg-error' };

export function Toasts() {
  const { toasts, dismissToast } = useStore();
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[340px] flex-col gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto flex overflow-hidden rounded-md border border-border bg-elevated shadow-xl">
          <span className={cn('w-1 shrink-0', BAR[t.tone])} />
          <div className="flex-1 px-3 py-2">
            <div className="text-[13px] font-medium">{t.title}</div>
            {t.body && <div className="mt-0.5 text-xs text-text-2">{t.body}</div>}
          </div>
          <button className="px-2 text-text-3 hover:text-text" onClick={() => dismissToast(t.id)} aria-label="Dispensar"><X size={14} /></button>
        </div>
      ))}
    </div>
  );
}
