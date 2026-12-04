import { z } from 'zod';

/* ───────────── Company policy constants ───────────── */
export const POLICY = {
  maxDailyShiftMs: 4 * 60 * 60 * 1000,
  /** Up to every employee at once. The CEO picks 1–7 per shift; the UI default stays 2 (RAM and plan usage). */
  maxConcurrency: 7,
  maxCorrectionCycles: 2,
} as const;

export const AGENT_IDS = ['atlas', 'iris', 'orion', 'sentinel', 'nova', 'lyra', 'hermes'] as const;
export type AgentId = (typeof AGENT_IDS)[number];

export type RuntimeMode = 'real' | 'demo';

/* ───────────── Company / shift ───────────── */
export const COMPANY_STATUSES = ['closed', 'open', 'paused'] as const;
export type CompanyStatus = (typeof COMPANY_STATUSES)[number];

export const SHIFT_STATUSES = ['active', 'paused', 'ended'] as const;
export type ShiftStatus = (typeof SHIFT_STATUSES)[number];

export const SHIFT_END_REASONS = ['manual', 'time_limit', 'daily_limit', 'emergency', 'usage_limit', 'server_restart'] as const;
export type ShiftEndReason = (typeof SHIFT_END_REASONS)[number];

/* ───────────── Tasks ───────────── */
export const TASK_STATUSES = [
  'draft',
  'proposed',
  'awaiting_approval',
  'approved',
  'queued',
  'in_progress',
  'blocked',
  'in_review',
  'awaiting_final_approval',
  'done',
  'rejected',
  'cancelled',
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  draft: 'Rascunho',
  proposed: 'Proposta',
  awaiting_approval: 'Aguardando aprovação',
  approved: 'Aprovada',
  queued: 'Na fila',
  in_progress: 'Em andamento',
  blocked: 'Bloqueada',
  in_review: 'Em revisão',
  awaiting_final_approval: 'Aguardando aprovação final',
  done: 'Concluída',
  rejected: 'Rejeitada',
  cancelled: 'Cancelada',
};

/** Allowed task status transitions. Anything not listed is refused by the server. */
export const TASK_TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  draft: ['proposed', 'awaiting_approval', 'cancelled'],
  proposed: ['awaiting_approval', 'draft', 'rejected', 'cancelled'],
  awaiting_approval: ['approved', 'rejected', 'draft', 'proposed', 'cancelled'],
  approved: ['queued', 'awaiting_approval', 'cancelled'],
  queued: ['in_progress', 'approved', 'cancelled', 'blocked'],
  in_progress: ['in_review', 'awaiting_final_approval', 'blocked', 'approved', 'cancelled'],
  blocked: ['awaiting_approval', 'approved', 'cancelled'],
  in_review: ['awaiting_final_approval', 'blocked', 'awaiting_approval', 'cancelled'],
  awaiting_final_approval: ['done', 'rejected', 'awaiting_approval'],
  done: [],
  rejected: ['draft'],
  cancelled: [],
};

export function canTransition(from: TaskStatus, to: TaskStatus): boolean {
  return TASK_TRANSITIONS[from].includes(to);
}

export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const SENSITIVE_ACTIONS = [
  'install_dependencies',
  'destructive_command',
  'delete_files',
  'database_change',
  'external_service',
  'use_credentials',
  'infrastructure_change',
  'git_commit',
  'git_push',
  'git_merge',
  'deploy',
  'may_incur_cost',
  'network_access',
] as const;
export type SensitiveAction = (typeof SENSITIVE_ACTIONS)[number];

export const MODELS = ['haiku', 'sonnet', 'opus'] as const;
export type ModelAlias = (typeof MODELS)[number];

/** Tools an agent may be granted per task. Must be a subset of the agent's own allowlist. */
export const AGENT_TOOL_ALLOWLIST: Record<AgentId, readonly string[]> = {
  atlas: ['Read', 'Glob', 'Grep', 'Write', 'Edit', 'Skill'],
  iris: ['Read', 'Glob', 'Grep', 'Write', 'Edit', 'Skill', 'Figma'],
  orion: ['Read', 'Glob', 'Grep', 'Write', 'Edit', 'Bash', 'Skill'],
  sentinel: ['Read', 'Glob', 'Grep', 'Bash', 'Skill'],
  nova: ['Read', 'Glob', 'Grep', 'Write', 'Edit', 'Skill'],
  lyra: ['Read', 'Glob', 'Grep', 'Write', 'Edit', 'Skill'],
  hermes: ['Read', 'Glob', 'Grep', 'Write', 'Edit', 'Skill'],
};

