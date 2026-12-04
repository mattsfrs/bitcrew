import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import type { AgentId } from '@nexus/shared';
import { openDb } from '../src/db/client.ts';
import { seed } from '../src/db/seed.ts';
import { EventBus } from '../src/services/events.ts';
import { Nexus } from '../src/services/nexus.ts';
import type { AgentRuntime, RunHandlers, RunSpec } from '../src/runtime/types.ts';

/** Controllable fake runtime: records starts, lets tests finish or fail runs. Never calls AI. */
export class FakeRuntime implements AgentRuntime {
  readonly kind = 'claude-cli' as const;
  enabled = true;
  started: Array<{ spec: RunSpec; h: RunHandlers; cancelled: boolean }> = [];
  reaped: number[] = [];
  alive = new Set<number>();
  reap(pid: number) { this.reaped.push(pid); return this.alive.has(pid) ? 'killed' as const : 'not_running' as const; }
  status() { return { kind: 'claude-cli' as const, detected: true, enabled: this.enabled, version: 'fake', detail: '' }; }
  start(spec: RunSpec, h: RunHandlers) {
    const run = { spec, h, cancelled: false };
    this.started.push(run);
    return { pid: 1234, cancel: async () => { run.cancelled = true; h.onExit({ status: 'cancelled', summary: '' }); } };
  }
  finish(i: number, ok = true, usageLimited = false) {
    const r = this.started[i]!;
    r.h.onExit(ok ? { status: 'completed', summary: 'ok', exitCode: 0 } : { status: 'failed', summary: '', error: 'boom', usageLimited });
  }
}

export function setup() {
  let now = new Date(2026, 11, 3, 9, 0, 0).getTime();
  const clock = { get: () => now, advance: (ms: number) => { now += ms; } };
  const db = openDb(':memory:');
  seed(db, now);
  const bus = new EventBus(db, false, clock.get);
  const runtime = new FakeRuntime();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-test-'));
  const nexus = new Nexus({ db, bus, runtime, rootDir: dir, reportsDir: path.join(dir, 'reports'), now: clock.get });
  nexus.recoverOnBoot();
  const project = nexus.createProject({ name: 'Demo', description: '', objective: '', type: 'web', stack: '', localPath: '', repository: '', priority: 'medium', restrictions: '', memberIds: ['orion'], createDir: false });
  const makeTask = (assigneeId: AgentId = 'orion', extra: Partial<{ tools: string[]; sensitiveActions: any[] }> = {}) =>
    nexus.createTask({
      projectId: project.id, title: 'Implementar login', description: 'd', objective: 'o', assigneeId, priority: 'medium', complexity: 'M',
      expectedResult: '', acceptanceCriteria: ['funciona'], risks: [], dependsOn: [],
      scope: { summary: 'Tela de login', files: ['src/login.tsx'], tools: extra.tools ?? ['Read', 'Edit'], sensitiveActions: extra.sensitiveActions ?? [], model: 'sonnet', maxTurns: 10 },
    });
  const open = (over: Partial<Parameters<Nexus['openCompany']>[0]> = {}) =>
    nexus.openCompany({ objective: 'Trabalhar', projectIds: [project.id], agentIds: ['atlas', 'iris', 'orion', 'sentinel'], durationMinutes: 60, maxConcurrency: 2, allowedSensitiveActions: [], restrictions: '', ...over });
  const pendingApproval = (taskId: string) => db.$client.prepare("select id from approvals where task_id = ? and status = 'pending' order by created_at desc").get(taskId) as { id: string };
  const flush = () => new Promise((r) => setTimeout(r, 0));
  return { db, bus, nexus, runtime, clock, project, makeTask, open, pendingApproval, flush };
}
