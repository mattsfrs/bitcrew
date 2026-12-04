import { describe, expect, it } from 'vitest';
import { setup } from './helpers.ts';

describe('company starts closed and never runs AI on its own', () => {
  it('boot state is closed with zero executions', () => {
    const { nexus, runtime } = setup();
    expect(nexus.company().status).toBe('closed');
    expect(runtime.started).toHaveLength(0);
  });

  it('approving a task while closed does not execute it', async () => {
    const { nexus, runtime, makeTask, pendingApproval, flush } = setup();
    const t = makeTask();
    nexus.requestExecutionApproval(t.id, 'ceo');
    nexus.decideApproval(pendingApproval(t.id).id, 'approve');
    await flush();
    expect(nexus.task(t.id).status).toBe('approved');
    expect(runtime.started).toHaveLength(0);
  });

  it('opening the company does not run already-approved tasks', async () => {
    const { nexus, runtime, makeTask, pendingApproval, open, flush } = setup();
    const t = makeTask();
    nexus.requestExecutionApproval(t.id, 'ceo');
    nexus.decideApproval(pendingApproval(t.id).id, 'approve');
    open();
    await flush();
    expect(runtime.started).toHaveLength(0);
    nexus.enqueue(t.id); // explicit CEO action binds the grant to this shift
    await flush();
    expect(runtime.started).toHaveLength(1);
  });
});

describe('approvals', () => {
  it('rejected tasks are never executed', async () => {
    const { nexus, runtime, makeTask, pendingApproval, open, flush } = setup();
    open();
    const t = makeTask();
    nexus.requestExecutionApproval(t.id, 'ceo');
    nexus.decideApproval(pendingApproval(t.id).id, 'reject');
    expect(nexus.task(t.id).status).toBe('rejected');
    expect(() => nexus.enqueue(t.id)).toThrow();
    await flush();
    expect(runtime.started).toHaveLength(0);
  });

  it('agent proposals start as pending and are not auto-approved', () => {
    const { nexus, makeTask, db } = setup();
    void makeTask;
    const project = db.$client.prepare('select id from projects').get() as { id: string };
    const t = nexus.createTask({ projectId: project.id, title: 'Proposta do Atlas', description: '', objective: '', assigneeId: 'orion', priority: 'medium', complexity: 'S', expectedResult: '', acceptanceCriteria: [], risks: [], dependsOn: [], scope: { summary: 's', files: [], tools: ['Read'], sensitiveActions: [], model: 'haiku', maxTurns: 5 } }, 'atlas');
    expect(nexus.task(t.id).status).toBe('awaiting_approval');
    const a = db.$client.prepare('select status, requested_by from approvals where task_id = ?').get(t.id) as any;
    expect(a).toEqual({ status: 'pending', requested_by: 'atlas' });
  });

  it('scope change revokes the grant and requires a new approval', async () => {
    const { nexus, runtime, makeTask, pendingApproval, open, flush, db } = setup();
    const t = makeTask();
    nexus.requestExecutionApproval(t.id, 'ceo');
    nexus.decideApproval(pendingApproval(t.id).id, 'approve');
    nexus.updateTaskScope(t.id, { scope: { ...t.scope, files: ['src/login.tsx', 'src/secret.ts'] } });
    expect(nexus.task(t.id).status).toBe('awaiting_approval');
    const granted = db.$client.prepare("select count(*) n from approvals where task_id = ? and status = 'granted'").get(t.id) as any;
    expect(granted.n).toBe(0);
    open();
    expect(() => nexus.enqueue(t.id)).toThrow();
    await flush();
    expect(runtime.started).toHaveLength(0);
  });

  it('cannot decide the same approval twice', () => {
    const { nexus, makeTask, pendingApproval } = setup();
    const t = makeTask();
    nexus.requestExecutionApproval(t.id, 'ceo');
    const a = pendingApproval(t.id);
    nexus.decideApproval(a.id, 'approve');
    expect(() => nexus.decideApproval(a.id, 'approve')).toThrow(/decidida/);
  });

  it('rejects tools outside the agent allowlist at creation', () => {
    const { makeTask } = setup();
    expect(() => makeTask('sentinel', { tools: ['Edit'] })).toThrow(/não pode usar/);
  });
});

