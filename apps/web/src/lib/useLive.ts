import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from './store';
import { api } from './api';

/**
 * Fetches a local read-only endpoint and refetches (debounced) whenever a new server event arrives.
 * Local HTTP only — no AI, no polling.
 */
export function useLive<T>(url: string | null) {
  const lastEventId = useStore((s) => s.events.at(-1)?.id ?? 0);
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const load = useCallback(() => {
    if (!url) return;
    api.get<T>(url).then((d) => { setData(d); setError(null); }).catch((e: Error) => setError(e.message));
  }, [url]);
  useEffect(() => { setData(null); load(); }, [load]);
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(load, 300);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [lastEventId, load]);
  return { data, error, reload: load };
}
