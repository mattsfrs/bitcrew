import { AGENT_TOOL_ALLOWLIST, type AgentId, type GateReason, type TaskScope } from '@nexus/shared';
import { shiftRemainingMs, type ShiftClock } from './shift.ts';

export interface GateContext {
  now: number;
  company: { status: string; currentShiftId: string | null };
  shift: (ShiftClock & { id: string; agentIds: string[]; projectIds: string[]; maxConcurrency: number; allowedSensitiveActions: string[] }) | null;
  dailyRemainingMs: number;
  task: { id: string; status: string; assigneeId: string; projectId: string; scopeHash: string; scope: TaskScope };
  agent: { id: string; active: boolean } | null;
  approval: {
    id: string; kind: string; status: string; taskId: string | null; agentId: string | null;
    projectId: string | null; shiftId: string | null; scopeHash: string | null;
  } | null;
  runningCount: number;
  agentIsRunning: boolean;
  runtimeAvailable: boolean;
  usageLimited: boolean;
}

export type GateResult = { ok: true } | { ok: false; reasons: GateReason[] };

/**
 * Independent execution gate. Pure function evaluated by the server immediately before
 * any agent process is started. Every condition must hold; the UI is never trusted.
 */
export function canExecute(c: GateContext): GateResult {
  const r: GateReason[] = [];

  if (c.company.status !== 'open') r.push('company_not_open');
  if (!c.shift || c.shift.status !== 'active' || c.company.currentShiftId !== c.shift.id) {
    r.push('no_active_shift');
  } else {
    if (shiftRemainingMs(c.shift, c.now) <= 0) r.push('shift_time_exhausted');
    if (c.dailyRemainingMs <= 0) r.push('daily_limit_reached');
    if (!c.shift.agentIds.includes(c.task.assigneeId)) r.push('agent_not_authorized');
    if (!c.shift.projectIds.includes(c.task.projectId)) r.push('project_not_authorized');
    if (c.runningCount >= c.shift.maxConcurrency) r.push('concurrency_full');
    const notAllowed = c.task.scope.sensitiveActions.filter((a) => !c.shift!.allowedSensitiveActions.includes(a));
    if (notAllowed.length > 0) r.push('sensitive_not_allowed');
  }

  if (c.task.status !== 'approved' && c.task.status !== 'queued') r.push('task_not_approved');

  const a = c.approval;
  if (!a || a.status !== 'granted' || a.kind !== 'execution') {
    r.push('approval_missing');
  } else if (
    a.taskId !== c.task.id ||
    a.agentId !== c.task.assigneeId ||
    a.projectId !== c.task.projectId ||
    a.scopeHash !== c.task.scopeHash ||
    !c.shift || a.shiftId !== c.shift.id
  ) {
    r.push('approval_mismatch');
  }

  if (!c.agent || !c.agent.active) r.push('agent_inactive');
  if (c.agentIsRunning) r.push('agent_busy');

  const allow = AGENT_TOOL_ALLOWLIST[c.task.assigneeId as AgentId] ?? [];
  if (c.task.scope.tools.some((t) => !allow.includes(t))) r.push('tools_out_of_scope');

  if (!c.runtimeAvailable) r.push('runtime_unavailable');
  if (c.usageLimited) r.push('usage_limited');

  return r.length === 0 ? { ok: true } : { ok: false, reasons: r };
}