/**
 * Figma (official remote MCP server, https://mcp.figma.com/mcp). "Figma" in a task scope is a
 * pseudo-tool: it expands to the read-only tools below. Write tools additionally need the
 * `external_service` sensitive action. Any other Figma tool stays unavailable.
 */
export const FIGMA_TOOL = 'Figma';
export const FIGMA_MCP_SERVER = { name: 'figma', url: 'https://mcp.figma.com/mcp' } as const;
export const FIGMA_READ_TOOLS = [
  'get_metadata', 'get_design_context', 'get_screenshot', 'get_variable_defs', 'get_code_connect_map',
  'get_figjam', 'search_design_system', 'get_libraries', 'whoami',
] as const;
export const FIGMA_WRITE_TOOLS = ['use_figma', 'create_new_file', 'generate_diagram', 'upload_assets'] as const;

/** Expands a scope's tools into concrete Claude Code tool names (builtins + mcp__figma__*). */
export function expandScopeTools(scope: Pick<TaskScope, 'tools' | 'sensitiveActions'>): { builtins: string[]; mcp: string[] } {
  const builtins = scope.tools.filter((t) => t !== FIGMA_TOOL);
  if (!scope.tools.includes(FIGMA_TOOL)) return { builtins, mcp: [] };
  const names: string[] = [...FIGMA_READ_TOOLS];
  if (scope.sensitiveActions.includes('external_service')) names.push(...FIGMA_WRITE_TOOLS);
  return { builtins, mcp: names.map((n) => `mcp__${FIGMA_MCP_SERVER.name}__${n}`) };
}

export const TaskScopeSchema = z.object({
  summary: z.string().min(1).max(4000),
  files: z.array(z.string().max(500)).max(200).default([]),
  tools: z.array(z.string().max(64)).max(20).default([]),
  sensitiveActions: z.array(z.enum(SENSITIVE_ACTIONS)).default([]),
  model: z.enum(MODELS).default('sonnet'),
  maxTurns: z.number().int().min(1).max(60).default(20),
});
export type TaskScope = z.infer<typeof TaskScopeSchema>;

export const CreateTaskSchema = z.object({
  projectId: z.string().min(1),
  title: z.string().min(3).max(200),
  description: z.string().max(8000).default(''),
  objective: z.string().max(2000).default(''),
  assigneeId: z.enum(AGENT_IDS),
  priority: z.enum(TASK_PRIORITIES).default('medium'),
  complexity: z.enum(['S', 'M', 'L']).default('M'),
  expectedResult: z.string().max(2000).default(''),
  acceptanceCriteria: z.array(z.string().min(1).max(500)).max(30).default([]),
  risks: z.array(z.string().max(500)).max(30).default([]),
  dependsOn: z.array(z.string()).max(20).default([]),
  scope: TaskScopeSchema,
});
export type CreateTaskInput = z.infer<typeof CreateTaskSchema>;

/* ───────────── Approvals ───────────── */
export const APPROVAL_KINDS = [
  'shift',
  'planning',
  'execution',
  'scope_change',
  'permission',
  'tool',
  'command',
  'integration',
  'delivery',
  'publication',
  'meeting',
] as const;
export type ApprovalKind = (typeof APPROVAL_KINDS)[number];

export const APPROVAL_STATUSES = ['pending', 'granted', 'denied', 'deferred', 'changes_requested', 'revoked'] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const APPROVAL_DECISIONS = ['approve', 'approve_with_restrictions', 'reject', 'defer', 'request_changes'] as const;
export type ApprovalDecision = (typeof APPROVAL_DECISIONS)[number];

