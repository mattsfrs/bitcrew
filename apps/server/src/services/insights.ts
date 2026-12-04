import fs from 'node:fs';
import path from 'node:path';
import { desc, eq, inArray, sql } from 'drizzle-orm';
import { AGENT_IDS, TASK_STATUS_LABEL, type TaskStatus } from '@nexus/shared';
import * as s from '../db/schema.ts';
import { isInside } from '../domain/paths.ts';
import { localDay } from '../domain/shift.ts';
import { NexusError, type Nexus } from './nexus.ts';

/**
 * Phase 6 — read models for the CEO (dashboard, knowledge base, reports).
 * Everything here is computed from the local database and files. No AI, no invented numbers:
 * a metric without a source is returned as null and shown as "Informação indisponível".
 */

const countBy = <T>(rows: T[], key: (r: T) => string) =>
  rows.reduce<Record<string, number>>((acc, r) => { const k = key(r); acc[k] = (acc[k] ?? 0) + 1; return acc; }, {});

export function dashboard(nexus: Nexus) {
  const db = nexus.db;
  const state = nexus.state();
  const now = state.now;
  const startOfDay = new Date(now); startOfDay.setHours(0, 0, 0, 0);

  const tasks = db.select({ status: s.tasks.status, assigneeId: s.tasks.assigneeId }).from(s.tasks).all();
  const execs = db.select({ status: s.executions.status, agentId: s.executions.agentId, startedAt: s.executions.startedAt, endedAt: s.executions.endedAt })
    .from(s.executions).all();
  const finished = execs.filter((e) => e.endedAt != null && e.status === 'completed');
  const avgDurationMs = finished.length ? Math.round(finished.reduce((a, e) => a + (e.endedAt! - e.startedAt), 0) / finished.length) : null;
  const byAgent = Object.fromEntries(AGENT_IDS.map((id) => {
    const mine = execs.filter((e) => e.agentId === id);
    return [id, {
      tasksOpen: tasks.filter((t) => t.assigneeId === id && !['done', 'cancelled', 'rejected'].includes(t.status)).length,
      tasksDone: tasks.filter((t) => t.assigneeId === id && t.status === 'done').length,
      executions: mine.length,
      completed: mine.filter((e) => e.status === 'completed').length,
      failed: mine.filter((e) => e.status === 'failed').length,
    }];
  }));

  const pending = db.select({ kind: s.approvals.kind }).from(s.approvals).where(eq(s.approvals.status, 'pending')).all();
  const meetings = db.select({ status: s.meetings.status }).from(s.meetings).all();

  // Official records only (origin = official) — estimates are kept apart and labelled.
  const usage = db.select({ origin: s.usageRecords.origin, metric: s.usageRecords.metric, value: s.usageRecords.value }).from(s.usageRecords).all();
  const sum = (origin: string, metric: string) => {
    const rows = usage.filter((u) => u.origin === origin && u.metric === metric);
    return rows.length ? rows.reduce((a, u) => a + u.value, 0) : null;
  };
  const estimateMicro = sum('estimate', 'list_price_estimate_usd_micro');

  const deniedTotal = db.select({ n: sql<number>`count(*)` }).from(s.activityEvents).where(eq(s.activityEvents.type, 'tool.denied')).get()?.n ?? 0;
  const deliveries = db.select({ id: s.tasks.id, key: s.tasks.key, title: s.tasks.title, assigneeId: s.tasks.assigneeId, updatedAt: s.tasks.updatedAt })
    .from(s.tasks).where(eq(s.tasks.status, 'done')).orderBy(desc(s.tasks.updatedAt)).limit(5).all();
  const shifts = db.select({ n: sql<number>`count(*)` }).from(s.workShifts).get()?.n ?? 0;

  return {
    now,
    simulated: nexus.runtime.kind === 'simulation',
    tasks: { total: tasks.length, byStatus: countBy(tasks, (t) => t.status) },
    executions: {
      total: execs.length,
      today: execs.filter((e) => e.startedAt >= startOfDay.getTime()).length,
      byStatus: countBy(execs, (e) => e.status),
      avgDurationMs,
      running: state.running.length,
    },
    agents: byAgent,
    approvals: { pending: pending.length, pendingByKind: countBy(pending, (a) => a.kind) },
    meetings: { total: meetings.length, byStatus: countBy(meetings, (m) => m.status) },
    time: { usedTodayMs: state.daily.usedMs, limitMs: state.daily.limitMs, shiftsTotal: shifts },
    usage: {
      inputTokens: sum('official', 'input_tokens'),
      outputTokens: sum('official', 'output_tokens'),
      listPriceEstimateUsd: estimateMicro == null ? null : estimateMicro / 1e6,
      plan: state.planUsage,
      limited: state.usageLimited,
    },
    guard: { deniedTotal },
    deliveries,
  };
}

