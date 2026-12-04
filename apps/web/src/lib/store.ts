import { create } from 'zustand';
import { statusFromEvent } from '@nexus/shared';
import { api } from './api';
import type { Agent, AppState, Approval, Department, NexusEvent, Notification, Project, Task } from './types';

export type View = 'dashboard' | 'office' | 'tasks' | 'approvals' | 'meetings' | 'knowledge' | 'reports';

interface Toast { id: number; tone: 'info' | 'success' | 'warning' | 'error'; title: string; body?: string }

interface Store {
  connected: boolean;
  state: AppState | null;
  agents: Agent[];
  departments: Department[];
  projects: Project[];
  tasks: Task[];
  approvals: Approval[];
  events: NexusEvent[];
  notifications: Notification[];
  toasts: Toast[];
  view: View;
  selectedAgentId: string | null;
  selectedTaskId: string | null;
  dialog: null | 'open-company' | 'new-task' | 'new-project' | 'settings' | 'plan-tasks' | 'manage-projects';
  setView(v: View): void;
  /** Report opened in the Reports view (path relative to the reports folder). */
  reportPath: string | null;
  openReport(path: string): void;
  selectAgent(id: string | null): void;
  selectTask(id: string | null): void;
  setDialog(d: Store['dialog']): void;
  toast(t: Omit<Toast, 'id'>): void;
  dismissToast(id: number): void;
  refresh(): Promise<void>;
  connect(): () => void;
  run<T>(fn: () => Promise<T>, success?: string): Promise<T | undefined>;
}

let toastSeq = 0;
const TOAST_EVENTS: Partial<Record<NexusEvent['type'], Toast['tone']>> = {
  'approval.requested': 'warning', 'agent.completed': 'success', 'agent.failed': 'error', 'task.blocked': 'warning',
  'usage.limit_detected': 'error', 'meeting.completed': 'info', 'shift.ending': 'warning', 'shift.completed': 'info', 'emergency.stop': 'error', 'execution.blocked': 'warning',
};

export const useStore = create<Store>((set, get) => ({
  connected: false, state: null, agents: [], departments: [], projects: [], tasks: [], approvals: [], events: [], notifications: [], toasts: [],
  view: 'office', selectedAgentId: null, selectedTaskId: null, dialog: null,
  setView: (view) => set({ view }),
  reportPath: null,
  openReport: (reportPath) => set({ reportPath, view: 'reports' }),
  selectAgent: (selectedAgentId) => set({ selectedAgentId, selectedTaskId: null }),
  selectTask: (selectedTaskId) => set({ selectedTaskId, selectedAgentId: null }),
  setDialog: (dialog) => set({ dialog }),
  toast: (t) => {
    const id = ++toastSeq;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] }));
    setTimeout(() => get().dismissToast(id), t.tone === 'error' ? 9000 : 5000);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  refresh: async () => {
    const [state, agents, departments, projects, tasks, approvals, notifications] = await Promise.all([
      api.get<AppState>('/api/state'), api.get<Agent[]>('/api/agents'), api.get<Department[]>('/api/departments'),
      api.get<Project[]>('/api/projects'), api.get<Task[]>('/api/tasks'), api.get<Approval[]>('/api/approvals'),
      api.get<Notification[]>('/api/notifications'),
    ]);
    set({ state, agents, departments, projects, tasks, approvals, notifications });
  },

  connect: () => {
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (refreshTimer) return;
      refreshTimer = setTimeout(() => { refreshTimer = null; void get().refresh().catch(() => {}); }, 150);
    };
    // Full resync on every (re)connection: covers a server restart or a first load while the server was down.
    const resync = () => {
      void api.get<NexusEvent[]>('/api/events').then((events) => set((s) => {
        const known = new Set(events.map((e) => e.id));
        return { events: [...events, ...s.events.filter((e) => !known.has(e.id))].sort((a, b) => a.id - b.id).slice(-500) };
      })).catch(() => {});
      void get().refresh().catch(() => {});
    };
    resync();
    // EventSource reconnects automatically and resends Last-Event-ID → server replays missed events.
    const es = new EventSource('/api/events/stream');
    es.onopen = () => { set({ connected: true }); resync(); };
    es.onerror = () => set({ connected: false });
    es.onmessage = (m) => {
      const e = JSON.parse(m.data) as NexusEvent;
      set((s) => {
        if (s.events.some((x) => x.id === e.id)) return s; // dedupe
        const events = [...s.events, e].slice(-500);
        const next = statusFromEvent(e.type, e.payload);
        const agents = next && e.agentId ? s.agents.map((a) => (a.id === e.agentId ? { ...a, status: next } : a)) : s.agents;
        return { events, agents };
      });
      const tone = TOAST_EVENTS[e.type];
      if (tone) get().toast({ tone, title: e.message });
      scheduleRefresh();
    };
    const tick = setInterval(() => {
      // Local clock only — interpolates the shift timer between server refreshes. No AI, no polling of AI.
      set((s) => {
        if (!s.state?.shift || s.state.company.status !== 'open') return s;
        const sh = s.state.shift;
        return { state: { ...s.state, shift: { ...sh, elapsedMs: sh.elapsedMs + 1000, remainingMs: Math.max(0, sh.remainingMs - 1000) } } };
      });
    }, 1000);
    return () => { es.close(); clearInterval(tick); };
  },

  run: async (fn, success) => {
    try {
      const r = await fn();
      if (success) get().toast({ tone: 'success', title: success });
      await get().refresh();
      return r;
    } catch (err) {
      get().toast({ tone: 'error', title: 'Não foi possível concluir', body: (err as Error).message });
      return undefined;
    }
  },
}));
