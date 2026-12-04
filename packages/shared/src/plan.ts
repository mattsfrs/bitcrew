import { z } from 'zod';
import { AGENT_IDS, AGENT_TOOL_ALLOWLIST, FIGMA_TOOL, MODELS, TASK_PRIORITIES, type AgentId, type CreateTaskInput } from './index.ts';

/**
 * Creating several tasks from one prompt.
 * - Structured format: parsed here, deterministically, without AI (also used by the web preview).
 * - Free prompt: Atlas turns it into the JSON below in one approved execution (no tools).
 * Either way tasks are only created as drafts/proposals: each one still needs the CEO's approval to run.
 */

export const MAX_PLAN_TASKS = 30;

export const PlanTaskSchema = z.object({
  assigneeId: z.enum(AGENT_IDS),
  title: z.string().trim().min(3).max(200),
  description: z.string().max(8000).default(''),
  objective: z.string().max(2000).default(''),
  expectedResult: z.string().max(2000).default(''),
  acceptanceCriteria: z.array(z.string().trim().min(1).max(500)).max(30).default([]),
  priority: z.enum(TASK_PRIORITIES).default('medium'),
  complexity: z.enum(['S', 'M', 'L']).default('M'),
  /** Empty = the employee's default tools (allowlist without Figma). Unknown/forbidden tools are dropped. */
  tools: z.array(z.string().max(64)).max(20).default([]),
  /** Indices (0-based) of earlier tasks in the same plan that must finish first. */
  dependsOn: z.array(z.number().int().min(0).max(MAX_PLAN_TASKS - 1)).max(20).default([]),
});
export type PlanTask = z.infer<typeof PlanTaskSchema>;

export const PlanOutputSchema = z.object({ tasks: z.array(PlanTaskSchema).min(1).max(MAX_PLAN_TASKS) });

export const BulkCreateTasksSchema = z.object({
  projectId: z.string().min(1),
  /** true = each task goes straight to "Aguardando aprovação" (the CEO still decides each one). */
  submit: z.boolean().default(true),
  model: z.enum(MODELS).default('sonnet'),
  tasks: z.array(PlanTaskSchema).min(1).max(MAX_PLAN_TASKS),
});
export type BulkCreateTasksInput = z.infer<typeof BulkCreateTasksSchema>;

export const PLAN_MODELS = ['haiku', 'sonnet'] as const;
export const CreatePlanRequestSchema = z.object({
  projectId: z.string().min(1),
  title: z.string().trim().min(3).max(200),
  prompt: z.string().trim().min(10).max(20000),
  model: z.enum(PLAN_MODELS).default('sonnet'),
});
export type CreatePlanRequestInput = z.infer<typeof CreatePlanRequestSchema>;

export const PLAN_STATES = ['awaiting_approval', 'approved', 'running', 'completed', 'failed', 'rejected', 'cancelled'] as const;
export type PlanState = (typeof PLAN_STATES)[number];

/** Default tools for a task when the plan does not name them. */
export function defaultToolsFor(agentId: AgentId): string[] {
  return AGENT_TOOL_ALLOWLIST[agentId].filter((t) => t !== FIGMA_TOOL);
}

/** Tools actually requested: named tools ∩ allowlist, or the defaults. */
export function resolvePlanTools(agentId: AgentId, tools: readonly string[]): string[] {
  const allow = AGENT_TOOL_ALLOWLIST[agentId];
  const byLower = new Map(allow.map((t) => [t.toLowerCase(), t]));
  const picked = [...new Set(tools.map((t) => byLower.get(t.trim().toLowerCase())).filter((t): t is string => Boolean(t)))];
  return picked.length ? picked : defaultToolsFor(agentId);
}

