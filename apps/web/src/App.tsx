import { useEffect } from 'react';
import { useStore } from './lib/store';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { OfficeStage } from './components/OfficeStage';
import { ActivityPanel } from './components/ActivityPanel';
import { Drawer } from './components/Drawer';
import { Toasts } from './components/Toasts';
import { NewProjectDialog, NewTaskDialog, OpenCompanyDialog, SettingsDialog } from './components/Dialogs';
import { PlanTasksDialog } from './components/PlanDialog';
import { ManageProjectsDialog } from './components/ManageProjectsDialog';
import { TasksView } from './views/TasksView';
import { ApprovalsView } from './views/ApprovalsView';
import { DashboardView } from './views/DashboardView';
import { MeetingsView } from './views/MeetingsView';
import { KnowledgeView } from './views/KnowledgeView';
import { ReportsView } from './views/ReportsView';
import type { View } from './lib/store';

const KEY_VIEWS: Record<string, View> = { 1: 'office', 2: 'tasks', 3: 'approvals', 4: 'dashboard', 5: 'meetings', 6: 'knowledge', 7: 'reports' };

export function App() {
  const { connect, view, state, setView } = useStore();
  useEffect(() => connect(), [connect]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (KEY_VIEWS[e.key]) setView(KEY_VIEWS[e.key]!);
      if (e.key === 'Escape') useStore.getState().selectAgent(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setView]);

  return (
    <div className="flex h-full flex-col">
      {state?.mode === 'demo' && (
        <div className="flex h-6 shrink-0 items-center justify-center bg-agent text-[11px] font-semibold uppercase tracking-widest text-[#1b1030]" role="status">
          Simulação — nenhum dado é real e nenhuma IA é usada
        </div>
      )}
      <Header />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="flex min-w-0 flex-1 flex-col">
          {view === 'office' && <OfficeStage />}
          {view === 'tasks' && <TasksView />}
          {view === 'approvals' && <ApprovalsView />}
          {view === 'dashboard' && <DashboardView />}
          {view === 'meetings' && <MeetingsView />}
          {view === 'knowledge' && <KnowledgeView />}
          {view === 'reports' && <ReportsView />}
          <ActivityPanel />
        </main>
        <Drawer />
      </div>
      <OpenCompanyDialog />
      <NewProjectDialog />
      <NewTaskDialog />
      <PlanTasksDialog />
      <ManageProjectsDialog />
      <SettingsDialog />
      <Toasts />
    </div>
  );
}