/* ───────────────────────── knowledge base ───────────────────────── */

const KNOWLEDGE_ROOTS = ['company', 'docs'];
const SECRET_NAME = /(^|\/)(\.env|.*\.(pem|key|p12|pfx)|credentials(\.json)?)$/i;

function titleOf(content: string, fallback: string) {
  const h = /^#\s+(.+)$/m.exec(content);
  return (h?.[1] ?? fallback).replace(/\*\*|__|`/g, '').trim().slice(0, 200);
}

function walkMd(dir: string, depth = 0, out: string[] = []): string[] {
  if (depth > 5 || !fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkMd(full, depth + 1, out);
    else if (e.isFile() && e.name.toLowerCase().endsWith('.md')) out.push(full);
  }
  return out;
}

export function listKnowledge(rootDir: string) {
  return KNOWLEDGE_ROOTS.flatMap((r) => walkMd(path.join(rootDir, r))).map((full) => {
    const rel = path.relative(rootDir, full).replace(/\\/g, '/');
    const stat = fs.statSync(full);
    const head = fs.readFileSync(full, 'utf8').slice(0, 2000);
    return { path: rel, group: path.posix.dirname(rel), title: titleOf(head, path.basename(rel, '.md')), size: stat.size, updatedAt: stat.mtimeMs };
  }).sort((a, b) => a.path.localeCompare(b.path));
}

/** Reads one markdown file from an allowed base. Rejects traversal, symlink escapes, non-.md and secret-like names. */
export function readMarkdownFrom(baseDir: string, rel: string, allowedPrefixes: string[] | null) {
  const raw = rel.replace(/\\/g, '/');
  const clean = path.posix.normalize(raw);
  if (raw.split('/').includes('..') || /^[a-zA-Z]:/.test(clean) || !clean.toLowerCase().endsWith('.md') || clean.includes('\0') || path.isAbsolute(clean) || SECRET_NAME.test(clean)) {
    throw new NexusError('invalid_path', 'Arquivo inválido.', 400);
  }
  if (allowedPrefixes && !allowedPrefixes.some((p) => clean.startsWith(`${p}/`))) throw new NexusError('invalid_path', 'Arquivo fora da base permitida.', 400);
  if (!isInside(baseDir, clean)) throw new NexusError('invalid_path', 'Arquivo fora da base permitida.', 400);
  const full = path.resolve(baseDir, clean);
  if (!fs.existsSync(full)) throw new NexusError('not_found', 'Arquivo não encontrado.', 404);
  const real = fs.realpathSync(full);
  if (!isInside(fs.realpathSync(baseDir), real)) throw new NexusError('invalid_path', 'Arquivo fora da base permitida.', 400);
  const stat = fs.statSync(real);
  if (stat.size > 512 * 1024) throw new NexusError('too_large', 'Arquivo grande demais para exibição.', 413);
  const content = fs.readFileSync(real, 'utf8');
  return { path: clean, title: titleOf(content, path.basename(clean, '.md')), content, updatedAt: stat.mtimeMs };
}

export const readKnowledge = (rootDir: string, rel: string) => readMarkdownFrom(rootDir, rel, KNOWLEDGE_ROOTS);

/* ───────────────────────── reports ───────────────────────── */

type ReportKind = 'shift' | 'meeting' | 'status';
const kindOf = (rel: string): ReportKind => (rel.startsWith('meetings/') ? 'meeting' : path.basename(rel).startsWith('status-') ? 'status' : 'shift');

export function listReports(reportsDir: string) {
  return walkMd(reportsDir).map((full) => {
    const rel = path.relative(reportsDir, full).replace(/\\/g, '/');
    const stat = fs.statSync(full);
    return { path: rel, kind: kindOf(rel), title: titleOf(fs.readFileSync(full, 'utf8').slice(0, 1000), path.basename(rel, '.md')), size: stat.size, createdAt: stat.mtimeMs };
  }).sort((a, b) => b.createdAt - a.createdAt);
}

export const readReport = (reportsDir: string, rel: string) => readMarkdownFrom(reportsDir, rel, null);

/** Deterministic project status report (no AI): counts and lists straight from the database. */
export function writeStatusReport(nexus: Nexus, reportsDir: string) {
  const db = nexus.db;
  const now = Date.now();
  const projects = db.select().from(s.projects).where(eq(s.projects.archived, false)).all();
  const tasks = db.select().from(s.tasks).all();
  const pending = db.select().from(s.approvals).where(eq(s.approvals.status, 'pending')).all();
  const weekAgo = now - 7 * 86_400_000;
  const shifts = db.select().from(s.workShifts).all().filter((sh) => sh.startedAt >= weekAgo);
  const meetings = db.select().from(s.meetings).all().filter((m) => m.createdAt >= weekAgo);
  const taskIds = tasks.map((t) => t.id);
  const execs = taskIds.length ? db.select().from(s.executions).where(inArray(s.executions.taskId, taskIds)).all() : [];
  const fmt = (ms: number) => `${Math.floor(ms / 3600000)}h${String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0')}`;
  const label = (st: string) => TASK_STATUS_LABEL[st as TaskStatus] ?? st;

  const lines = [
    `# Relatório de status — ${new Date(now).toLocaleString('pt-BR')}`,
    '',
    nexus.runtime.kind === 'simulation'
      ? '> **[Simulação]** Dados do banco de demonstração; nada aqui é real.'
      : '> Gerado localmente de forma determinística a partir do banco de dados, sem IA.',
    '',
    '## Visão geral',
    `- Projetos ativos: ${projects.length}`,
    `- Tarefas: ${tasks.length} (${Object.entries(countBy(tasks, (t) => t.status)).map(([k, v]) => `${label(k)}: ${v}`).join(', ') || 'nenhuma'})`,
    `- Aprovações pendentes: ${pending.length}`,
    `- Jornadas nos últimos 7 dias: ${shifts.length} · tempo ativo: ${fmt(shifts.reduce((a, sh) => a + sh.accumulatedMs, 0))}`,
    `- Reuniões nos últimos 7 dias: ${meetings.length}`,
  ];
  for (const p of projects) {
    const pt = tasks.filter((t) => t.projectId === p.id);
    const pe = execs.filter((e) => pt.some((t) => t.id === e.taskId));
    lines.push('', `## ${p.name}`, p.objective ? `Objetivo: ${p.objective}` : '', '');
    lines.push(`- Tarefas: ${pt.length} · concluídas: ${pt.filter((t) => t.status === 'done').length} · bloqueadas: ${pt.filter((t) => t.status === 'blocked').length}`);
    lines.push(`- Execuções: ${pe.length} · concluídas: ${pe.filter((e) => e.status === 'completed').length} · falhas: ${pe.filter((e) => e.status === 'failed').length}`);
    const open = pt.filter((t) => !['done', 'cancelled', 'rejected'].includes(t.status));
    if (open.length) {
      lines.push('', '| Tarefa | Responsável | Status |', '|---|---|---|');
      for (const t of open) lines.push(`| ${t.key} ${t.title.replace(/\|/g, '/')} | ${t.assigneeId} | ${label(t.status)} |`);
    }
  }
  if (pending.length) {
    lines.push('', '## Aguardando sua decisão', ...pending.map((a) => `- [${a.kind}] ${a.title}`));
  }
  const dir = reportsDir;
  fs.mkdirSync(dir, { recursive: true });
  const d = new Date(now);
  const stamp = `${localDay(now)}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`;
  const file = path.join(dir, `status-${stamp}.md`);
  fs.writeFileSync(file, lines.filter((l) => l !== null).join('\n') + '\n', 'utf8');
  nexus.audit('ceo', 'report.status_generated', path.basename(file));
  return { path: path.relative(dir, file).replace(/\\/g, '/') };
}
