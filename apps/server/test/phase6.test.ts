import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.ts';
import { dashboard, listReports, readKnowledge, readReport, writeStatusReport } from '../src/services/insights.ts';
import { Nexus } from '../src/services/nexus.ts';

const meetingInput = (over: Record<string, unknown> = {}) => ({
  title: 'Kickoff', agenda: 'Definir escopo do MVP', projectId: null, participantIds: ['atlas', 'orion'] as Array<'atlas' | 'orion' | 'iris' | 'sentinel'>,
  rounds: 1, model: 'haiku' as const, ...over,
});

function approveMeeting(ctx: ReturnType<typeof setup>, over: Record<string, unknown> = {}) {
  const m = ctx.nexus.createMeeting(meetingInput(over));
  ctx.nexus.decideApproval(m.approvalId!, 'approve');
  return m;
}

describe('meetings never consume AI without the CEO', () => {
  it('creating a meeting only creates a pending approval with the AI execution count', () => {
    const ctx = setup();
    const m = ctx.nexus.createMeeting(meetingInput({ rounds: 2 }));
    expect(m.status).toBe('awaiting_approval');
    const a = ctx.db.$client.prepare('select kind, status, payload from approvals where id = ?').get(m.approvalId) as any;
    expect(a.kind).toBe('meeting');
    expect(a.status).toBe('pending');
    expect(JSON.parse(a.payload).aiExecutions).toBe(4);
    expect(ctx.runtime.started).toHaveLength(0);
  });

  it('approval alone does not start it; start without approval is refused', async () => {
    const ctx = setup();
    ctx.open();
    const pending = ctx.nexus.createMeeting(meetingInput());
    expect(() => ctx.nexus.startMeeting(pending.id)).toThrow(/aprovada/);
    ctx.nexus.decideApproval(pending.approvalId!, 'approve');
    await ctx.flush();
    expect(ctx.nexus.meeting(pending.id).status).toBe('approved');
    expect(ctx.runtime.started).toHaveLength(0);
  });

  it('rejected meetings cannot start', () => {
    const ctx = setup();
    ctx.open();
    const m = ctx.nexus.createMeeting(meetingInput());
    ctx.nexus.decideApproval(m.approvalId!, 'reject');
    expect(ctx.nexus.meeting(m.id).status).toBe('rejected');
    expect(() => ctx.nexus.startMeeting(m.id)).toThrow();
  });

  it('start is blocked while the company is closed or a participant is outside the shift', () => {
    const ctx = setup();
    const m = approveMeeting(ctx);
    expect(() => ctx.nexus.startMeeting(m.id)).toThrow(/empresa não está aberta/);
    ctx.open({ agentIds: ['atlas'] });
    expect(() => ctx.nexus.startMeeting(m.id)).toThrow(/não está autorizado/);
    expect(ctx.runtime.started).toHaveLength(0);
  });
});

