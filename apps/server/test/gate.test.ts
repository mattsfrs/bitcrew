import { describe, expect, it } from 'vitest';
import { canExecute, type GateContext } from '../src/domain/gate.ts';

const base = (): GateContext => ({
  now: 1_000_000,
  company: { status: 'open', currentShiftId: 'S1' },
  shift: { id: 'S1', status: 'active', plannedDurationMs: 3_600_000, accumulatedMs: 0, activeSince: 1_000_000, agentIds: ['orion'], projectIds: ['P1'], maxConcurrency: 2, allowedSensitiveActions: [] },
  dailyRemainingMs: 3_600_000,
  task: { id: 'T1', status: 'queued', assigneeId: 'orion', projectId: 'P1', scopeHash: 'H', scope: { summary: 's', files: [], tools: ['Read'], sensitiveActions: [], model: 'sonnet', maxTurns: 5 } },
  agent: { id: 'orion', active: true },
  approval: { id: 'A1', kind: 'execution', status: 'granted', taskId: 'T1', agentId: 'orion', projectId: 'P1', shiftId: 'S1', scopeHash: 'H' },
  runningCount: 0,
  agentIsRunning: false,
  runtimeAvailable: true,
  usageLimited: false,
});

const reasons = (c: GateContext) => { const r = canExecute(c); return r.ok ? [] : r.reasons; };

describe('execution gate', () => {
  it('allows when every condition holds', () => expect(canExecute(base()).ok).toBe(true));
  it('blocks when company closed', () => { const c = base(); c.company.status = 'closed'; expect(reasons(c)).toContain('company_not_open'); });
  it('blocks without shift', () => { const c = base(); c.shift = null; expect(reasons(c)).toContain('no_active_shift'); });
  it('blocks paused shift', () => { const c = base(); c.shift!.status = 'paused'; expect(reasons(c)).toContain('no_active_shift'); });
  it('blocks when shift time exhausted', () => { const c = base(); c.now += 3_600_001; expect(reasons(c)).toContain('shift_time_exhausted'); });
  it('blocks at daily limit', () => { const c = base(); c.dailyRemainingMs = 0; expect(reasons(c)).toContain('daily_limit_reached'); });
  it('blocks unapproved task', () => { const c = base(); c.task.status = 'awaiting_approval'; expect(reasons(c)).toContain('task_not_approved'); });
  it('blocks missing / denied approval', () => {
    const c = base(); c.approval = null; expect(reasons(c)).toContain('approval_missing');
    const d = base(); d.approval!.status = 'pending'; expect(reasons(d)).toContain('approval_missing');
    const k = base(); k.approval!.kind = 'shift'; expect(reasons(k)).toContain('approval_missing');
  });
  it.each(['taskId', 'agentId', 'projectId', 'shiftId', 'scopeHash'] as const)('blocks approval mismatched on %s', (field) => {
    const c = base(); (c.approval as any)[field] = 'other'; expect(reasons(c)).toContain('approval_mismatch');
  });
  it('blocks agent not authorized in shift', () => { const c = base(); c.shift!.agentIds = ['iris']; expect(reasons(c)).toContain('agent_not_authorized'); });
  it('blocks project not authorized in shift', () => { const c = base(); c.shift!.projectIds = []; expect(reasons(c)).toContain('project_not_authorized'); });
  it('blocks at concurrency limit', () => { const c = base(); c.runningCount = 2; expect(reasons(c)).toContain('concurrency_full'); });
  it('blocks busy agent', () => { const c = base(); c.agentIsRunning = true; expect(reasons(c)).toContain('agent_busy'); });
  it('blocks inactive agent', () => { const c = base(); c.agent!.active = false; expect(reasons(c)).toContain('agent_inactive'); });
  it('blocks tools outside agent allowlist', () => { const c = base(); c.task.assigneeId = 'sentinel'; c.approval!.agentId = 'sentinel'; c.shift!.agentIds = ['sentinel']; c.task.scope.tools = ['Edit']; expect(reasons(c)).toContain('tools_out_of_scope'); });
  it('blocks sensitive actions not allowed in shift', () => { const c = base(); c.task.scope.sensitiveActions = ['git_push']; expect(reasons(c)).toContain('sensitive_not_allowed'); });
  it('blocks when runtime unavailable or usage limited', () => {
    const c = base(); c.runtimeAvailable = false; expect(reasons(c)).toContain('runtime_unavailable');
    const u = base(); u.usageLimited = true; expect(reasons(u)).toContain('usage_limited');
  });
});