describe('concurrency and shift limits', () => {
  it('runs at most maxConcurrency agents at once', async () => {
    const { nexus, runtime, makeTask, pendingApproval, open, flush } = setup();
    open({ maxConcurrency: 2 });
    for (const a of ['orion', 'iris', 'atlas'] as const) {
      const t = makeTask(a, { tools: ['Read'] });
      nexus.requestExecutionApproval(t.id, 'ceo');
      nexus.decideApproval(pendingApproval(t.id).id, 'approve');
    }
    await flush();
    expect(runtime.started).toHaveLength(2);
    runtime.finish(0);
    await flush();
    expect(runtime.started).toHaveLength(3);
  });

  it('refuses a shift longer than the daily balance and persists usage', async () => {
    const { nexus, open, clock } = setup();
    open({ durationMinutes: 180 });
    clock.advance(180 * 60_000);
    await nexus.tick();
    expect(nexus.company().status).toBe('closed');
    expect(() => open({ durationMinutes: 61 })).toThrow(/saldo diário/);
    open({ durationMinutes: 60 });
    clock.advance(60 * 60_000);
    await nexus.tick();
    expect(() => open({ durationMinutes: 5 })).toThrow(/limite diário/);
  });

  it('paused time does not count toward the shift', async () => {
    const { nexus, open, clock } = setup();
    open({ durationMinutes: 30 });
    clock.advance(10 * 60_000);
    nexus.pauseCompany();
    clock.advance(120 * 60_000);
    nexus.resumeCompany();
    expect(Math.round(nexus.state().shift!.remainingMs / 60_000)).toBe(20);
  });

  it('closing the company cancels controlled runs and blocks new ones', async () => {
    const { nexus, runtime, makeTask, pendingApproval, open, flush } = setup();
    open();
    const t = makeTask();
    nexus.requestExecutionApproval(t.id, 'ceo');
    nexus.decideApproval(pendingApproval(t.id).id, 'approve');
    await flush();
    expect(runtime.started).toHaveLength(1);
    await nexus.emergencyStop();
    expect(runtime.started[0]!.cancelled).toBe(true);
    expect(nexus.company().status).toBe('closed');
    expect(nexus.task(t.id).status).toBe('blocked');
    expect(() => nexus.enqueue(t.id)).toThrow();
  });

  it('usage limit detection blocks further executions', async () => {
    const { nexus, runtime, makeTask, pendingApproval, open, flush } = setup();
    open({ maxConcurrency: 1 });
    const t1 = makeTask('orion');
    const t2 = makeTask('iris', { tools: ['Read'] });
    for (const t of [t1, t2]) { nexus.requestExecutionApproval(t.id, 'ceo'); nexus.decideApproval(pendingApproval(t.id).id, 'approve'); }
    await flush();
    runtime.finish(0, false, true);
    await flush();
    expect(nexus.state().usageLimited).toBe(true);
    expect(runtime.started).toHaveLength(1);
  });

  it('server restart pauses an open company instead of continuing', () => {
    const { nexus, open } = setup();
    open();
    nexus.recoverOnBoot();
    expect(nexus.company().status).toBe('paused');
  });

  it('completed work waits for CEO final approval', async () => {
    const { nexus, runtime, makeTask, pendingApproval, open, flush } = setup();
    open();
    const t = makeTask();
    nexus.requestExecutionApproval(t.id, 'ceo');
    nexus.decideApproval(pendingApproval(t.id).id, 'approve');
    await flush();
    runtime.finish(0);
    await flush();
    expect(nexus.task(t.id).status).toBe('awaiting_final_approval');
    nexus.decideApproval(pendingApproval(t.id).id, 'approve');
    expect(nexus.task(t.id).status).toBe('done');
  });
});