export const DecideApprovalSchema = z.object({
  decision: z.enum(APPROVAL_DECISIONS),
  note: z.string().max(4000).optional(),
  restrictions: z.string().max(4000).optional(),
});

/* ───────────── Meetings ───────────── */
/** Each participant speaks once per round: AI executions = participants × rounds (shown to the CEO before approval). */
export const MEETING_MODELS = ['haiku', 'sonnet'] as const;
export const CreateMeetingSchema = z.object({
  title: z.string().min(3).max(200),
  agenda: z.string().min(3).max(4000),
  projectId: z.string().max(64).nullable().default(null),
  participantIds: z.array(z.enum(AGENT_IDS)).min(1).max(AGENT_IDS.length)
    .refine((a) => new Set(a).size === a.length, 'Participantes repetidos.'),
  rounds: z.number().int().min(1).max(3).default(1),
  model: z.enum(MEETING_MODELS).default('haiku'),
});
export type CreateMeetingInput = z.infer<typeof CreateMeetingSchema>;

/* ───────────── Shift opening ───────────── */
export const OpenCompanySchema = z.object({
  objective: z.string().min(3).max(2000),
  projectIds: z.array(z.string()).max(50).default([]),
  agentIds: z.array(z.enum(AGENT_IDS)).min(1).max(AGENT_IDS.length),
  durationMinutes: z.number().int().min(5).max(240),
  maxConcurrency: z.number().int().min(1).max(POLICY.maxConcurrency),
  allowedSensitiveActions: z.array(z.enum(SENSITIVE_ACTIONS)).default([]),
  restrictions: z.string().max(4000).default(''),
});
export type OpenCompanyInput = z.infer<typeof OpenCompanySchema>;

/* ───────────── Projects ───────────── */
export const CreateProjectSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().max(4000).default(''),
  objective: z.string().max(2000).default(''),
  type: z.string().max(60).default('web'),
  stack: z.string().max(400).default(''),
  localPath: z.string().max(500).default(''),
  repository: z.string().max(500).default(''),
  priority: z.enum(TASK_PRIORITIES).default('medium'),
  restrictions: z.string().max(4000).default(''),
  memberIds: z.array(z.enum(AGENT_IDS)).default([]),
  /** Create the local folder when it does not exist (explicit choice in the form). */
  createDir: z.boolean().default(false),
});
export type CreateProjectInput = z.infer<typeof CreateProjectSchema>;

