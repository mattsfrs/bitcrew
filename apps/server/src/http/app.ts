import { timingSafeEqual } from 'node:crypto';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import {
  AGENT_IDS, CreateMeetingSchema, CreateProjectSchema, CreateTaskSchema, DecideApprovalSchema, OpenCompanySchema, TaskScopeSchema,
  type AgentId,
} from '@nexus/shared';
import { BulkCreateTasksSchema, CreatePlanRequestSchema } from '@nexus/shared/plan';
import { JiraConfigInputSchema } from '@nexus/shared/jira';
import type { JiraService } from '../services/jira.ts';
import * as s from '../db/schema.ts';
import { Nexus, NexusError } from '../services/nexus.ts';
import { backupDb } from '../db/client.ts';
import { dashboard, listKnowledge, listReports, readKnowledge, readReport, writeStatusReport } from '../services/insights.ts';

export interface AppOptions {
  nexus: Nexus;
  ceoToken: string;
  allowedOrigins: Set<string>;
  allowedHosts: Set<string>;
  mode: 'real' | 'demo';
  backupDir: string;
  jira: JiraService;
}

/** Settings the CEO may change from the UI. Anything else is rejected. */
const EDITABLE_SETTINGS: Record<string, z.ZodType> = {
  'runtime.enabled': z.boolean(),
  'graphics.quality': z.enum(['low', 'medium', 'high', 'ultra']),
  'git.commitPolicy': z.enum(['approval_required', 'never']),
};

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function buildApp(o: AppOptions): FastifyInstance {
  const app = Fastify({ logger: false, bodyLimit: 256 * 1024 });
  const { nexus } = o;
  const db = nexus.db;

  // Security: DNS-rebinding (Host), CSRF (Origin + custom header), local CEO token.
  app.addHook('onRequest', async (req, reply) => {
    const host = String(req.headers.host ?? '').toLowerCase();
    if (!o.allowedHosts.has(host)) return reply.code(421).send({ error: 'invalid_host' });
    const origin = req.headers.origin;
    if (origin && !o.allowedOrigins.has(origin)) return reply.code(403).send({ error: 'invalid_origin' });
    if (req.url === '/api/health') return;
    const token = String(req.headers['x-nexus-ceo'] ?? '');
    if (!token || !safeEqual(token, o.ceoToken)) return reply.code(401).send({ error: 'unauthorized' });
  });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof NexusError) return reply.code(err.status).send({ error: err.code, message: err.message });
    if (err instanceof z.ZodError) return reply.code(400).send({ error: 'validation', message: 'Dados inválidos.', issues: err.issues });
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    return reply.code(status).send({ error: 'internal', message: status === 500 ? 'Erro interno.' : (err as Error).message });
  });

  const id = (req: FastifyRequest) => z.object({ id: z.string().min(1).max(64) }).parse(req.params).id;

  app.get('/api/health', async () => ({ ok: true, mode: o.mode }));
  app.get('/api/state', async () => ({ ...nexus.state(), mode: o.mode }));

  /* company */
  app.post('/api/company/open', async (req) => nexus.openCompany(OpenCompanySchema.parse(req.body)));
  app.post('/api/company/pause', async () => nexus.pauseCompany());
  app.post('/api/company/resume', async () => nexus.resumeCompany());
  app.post('/api/company/close', async () => nexus.closeCompany('manual'));
  app.post('/api/company/emergency', async () => nexus.emergencyStop());
  app.get('/api/shifts', async () => db.select().from(s.workShifts).orderBy(desc(s.workShifts.startedAt)).limit(50).all());

  /* org */
  app.get('/api/departments', async () => db.select().from(s.departments).orderBy(s.departments.sortOrder).all());
  app.get('/api/agents', async () => {
    const agents = db.select().from(s.agents).all();
    const chars = db.select().from(s.characterProfiles).all();
    const ws = db.select().from(s.workstations).all();
    return agents.map((a) => ({
      ...a,
      status: nexus.bus.agentStatus.get(a.id) ?? 'offline',
      character: chars.find((c) => c.agentId === a.id) ?? null,
      workstation: ws.find((w) => w.agentId === a.id) ?? null,
    }));
  });
  app.post('/api/agents/:id/pause', async (req) => {
    const agentId = z.enum(AGENT_IDS).parse(id(req)) as AgentId;
    await nexus.pauseAgent(agentId);
    return nexus.state();
  });

  /* projects */
  app.get('/api/projects', async (req) => {
    const q = z.object({ include: z.enum(['active', 'all']).default('active') }).parse(req.query);
    const projects = q.include === 'all' ? db.select().from(s.projects).all() : db.select().from(s.projects).where(eq(s.projects.archived, false)).all();
    const members = db.select().from(s.projectMembers).all();
    return projects.map((p) => ({
      ...p, memberIds: members.filter((m) => m.projectId === p.id).map((m) => m.agentId),
      ...(q.include === 'all' ? { deleteBlocker: nexus.projectDeleteBlocker(p.id) } : {}),
    }));
  });
  app.post('/api/projects/:id/archive', async (req) => nexus.archiveProject(id(req), z.object({ archived: z.boolean() }).parse(req.body).archived));
  app.post('/api/projects/:id/delete', async (req) => nexus.deleteProject(id(req), z.object({ confirmName: z.string().max(200) }).parse(req.body).confirmName));
  app.post('/api/projects', async (req, reply) => reply.code(201).send(nexus.createProject(CreateProjectSchema.parse(req.body))));

  /* tasks */
  app.get('/api/tasks', async (req) => {
    const q = z.object({ projectId: z.string().optional(), include: z.enum(['active', 'all']).default('active') }).parse(req.query);
    const archived = new Set(db.select({ id: s.projects.id }).from(s.projects).where(eq(s.projects.archived, true)).all().map((p) => p.id));
    const all = q.projectId ? db.select().from(s.tasks).where(eq(s.tasks.projectId, q.projectId)).all() : db.select().from(s.tasks).all();
    // Tasks of archived projects are hidden from the board (still kept in the database).
    const rows = q.include === 'all' || q.projectId ? all : all.filter((t) => !archived.has(t.projectId));
    const links = o.jira.links();
    return rows.sort((a, b) => b.updatedAt - a.updatedAt).map((t) => ({ ...t, jira: links.get(t.id) ?? null }));
  });
  app.post('/api/tasks', async (req, reply) => reply.code(201).send(nexus.createTask(CreateTaskSchema.parse(req.body), 'ceo')));
  app.post('/api/tasks/bulk', async (req, reply) => reply.code(201).send(nexus.createTasksBulk(BulkCreateTasksSchema.parse(req.body), 'ceo')));
  app.get('/api/plans', async () => nexus.plans());
  app.post('/api/plans', async (req, reply) => reply.code(201).send(nexus.createPlanRequest(CreatePlanRequestSchema.parse(req.body))));
  app.post('/api/plans/:id/start', async (req) => nexus.startPlan(id(req)));
  app.post('/api/plans/:id/cancel', async (req) => nexus.cancelPlan(id(req)));
  app.get('/api/tasks/:id', async (req) => {
    const taskId = id(req);
    return {
      task: { ...nexus.task(taskId), jira: o.jira.links().get(taskId) ?? null },
      comments: db.select().from(s.taskComments).where(eq(s.taskComments.taskId, taskId)).all(),
      approvals: db.select().from(s.approvals).where(eq(s.approvals.taskId, taskId)).orderBy(desc(s.approvals.createdAt)).all(),
      executions: db.select().from(s.executions).where(eq(s.executions.taskId, taskId)).orderBy(desc(s.executions.startedAt)).all(),
      dependencies: db.select().from(s.taskDependencies).where(eq(s.taskDependencies.taskId, taskId)).all(),
    };
  });
  app.patch('/api/tasks/:id/scope', async (req) => {
    const body = z.object({ scope: TaskScopeSchema, title: z.string().min(3).max(200).optional(), acceptanceCriteria: z.array(z.string().min(1).max(500)).max(30).optional() }).parse(req.body);
    return nexus.updateTaskScope(id(req), body);
  });
  app.post('/api/tasks/:id/assign', async (req) => nexus.assignTask(id(req), z.object({ assigneeId: z.enum(AGENT_IDS) }).parse(req.body).assigneeId as AgentId));
  app.post('/api/tasks/:id/submit', async (req) => nexus.requestExecutionApproval(id(req), 'ceo'));
  app.post('/api/tasks/:id/enqueue', async (req) => nexus.enqueue(id(req)));
  app.post('/api/tasks/:id/cancel', async (req) => nexus.cancelTask(id(req)));
  app.post('/api/tasks/:id/comments', async (req) => {
    const { body } = z.object({ body: z.string().min(1).max(8000) }).parse(req.body);
    nexus.comment(id(req), 'ceo', body);
    return { ok: true };
  });

  /* approvals */
  app.get('/api/approvals', async (req) => {
    const q = z.object({ status: z.string().optional() }).parse(req.query);
    const base = db.select().from(s.approvals);
    return (q.status ? base.where(eq(s.approvals.status, q.status)) : base).orderBy(desc(s.approvals.createdAt)).limit(300).all();
  });
  app.get('/api/approvals/:id/history', async (req) => db.select().from(s.approvalHistory).where(eq(s.approvalHistory.approvalId, id(req))).all());
  app.post('/api/approvals/:id/decide', async (req) => {
    const d = DecideApprovalSchema.parse(req.body);
    return nexus.decideApproval(id(req), d.decision, d.note ?? '', d.restrictions ?? '');
  });

  /* events */
  app.get('/api/events', async (req) => {
    const q = z.object({ after: z.coerce.number().int().min(0).optional() }).parse(req.query);
    return q.after != null ? nexus.bus.since(q.after) : nexus.bus.recent(200);
  });
  app.get('/api/events/stream', (req: FastifyRequest, reply: FastifyReply) => {
    const lastId = Number(req.headers['last-event-id'] ?? 0) || 0;
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    // Flush headers now: with an empty event log nothing else would be written and the UI would show "Sem conexão".
    res.write(': connected\n\n');
    const send = (e: { id: number }) => res.write(`id: ${e.id}\ndata: ${JSON.stringify(e)}\n\n`);
    for (const e of nexus.bus.since(lastId)) send(e); // recovery after reconnect
    const unsub = nexus.bus.subscribe(send);
    const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
    req.raw.on('close', () => { clearInterval(ping); unsub(); });
  });

  /* phase 6: dashboard, meetings, knowledge, reports (read-only, except explicit CEO actions) */
  app.get('/api/dashboard', async () => dashboard(nexus));
  app.get('/api/meetings', async () => db.select().from(s.meetings).orderBy(desc(s.meetings.createdAt)).limit(100).all());
  app.get('/api/meetings/:id', async (req) => {
    const meetingId = id(req);
    return { meeting: nexus.meeting(meetingId), messages: db.select().from(s.meetingMessages).where(eq(s.meetingMessages.meetingId, meetingId)).orderBy(s.meetingMessages.seq).all() };
  });
  app.post('/api/meetings', async (req, reply) => reply.code(201).send(nexus.createMeeting(CreateMeetingSchema.parse(req.body))));
  app.post('/api/meetings/:id/start', async (req) => nexus.startMeeting(id(req)));
  app.post('/api/meetings/:id/cancel', async (req) => nexus.cancelMeeting(id(req)));
  const fileQuery = z.object({ path: z.string().min(1).max(400) });
  app.get('/api/knowledge', async () => listKnowledge(nexus.rootDir));
  app.get('/api/knowledge/file', async (req) => readKnowledge(nexus.rootDir, fileQuery.parse(req.query).path));
  app.get('/api/reports', async () => listReports(nexus.reportsDir));
  app.get('/api/reports/file', async (req) => readReport(nexus.reportsDir, fileQuery.parse(req.query).path));
  app.post('/api/reports/status', async (_req, reply) => reply.code(201).send(writeStatusReport(nexus, nexus.reportsDir)));

  /* notifications, usage, audit */
  app.get('/api/notifications', async () => db.select().from(s.notifications).orderBy(desc(s.notifications.createdAt)).limit(100).all());
  app.post('/api/notifications/:id/read', async (req) => {
    db.update(s.notifications).set({ read: true }).where(eq(s.notifications.id, id(req))).run();
    return { ok: true };
  });
  app.get('/api/usage', async () => ({
    planUsage: nexus.state().planUsage ?? { available: false, reason: 'Nenhum sinal oficial de uso recebido do Claude Code nesta sessão do servidor. Informação indisponível.' },
    records: db.select().from(s.usageRecords).orderBy(desc(s.usageRecords.recordedAt)).limit(200).all(),
  }));
  app.post('/api/usage/manual', async (req) => {
    const b = z.object({ metric: z.enum(['five_hour_used_pct', 'seven_day_used_pct']), value: z.number().min(0).max(100), note: z.string().max(500).default('') }).parse(req.body);
    const { nanoid } = await import('nanoid');
    db.insert(s.usageRecords).values({ id: nanoid(12), origin: 'manual', metric: b.metric, value: Math.round(b.value * 100), recordedAt: Date.now(), note: b.note }).run();
    nexus.audit('ceo', 'usage.manual_record', b.metric, b);
    return { ok: true };
  });
  app.get('/api/audit', async () => db.select().from(s.auditLogs).orderBy(desc(s.auditLogs.id)).limit(300).all());

  /* settings & runtime */
  app.get('/api/settings', async () => db.select().from(s.companySettings).all());
  app.put('/api/settings/:key', async (req) => {
    const key = z.string().parse((req.params as { key: string }).key);
    const schema = EDITABLE_SETTINGS[key];
    if (!schema) throw new NexusError('forbidden_setting', 'Esta configuração não pode ser alterada pela interface.', 403);
    const { value } = z.object({ value: schema }).parse(req.body);
    nexus.setSetting(key, value);
    return { key, value };
  });
  app.post('/api/runtime/detect', async () => {
    const rt = nexus.runtime as { detect?: () => void };
    rt.detect?.();
    nexus.bus.publish({ type: nexus.runtime.status().detected ? 'runtime.connected' : 'runtime.disconnected', source: 'system', message: nexus.runtime.status().detail });
    return nexus.runtime.status();
  });
  /* integrations: Jira (token is write-only; responses never include it) */
  app.get('/api/integrations/jira', async () => o.jira.publicConfig());
  app.put('/api/integrations/jira', async (req) => o.jira.save(JiraConfigInputSchema.parse(req.body)));
  app.post('/api/integrations/jira/test', async (req) => o.jira.test(z.object({
    baseUrl: z.string().max(200).optional(), email: z.string().max(200).optional(), apiToken: z.string().max(2000).optional(),
  }).parse(req.body ?? {})));
  app.post('/api/integrations/jira/remove-credentials', async () => o.jira.clearCredentials());

  app.post('/api/backup', async () => ({ path: await backupDb(db, o.backupDir) }));

  return app;
}