/** Converts a plan task into the normal task input (dependencies are resolved by the server). */
export function planTaskToCreateInput(projectId: string, t: PlanTask, model: CreateTaskInput['scope']['model'] = 'sonnet'): CreateTaskInput {
  return {
    projectId, title: t.title, description: t.description, objective: t.objective, assigneeId: t.assigneeId,
    priority: t.priority, complexity: t.complexity, expectedResult: t.expectedResult,
    acceptanceCriteria: t.acceptanceCriteria, risks: [], dependsOn: [],
    scope: { summary: (t.description || t.title).slice(0, 4000), files: [], tools: resolvePlanTools(t.assigneeId, t.tools), sensitiveActions: [], model, maxTurns: 20 },
  };
}

/* ───────────── Structured format (no AI) ───────────── */

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Heading text → employee. Accepts the id/name or the role/department. */
const ALIASES: Array<[AgentId, string[]]> = [
  ['atlas', ['atlas', 'produto', 'pm', 'gestao', 'gestao e produto', 'product manager']],
  ['iris', ['iris', 'product designer', 'ux', 'ui', 'ux ui', 'design de produto']],
  ['lyra', ['lyra', 'designer grafico', 'designer grafica', 'design grafico', 'grafico', 'marca', 'branding']],
  ['orion', ['orion', 'dev', 'desenvolvimento', 'engenharia', 'full stack', 'fullstack', 'tech lead']],
  ['sentinel', ['sentinel', 'qa', 'qualidade', 'seguranca', 'testes']],
  ['nova', ['nova', 'marketing', 'mkt']],
  ['hermes', ['hermes', 'negocios', 'comercial', 'business', 'vendas']],
];

export function resolveAgent(label: string): AgentId | null {
  const n = norm(label);
  if (!n) return null;
  for (const [id, names] of ALIASES) if (names.includes(n)) return id;
  // "Nova (Marketing)" / "Orion — dev"
  const first = n.split(' ')[0]!;
  for (const [id] of ALIASES) if (first === id) return id;
  return null;
}

const PRIORITY: Record<string, PlanTask['priority']> = { baixa: 'low', low: 'low', media: 'medium', medium: 'medium', alta: 'high', high: 'high', urgente: 'urgent', urgent: 'urgent' };
const COMPLEXITY: Record<string, PlanTask['complexity']> = { p: 'S', s: 'S', pequena: 'S', m: 'M', media: 'M', g: 'L', l: 'L', grande: 'L' };

export interface ParsedPlan { tasks: PlanTask[]; errors: Array<{ line: number; message: string }> }

/**
 * Structured format:
 *
 *   ## Nova
 *   - Plano de lançamento: público, canais e calendário de 4 semanas
 *     - Calendário em tabela            ← sub-item = critério de aceitação
 *     Texto livre                       ← continua a descrição
 *     prioridade: alta                  ← opcional (baixa | média | alta | urgente)
 *     complexidade: G                   ← opcional (P | M | G)
 *     ferramentas: Read, Write          ← opcional (padrão: as do funcionário)
 *     depois de: 1                      ← opcional, nº de tarefas anteriores (1 = primeira)
 *
 * The heading can be the name (Nova), id or area (Marketing). Lines before the first heading are ignored.
 */