/* ───────────── Events ───────────── */
export const EVENT_TYPES = [
  'company.opened',
  'company.paused',
  'company.resumed',
  'company.closed',
  'shift.started',
  'shift.ending',
  'shift.completed',
  'agent.available',
  'agent.started',
  'agent.paused',
  'agent.completed',
  'agent.failed',
  'task.created',
  'task.proposed',
  'task.updated',
  'task.approved',
  'task.rejected',
  'task.queued',
  'task.started',
  'task.blocked',
  'task.completed',
  'task.cancelled',
  'approval.requested',
  'approval.granted',
  'approval.denied',
  'approval.deferred',
  'file.read',
  'file.edited',
  'command.started',
  'command.completed',
  'meeting.started',
  'meeting.completed',
  'usage.limit_detected',
  'usage.reported',
  'tool.denied',
  'runtime.connected',
  'runtime.disconnected',
  'execution.blocked',
  'project.created',
  'project.archived',
  'project.unarchived',
  'project.deleted',
  'emergency.stop',
  'jira.imported',
  'jira.unrouted',
  'jira.error',
  'jira.connected',
  'jira.published',
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export type EventSource = 'ceo' | 'system' | 'runtime' | 'hook' | 'simulation';

export interface NexusEvent {
  id: number;
  ts: number;
  type: EventType;
  source: EventSource;
  agentId: AgentId | null;
  projectId: string | null;
  taskId: string | null;
  sessionId: string | null;
  correlationId: string | null;
  /** Short, sanitized, human-readable description. Never contains secrets or model reasoning. */
  message: string;
  payload: Record<string, unknown>;
  simulated: boolean;
}

/* ───────────── Agent operational status → visual behaviour ───────────── */
export const AGENT_OP_STATUSES = [
  'offline',
  'available',
  'awaiting_approval',
  'task_approved',
  'processing',
  'reading',
  'editing',
  'running_command',
  'testing',
  'waiting_dependency',
  'in_meeting',
  'blocked',
  'error',
  'paused',
  'completed',
  'limit_reached',
] as const;
export type AgentOpStatus = (typeof AGENT_OP_STATUSES)[number];

export const AGENT_STATUS_LABEL: Record<AgentOpStatus, string> = {
  offline: 'Offline',
  available: 'Disponível',
  awaiting_approval: 'Aguardando aprovação',
  task_approved: 'Tarefa aprovada',
  processing: 'Processando',
  reading: 'Lendo arquivo',
  editing: 'Editando arquivo',
  running_command: 'Executando comando',
  testing: 'Realizando testes',
  waiting_dependency: 'Aguardando dependência',
  in_meeting: 'Em reunião',
  blocked: 'Bloqueado',
  error: 'Erro',
  paused: 'Pausado',
  completed: 'Concluído',
  limit_reached: 'Limite atingido',
};

export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'error' | 'agent';
export const AGENT_STATUS_TONE: Record<AgentOpStatus, StatusTone> = {
  offline: 'neutral',
  available: 'success',
  awaiting_approval: 'warning',
  task_approved: 'info',
  processing: 'agent',
  reading: 'agent',
  editing: 'agent',
  running_command: 'agent',
  testing: 'agent',
  waiting_dependency: 'neutral',
  in_meeting: 'info',
  blocked: 'warning',
  error: 'error',
  paused: 'neutral',
  completed: 'success',
  limit_reached: 'error',
};

/** Derives an agent's operational status from a real event. Returns null when the event does not change it. */
export function statusFromEvent(type: EventType, payload: Record<string, unknown> = {}): AgentOpStatus | null {
  switch (type) {
    case 'company.closed':
      return 'offline';
    case 'company.paused':
    case 'agent.paused':
      return 'paused';
    case 'company.resumed':
    case 'agent.available':
      return 'available';
    case 'approval.requested':
      return 'awaiting_approval';
    case 'task.approved':
    case 'task.queued':
      return 'task_approved';
    case 'agent.started':
    case 'task.started':
      return 'processing';
    case 'file.read':
      return 'reading';
    case 'file.edited':
      return 'editing';
    case 'command.started':
      return payload.isTest === true ? 'testing' : 'running_command';
    case 'command.completed':
      return 'processing';
    case 'task.blocked':
    case 'execution.blocked':
      return 'blocked';
    case 'agent.failed':
      return 'error';
    case 'agent.completed':
      return 'completed';
    case 'meeting.started':
      return 'in_meeting';
    case 'meeting.completed':
      return 'available';
    case 'usage.limit_detected':
      return 'limit_reached';
    default:
      return null;
  }
}

/* ───────────── Gate ───────────── */
export const GATE_REASONS = {
  company_not_open: 'A empresa não está aberta.',
  no_active_shift: 'Não há jornada ativa.',
  shift_time_exhausted: 'O tempo da jornada acabou.',
  daily_limit_reached: 'O limite diário de jornada foi atingido.',
  task_not_approved: 'A tarefa não está aprovada.',
  approval_missing: 'Não existe aprovação válida para esta execução.',
  approval_mismatch: 'A aprovação não corresponde a esta tarefa, funcionário, projeto, escopo ou jornada.',
  agent_not_authorized: 'O funcionário não está autorizado nesta jornada.',
  agent_inactive: 'O funcionário está desativado.',
  agent_busy: 'O funcionário já está em execução.',
  project_not_authorized: 'O projeto não está autorizado nesta jornada.',
  concurrency_full: 'O limite de agentes simultâneos foi atingido.',
  runtime_unavailable: 'O runtime de agentes não está disponível.',
  usage_limited: 'Um limite de uso foi detectado; novas execuções estão bloqueadas.',
  tools_out_of_scope: 'O escopo pede ferramentas que o funcionário não pode usar.',
  sensitive_not_allowed: 'O escopo inclui ações sensíveis não autorizadas na jornada.',
} as const;
export type GateReason = keyof typeof GATE_REASONS;

export * from './cast.ts';