describe('meeting run', () => {
  it('runs turns sequentially without tools, then writes deterministic minutes', async () => {
    const ctx = setup();
    ctx.open();
    const m = approveMeeting(ctx, { rounds: 2 });
    ctx.nexus.startMeeting(m.id);
    expect(ctx.nexus.state().running).toHaveLength(1); // one slot for the whole meeting
    for (let i = 0; i < 4; i++) {
      await ctx.flush();
      expect(ctx.runtime.started).toHaveLength(i + 1); // never two turns at once
      const spec = ctx.runtime.started[i]!.spec;
      expect(spec.kind).toBe('meeting');
      expect(spec.scope.tools).toEqual([]);
      expect(spec.scope.maxTurns).toBe(1);
      expect(spec.agentId).toBe(['atlas', 'orion'][i % 2]);
      if (i > 0) expect(spec.prompt).toContain('Contribuições anteriores');
      ctx.runtime.finish(i);
    }
    await ctx.nexus.meetingSettled(m.id);
    const done = ctx.nexus.meeting(m.id);
    expect(done.status).toBe('completed');
    expect(ctx.nexus.state().running).toHaveLength(0);
    const minutes = fs.readFileSync(done.minutesPath!, 'utf8');
    expect(minutes).toContain('# Ata de reunião — Kickoff');
    expect(minutes).toContain('execuções de IA: 4 de 4');
    expect(minutes).toContain('## Rodada 2');
    expect(listReports(ctx.nexus.reportsDir).some((r) => r.kind === 'meeting')).toBe(true);
  });

  it('participants are busy: their tasks wait until the meeting ends', async () => {
    const ctx = setup();
    ctx.open();
    const m = approveMeeting(ctx);
    ctx.nexus.startMeeting(m.id);
    await ctx.flush();
    const t = ctx.makeTask('orion');
    ctx.nexus.requestExecutionApproval(t.id, 'ceo');
    ctx.nexus.decideApproval(ctx.pendingApproval(t.id).id, 'approve');
    await ctx.flush();
    expect(ctx.runtime.started.filter((r) => r.spec.kind !== 'meeting')).toHaveLength(0);
    ctx.runtime.finish(0);
    await ctx.flush();
    ctx.runtime.finish(1);
    await ctx.nexus.meetingSettled(m.id);
    await ctx.flush();
    expect(ctx.runtime.started.filter((r) => r.spec.kind !== 'meeting')).toHaveLength(1);
  });

  it('cancel stops the current turn and keeps a partial record', async () => {
    const ctx = setup();
    ctx.open();
    const m = approveMeeting(ctx);
    ctx.nexus.startMeeting(m.id);
    await ctx.flush();
    await ctx.nexus.cancelMeeting(m.id);
    const done = ctx.nexus.meeting(m.id);
    expect(done.status).toBe('cancelled');
    expect(ctx.runtime.started).toHaveLength(1);
    expect(ctx.runtime.started[0]!.cancelled).toBe(true);
    expect(fs.readFileSync(done.minutesPath!, 'utf8')).toContain('turno interrompido');
  });

  it('pausing the company stops the meeting before the next turn', async () => {
    const ctx = setup();
    ctx.open();
    const m = approveMeeting(ctx);
    ctx.nexus.startMeeting(m.id);
    await ctx.flush();
    ctx.nexus.pauseCompany();
    ctx.runtime.finish(0);
    await ctx.nexus.meetingSettled(m.id);
    expect(ctx.nexus.meeting(m.id).status).toBe('interrupted');
    expect(ctx.runtime.started).toHaveLength(1);
  });

  it('closing the company interrupts the meeting and lists it in the shift report', async () => {
    const ctx = setup();
    ctx.open();
    const m = approveMeeting(ctx);
    ctx.nexus.startMeeting(m.id);
    await ctx.flush();
    await ctx.nexus.closeCompany('manual');
    expect(ctx.nexus.meeting(m.id).status).toBe('interrupted');
    const shiftReport = listReports(ctx.nexus.reportsDir).find((r) => r.kind === 'shift')!;
    expect(readReport(ctx.nexus.reportsDir, shiftReport.path).content).toContain('Kickoff — interrupted');
  });

  it('a failed turn with usage limit blocks further turns', async () => {
    const ctx = setup();
    ctx.open();
    const m = approveMeeting(ctx);
    ctx.nexus.startMeeting(m.id);
    await ctx.flush();
    ctx.runtime.finish(0, false, true);
    await ctx.nexus.meetingSettled(m.id);
    expect(ctx.nexus.meeting(m.id).status).toBe('interrupted');
    expect(ctx.nexus.state().usageLimited).toBe(true);
    expect(ctx.runtime.started).toHaveLength(1);
  });

  it('server restart marks a running meeting interrupted and reaps the turn process', async () => {
    const ctx = setup();
    ctx.open();
    const m = approveMeeting(ctx);
    ctx.nexus.startMeeting(m.id);
    await ctx.flush();
    ctx.runtime.alive.add(1234);
    const reborn = new Nexus({ db: ctx.db, bus: ctx.bus, runtime: ctx.runtime, rootDir: ctx.nexus.rootDir, reportsDir: ctx.nexus.reportsDir, now: ctx.clock.get });
    reborn.recoverOnBoot();
    expect(ctx.runtime.reaped).toContain(1234);
    expect(reborn.meeting(m.id).status).toBe('interrupted');
  });
});

describe('dashboard and reports use real data only', () => {
  it('empty database shows zeros and null (unavailable) usage, never invented values', () => {
    const ctx = setup();
    const d = dashboard(ctx.nexus);
    expect(d.tasks.total).toBe(0);
    expect(d.executions.avgDurationMs).toBeNull();
    expect(d.usage.inputTokens).toBeNull();
    expect(d.usage.listPriceEstimateUsd).toBeNull();
    expect(d.usage.plan).toBeNull();
  });

  it('counts tasks, executions and pending approvals from the database', async () => {
    const ctx = setup();
    ctx.open();
    const t = ctx.makeTask();
    ctx.nexus.requestExecutionApproval(t.id, 'ceo');
    ctx.nexus.decideApproval(ctx.pendingApproval(t.id).id, 'approve');
    await ctx.flush();
    ctx.clock.advance(60_000);
    ctx.runtime.finish(0);
    const d = dashboard(ctx.nexus);
    expect(d.tasks.byStatus.awaiting_final_approval).toBe(1);
    expect(d.executions.total).toBe(1);
    expect(d.executions.avgDurationMs).toBe(60_000);
    expect(d.approvals.pendingByKind.delivery).toBe(1);
    expect(d.agents.orion!.completed).toBe(1);
  });

  it('status report is deterministic markdown written to the reports folder', () => {
    const ctx = setup();
    ctx.makeTask();
    const r = writeStatusReport(ctx.nexus, ctx.nexus.reportsDir);
    const file = readReport(ctx.nexus.reportsDir, r.path);
    expect(file.content).toContain('sem IA');
    expect(file.content).toContain('## Demo');
    expect(listReports(ctx.nexus.reportsDir)[0]!.kind).toBe('status');
  });
});

describe('knowledge base file access is confined', () => {
  it('reads markdown under company/ and docs/ only', () => {
    const ctx = setup();
    const root = ctx.nexus.rootDir;
    fs.mkdirSync(path.join(root, 'company'), { recursive: true });
    fs.writeFileSync(path.join(root, 'company', 'VALUES.md'), '# Valores\n\nTexto');
    fs.writeFileSync(path.join(root, 'secret.md'), '# fora');
    expect(readKnowledge(root, 'company/VALUES.md').title).toBe('Valores');
    expect(() => readKnowledge(root, 'secret.md')).toThrow();
    expect(() => readKnowledge(root, 'company/../secret.md')).toThrow();
    expect(() => readKnowledge(root, 'company/VALUES.txt')).toThrow();
    expect(() => readKnowledge(root, 'C:/Windows/win.ini.md')).toThrow();
    expect(() => readReport(ctx.nexus.reportsDir, '../secret.md')).toThrow();
  });
});
