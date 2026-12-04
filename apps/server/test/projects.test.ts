import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.ts';

const count = (db: ReturnType<typeof setup>['db'], table: string, where = '1=1', ...args: unknown[]) =>
  (db.$client.prepare(`select count(*) as n from ${table} where ${where}`).get(...args) as { n: number }).n;

describe('archive project (reversible)', () => {
  it('revokes pending approvals, cancels pending meeting/planning, leaves the shift and blocks new work', async () => {
    const { nexus, project, makeTask, open, db } = setup();
    const t = makeTask();
    nexus.requestExecutionApproval(t.id, 'ceo');
    const m = nexus.createMeeting({ title: 'Kickoff', agenda: 'Pauta', projectId: project.id, participantIds: ['atlas'], rounds: 1, model: 'haiku' });
    const plan = nexus.createPlanRequest({ projectId: project.id, title: 'Plano', prompt: 'Planejar algo útil aqui.', model: 'haiku' });
    open();
    expect(nexus.currentShift()!.projectIds).toContain(project.id);

    const p = await nexus.archiveProject(project.id, true);
    expect(p.archived).toBe(true);
    expect(nexus.task(t.id).status).toBe('draft');
    expect(count(db, 'approvals', "task_id = ? and status = 'pending'", t.id)).toBe(0);
    expect(nexus.meeting(m.id).status).toBe('cancelled');
    expect(nexus.plans().find((x) => x.id === plan.id)!.payload.planState).toBe('cancelled');
    expect(nexus.currentShift()!.projectIds).not.toContain(project.id);
    expect(() => makeTask()).toThrow(/arquivado/);

    await nexus.archiveProject(project.id, false);
    expect(makeTask().status).toBe('draft');
  });

  it('refuses while work is running or queued', async () => {
    const { nexus, project, makeTask, open, pendingApproval } = setup();
    open();
    const t = makeTask();
    nexus.requestExecutionApproval(t.id, 'ceo');
    nexus.decideApproval(pendingApproval(t.id).id, 'approve');
    await expect(nexus.archiveProject(project.id, true)).rejects.toThrow(/andamento ou na fila/);
  });
});

describe('delete project (records only, never the folder)', () => {
  it('requires the exact name, removes its records, keeps the folder and the audit trail', () => {
    const { nexus, db } = setup();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-del-'));
    const p = nexus.createProject({ name: 'Descartável', description: '', objective: '', type: 'web', stack: '', localPath: dir, repository: '', priority: 'medium', restrictions: '', memberIds: ['orion'], createDir: false });
    const t = nexus.createTask({
      projectId: p.id, title: 'Tarefa A', description: '', objective: '', assigneeId: 'orion', priority: 'medium', complexity: 'M', expectedResult: '',
      acceptanceCriteria: [], risks: [], dependsOn: [], scope: { summary: 's', files: [], tools: ['Read'], sensitiveActions: [], model: 'sonnet', maxTurns: 5 },
    });
    nexus.requestExecutionApproval(t.id, 'ceo');
    nexus.comment(t.id, 'ceo', 'nota');
    nexus.createMeeting({ title: 'Kickoff', agenda: 'Pauta', projectId: p.id, participantIds: ['atlas'], rounds: 1, model: 'haiku' });

    expect(() => nexus.deleteProject(p.id, 'descartavel')).toThrow(/nome exato/);
    expect(nexus.deleteProject(p.id, ' Descartável ')).toMatchObject({ ok: true, deleted: { tasks: 1, meetings: 1 } });
    expect(count(db, 'projects', 'id = ?', p.id)).toBe(0);
    expect(count(db, 'tasks', 'project_id = ?', p.id)).toBe(0);
    expect(count(db, 'approvals', 'project_id = ?', p.id)).toBe(0);
    expect(count(db, 'meetings', 'project_id = ?', p.id)).toBe(0);
    expect(count(db, 'task_comments', 'task_id = ?', t.id)).toBe(0);
    expect(fs.existsSync(dir)).toBe(true);
    expect(count(db, 'audit_logs', "action = 'project.deleted'")).toBe(1);
  });

  it('refuses projects with AI history (archive instead)', () => {
    const { nexus, project, makeTask, open, pendingApproval, runtime } = setup();
    open();
    const t = makeTask();
    nexus.requestExecutionApproval(t.id, 'ceo');
    nexus.decideApproval(pendingApproval(t.id).id, 'approve');
    expect(runtime.started).toHaveLength(1);
    runtime.finish(0);
    expect(nexus.projectDeleteBlocker(project.id)).toMatch(/execuções de IA/);
    expect(() => nexus.deleteProject(project.id, project.name)).toThrow(/arquive/);
  });
});