describe('Phase 5 — cancellation, concurrency, recovery', () => {
  const approve = (ctx: ReturnType<typeof setup>, t: { id: string }) => { ctx.nexus.requestExecutionApproval(t.id, 'ceo'); ctx.nexus.decideApproval(ctx.pendingApproval(t.id).id, 'approve'); };

  it('cancelling a running task frees its slot for the next queued one', async () => {
    const ctx = setup();
    ctx.open({ maxConcurrency: 1 });
    const t1 = ctx.makeTask('orion'), t2 = ctx.makeTask('iris', { tools: ['Read'] });
    approve(ctx, t1); approve(ctx, t2);
    await ctx.flush();
    expect(ctx.runtime.started).toHaveLength(1);
    await ctx.nexus.cancelTask(t1.id);
    await ctx.flush();
    expect(ctx.runtime.started[0]!.cancelled).toBe(true);
    expect(ctx.nexus.task(t1.id).status).toBe('cancelled');
    expect(ctx.runtime.started).toHaveLength(2);
    expect(ctx.runtime.started[1]!.spec.taskId).toBe(t2.id);
  });

  it('never runs two tasks of the same employee at once', async () => {
    const ctx = setup();
    ctx.open({ maxConcurrency: 2 });
    const a = ctx.makeTask('orion'), b = ctx.makeTask('orion');
    approve(ctx, a); approve(ctx, b);
    await ctx.flush();
    expect(ctx.runtime.started).toHaveLength(1);
    ctx.runtime.finish(0);
    await ctx.flush();
    expect(ctx.runtime.started).toHaveLength(2);
  });

  it('pausing the company lets the run finish but starts nothing new', async () => {
    const ctx = setup();
    ctx.open({ maxConcurrency: 1 });
    const a = ctx.makeTask('orion'), b = ctx.makeTask('iris', { tools: ['Read'] });
    approve(ctx, a); approve(ctx, b);
    await ctx.flush();
    ctx.nexus.pauseCompany();
    ctx.runtime.finish(0);
    await ctx.flush();
    expect(ctx.runtime.started).toHaveLength(1);
    ctx.nexus.resumeCompany();
    await ctx.flush();
    expect(ctx.runtime.started).toHaveLength(2);
  });

  it('pausing an employee stops only that employee', async () => {
    const ctx = setup();
    ctx.open({ maxConcurrency: 2 });
    const a = ctx.makeTask('orion'), b = ctx.makeTask('iris', { tools: ['Read'] });
    approve(ctx, a); approve(ctx, b);
    await ctx.flush();
    await ctx.nexus.pauseAgent('orion');
    expect(ctx.runtime.started.find((r) => r.spec.agentId === 'orion')!.cancelled).toBe(true);
    expect(ctx.runtime.started.find((r) => r.spec.agentId === 'iris')!.cancelled).toBe(false);
    expect(ctx.nexus.task(a.id).status).toBe('blocked');
  });

  it('restart reaps orphaned processes, blocks their tasks and never resumes the queue', async () => {
    const ctx = setup();
    ctx.open({ maxConcurrency: 1 });
    const a = ctx.makeTask('orion'), b = ctx.makeTask('iris', { tools: ['Read'] });
    approve(ctx, a); approve(ctx, b);
    await ctx.flush();
    ctx.runtime.alive.add(1234);
    ctx.nexus.recoverOnBoot(); // simulates a new server process on the same database
    expect(ctx.runtime.reaped).toEqual([1234]);
    expect(ctx.nexus.task(a.id).status).toBe('blocked');
    expect(ctx.nexus.task(b.id).status).toBe('approved');
    expect(ctx.nexus.company().status).toBe('paused');
    const exec = ctx.db.$client.prepare('select status, error from executions where task_id = ?').get(a.id) as { status: string; error: string };
    expect(exec).toMatchObject({ status: 'failed', error: 'Servidor reiniciado durante a execução' });
    await ctx.flush();
    expect(ctx.runtime.started).toHaveLength(1);
  });

  it('an official "rejected" plan signal blocks new executions', async () => {
    const ctx = setup();
    ctx.open({ maxConcurrency: 1 });
    const a = ctx.makeTask('orion'), b = ctx.makeTask('iris', { tools: ['Read'] });
    approve(ctx, a); approve(ctx, b);
    await ctx.flush();
    ctx.runtime.started[0]!.h.onEvent('usage.reported', 'x', { status: 'allowed_warning', utilization: 0.9 });
    expect(ctx.nexus.state().planUsage).toMatchObject({ status: 'allowed_warning', utilization: 0.9 });
    expect(ctx.nexus.state().usageLimited).toBe(false);
    ctx.runtime.started[0]!.h.onEvent('usage.reported', 'x', { status: 'rejected' });
    ctx.runtime.finish(0);
    await ctx.flush();
    expect(ctx.nexus.state().usageLimited).toBe(true);
    expect(ctx.runtime.started).toHaveLength(1);
  });
});