export function parseStructuredPlan(text: string): ParsedPlan {
  const tasks: PlanTask[] = [];
  const errors: ParsedPlan['errors'] = [];
  let agent: AgentId | null = null;
  let agentLine = 0;
  let cur: (PlanTask & { line: number }) | null = null;
  const flush = () => {
    if (!cur) return;
    const { line, ...t } = cur;
    const ok = PlanTaskSchema.safeParse({ ...t, description: t.description.trim() });
    if (ok.success) tasks.push(ok.data);
    else errors.push({ line, message: ok.error.issues[0]?.message ?? 'Tarefa inválida' });
    cur = null;
  };
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  lines.forEach((raw, i) => {
    const line = i + 1;
    if (!raw.trim()) return;
    const heading = /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(raw);
    if (heading) {
      flush();
      agent = resolveAgent(heading[1]!);
      agentLine = line;
      if (!agent) errors.push({ line, message: `Funcionário não reconhecido: "${heading[1]}"` });
      return;
    }
    const indented = /^(\s{2,}|\t)/.test(raw);
    const item = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/.exec(raw);
    if (item && !indented) {
      flush();
      if (!agent) {
        if (!agentLine) errors.push({ line, message: 'Tarefa sem funcionário: comece com um título "## Nome".' });
        return;
      }
      if (tasks.length + 1 > MAX_PLAN_TASKS) { errors.push({ line, message: `Máximo de ${MAX_PLAN_TASKS} tarefas por vez.` }); return; }
      const body = item[1]!.trim();
      const m = /^(.{3,200}?)\s*(?::\s+|\s+[—–-]\s+)(.+)$/.exec(body);
      cur = { ...PlanTaskSchema.parse({ assigneeId: agent, title: (m ? m[1]! : body).slice(0, 200) || 'Tarefa' }), description: m ? m[2]! : '', line };
      return;
    }
    if (!cur) return;
    const text2 = raw.trim();
    const kv = /^(prioridade|priority|complexidade|complexity|ferramentas|tools|depois de|depende de|after)\s*:\s*(.+)$/i.exec(text2);
    if (kv) {
      const key = norm(kv[1]!);
      const val = kv[2]!.trim();
      if (key.startsWith('prior')) {
        const p = PRIORITY[norm(val)];
        if (p) cur.priority = p; else errors.push({ line, message: `Prioridade desconhecida: ${val}` });
      } else if (key.startsWith('complex')) {
        const c = COMPLEXITY[norm(val)];
        if (c) cur.complexity = c; else errors.push({ line, message: `Complexidade desconhecida: ${val}` });
      } else if (key === 'ferramentas' || key === 'tools') {
        cur.tools = val.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
      } else {
        const idx = val.split(/[,;\s]+/).map((s) => Number(s.replace(/^#/, '')) - 1).filter((n) => Number.isInteger(n));
        const self = tasks.length; // index this task will get
        for (const n of idx) {
          if (n < 0 || n >= self) errors.push({ line, message: `Dependência inválida: ${n + 1} (use o número de uma tarefa anterior)` });
          else cur.dependsOn.push(n);
        }
      }
      return;
    }
    const sub = /^\s+(?:[-*+]|\d+[.)])\s+(.*)$/.exec(raw);
    if (sub) cur.acceptanceCriteria.push(sub[1]!.trim().slice(0, 500));
    else cur.description = cur.description ? `${cur.description}\n${text2}` : text2;
  });
  flush();
  if (!tasks.length && !errors.length) errors.push({ line: 1, message: 'Nenhuma tarefa encontrada. Use "## Nome" e depois "- Título: descrição".' });
  return { tasks, errors };
}

/* ───────────── Atlas output ───────────── */

/** Extracts and validates the JSON plan from Atlas's answer (```json block or the first {...}). */
export function parsePlanOutput(text: string): { ok: true; tasks: PlanTask[] } | { ok: false; error: string } {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  let raw = fenced?.[1]?.trim();
  if (!raw) {
    const a = text.indexOf('{'), b = text.lastIndexOf('}');
    raw = a >= 0 && b > a ? text.slice(a, b + 1) : '';
  }
  if (!raw) return { ok: false, error: 'A resposta do Atlas não contém JSON.' };
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return { ok: false, error: 'O JSON da resposta do Atlas é inválido.' }; }
  const r = PlanOutputSchema.safeParse(json);
  if (!r.success) {
    const i = r.error.issues[0];
    return { ok: false, error: `Plano fora do formato esperado${i ? ` (${i.path.join('.')}: ${i.message})` : ''}.` };
  }
  const bad = r.data.tasks.findIndex((t, i) => t.dependsOn.some((d) => d >= i));
  if (bad >= 0) return { ok: false, error: `Tarefa ${bad + 1} depende de uma tarefa posterior.` };
  return { ok: true, tasks: r.data.tasks };
}
