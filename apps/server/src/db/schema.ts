import { sqliteTable, text, integer, index, uniqueIndex, primaryKey } from 'drizzle-orm/sqlite-core';

/* Timestamps are epoch milliseconds (integer). JSON columns are TEXT with mode json. */
const ts = (name: string) => integer(name, { mode: 'number' });
const json = <T>(name: string) => text(name, { mode: 'json' }).$type<T>();

export const companies = sqliteTable('companies', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  ownerName: text('owner_name').notNull().default('CEO'),
  status: text('status', { enum: ['closed', 'open', 'paused'] }).notNull().default('closed'),
  currentShiftId: text('current_shift_id'),
  createdAt: ts('created_at').notNull(),
  updatedAt: ts('updated_at').notNull(),
});

export const companySettings = sqliteTable('company_settings', {
  companyId: text('company_id').notNull().references(() => companies.id),
  key: text('key').notNull(),
  value: json<unknown>('value').notNull(),
  updatedAt: ts('updated_at').notNull(),
}, (t) => [primaryKey({ columns: [t.companyId, t.key] })]);

export const departments = sqliteTable('departments', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  color: text('color').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const agents = sqliteTable('agents', {
  id: text('id').primaryKey(), // atlas | iris | orion | sentinel | future hires
  name: text('name').notNull(),
  role: text('role').notNull(),
  departmentId: text('department_id').notNull().references(() => departments.id),
  personality: json<string[]>('personality').notNull(),
  responsibilities: json<string[]>('responsibilities').notNull(),
  skills: json<string[]>('skills').notNull(),
  allowedTools: json<string[]>('allowed_tools').notNull(),
  forbiddenTools: json<string[]>('forbidden_tools').notNull(),
  preferredModel: text('preferred_model').notNull().default('sonnet'),
  agentFile: text('agent_file').notNull(),
  accentColor: text('accent_color').notNull(),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  createdAt: ts('created_at').notNull(),
});

export const agentPermissions = sqliteTable('agent_permissions', {
  id: text('id').primaryKey(),
  agentId: text('agent_id').notNull().references(() => agents.id),
  permission: text('permission').notNull(),
  effect: text('effect', { enum: ['allow', 'deny'] }).notNull(),
  note: text('note').notNull().default(''),
});

export const characterProfiles = sqliteTable('character_profiles', {
  agentId: text('agent_id').primaryKey().references(() => agents.id),
  palette: json<Record<string, string>>('palette').notNull(),
  traits: json<Record<string, unknown>>('traits').notNull(),
});

export const workstations = sqliteTable('workstations', {
  id: text('id').primaryKey(),
  agentId: text('agent_id').references(() => agents.id),
  departmentId: text('department_id').notNull().references(() => departments.id),
  label: text('label').notNull(),
  gridX: integer('grid_x').notNull(),
  gridZ: integer('grid_z').notNull(),
  facing: integer('facing').notNull().default(0),
});

export const projects = sqliteTable('projects', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  objective: text('objective').notNull().default(''),
  type: text('type').notNull().default('web'),
  stack: text('stack').notNull().default(''),
  localPath: text('local_path').notNull().default(''),
  repository: text('repository').notNull().default(''),
  priority: text('priority').notNull().default('medium'),
  restrictions: text('restrictions').notNull().default(''),
  archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
  createdAt: ts('created_at').notNull(),
  updatedAt: ts('updated_at').notNull(),
});

export const projectMembers = sqliteTable('project_members', {
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  agentId: text('agent_id').notNull().references(() => agents.id),
}, (t) => [primaryKey({ columns: [t.projectId, t.agentId] })]);

export const tasks = sqliteTable('tasks', {
  id: text('id').primaryKey(),
  key: text('key').notNull(), // human key, e.g. NX-12
  projectId: text('project_id').notNull().references(() => projects.id),
  parentId: text('parent_id'),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  objective: text('objective').notNull().default(''),
  /** Null only for tasks imported from Jira that matched no routing rule (the CEO picks the employee). */
  assigneeId: text('assignee_id').references(() => agents.id),
  status: text('status').notNull().default('draft'),
  priority: text('priority').notNull().default('medium'),
  complexity: text('complexity').notNull().default('M'),
  expectedResult: text('expected_result').notNull().default(''),
  acceptanceCriteria: json<string[]>('acceptance_criteria').notNull(),
  risks: json<string[]>('risks').notNull(),
  scope: json<import('@nexus/shared').TaskScope>('scope').notNull(),
  scopeHash: text('scope_hash').notNull(),
  restrictions: text('restrictions').notNull().default(''),
  createdBy: text('created_by').notNull(), // 'ceo', agent id (proposal) or 'jira' (imported issue)
  correctionCycle: integer('correction_cycle').notNull().default(0),
  createdAt: ts('created_at').notNull(),
  updatedAt: ts('updated_at').notNull(),
}, (t) => [
  index('tasks_project_idx').on(t.projectId),
  index('tasks_status_idx').on(t.status),
  index('tasks_assignee_idx').on(t.assigneeId),
  uniqueIndex('tasks_key_idx').on(t.key),
]);

export const taskDependencies = sqliteTable('task_dependencies', {
  taskId: text('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
  dependsOnId: text('depends_on_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
}, (t) => [primaryKey({ columns: [t.taskId, t.dependsOnId] })]);

export const taskComments = sqliteTable('task_comments', {
  id: text('id').primaryKey(),
  taskId: text('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
  author: text('author').notNull(),
  body: text('body').notNull(),
  createdAt: ts('created_at').notNull(),
}, (t) => [index('task_comments_task_idx').on(t.taskId)]);

export const taskArtifacts = sqliteTable('task_artifacts', {
  id: text('id').primaryKey(),
  taskId: text('task_id').notNull().references(() => tasks.id, { onDelete: 'cascade' }),
  executionId: text('execution_id'),
  kind: text('kind').notNull(), // file | report | diff | plan
  path: text('path').notNull(),
  summary: text('summary').notNull().default(''),
  createdAt: ts('created_at').notNull(),
});

export const workShifts = sqliteTable('work_shifts', {
  id: text('id').primaryKey(),
  day: text('day').notNull(), // local YYYY-MM-DD
  objective: text('objective').notNull(),
  agentIds: json<string[]>('agent_ids').notNull(),
  projectIds: json<string[]>('project_ids').notNull(),
  plannedDurationMs: integer('planned_duration_ms').notNull(),
  maxConcurrency: integer('max_concurrency').notNull(),
  allowedSensitiveActions: json<string[]>('allowed_sensitive_actions').notNull(),
  restrictions: text('restrictions').notNull().default(''),
  status: text('status', { enum: ['active', 'paused', 'ended'] }).notNull(),
  startedAt: ts('started_at').notNull(),
  /** Active (non-paused) time accumulated before `activeSince`. */
  accumulatedMs: integer('accumulated_ms').notNull().default(0),
  /** When the current active stretch began; null while paused/ended. */
  activeSince: ts('active_since'),
  endedAt: ts('ended_at'),
  endReason: text('end_reason'),
}, (t) => [index('work_shifts_day_idx').on(t.day)]);

export const approvals = sqliteTable('approvals', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(),
  status: text('status').notNull().default('pending'),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  taskId: text('task_id').references(() => tasks.id),
  agentId: text('agent_id').references(() => agents.id),
  projectId: text('project_id').references(() => projects.id),
  /** Shift the grant is bound to (set at decision time). Execution approvals expire with the shift. */
  shiftId: text('shift_id').references(() => workShifts.id),
  scopeHash: text('scope_hash'),
  payload: json<Record<string, unknown>>('payload').notNull(),
  requestedBy: text('requested_by').notNull(), // ceo | system | agent id
  restrictions: text('restrictions').notNull().default(''),
  decisionNote: text('decision_note').notNull().default(''),
  decidedAt: ts('decided_at'),
  createdAt: ts('created_at').notNull(),
}, (t) => [index('approvals_status_idx').on(t.status), index('approvals_task_idx').on(t.taskId)]);

export const approvalHistory = sqliteTable('approval_history', {
  id: text('id').primaryKey(),
  approvalId: text('approval_id').notNull().references(() => approvals.id),
  fromStatus: text('from_status').notNull(),
  toStatus: text('to_status').notNull(),
  actor: text('actor').notNull(),
  note: text('note').notNull().default(''),
  createdAt: ts('created_at').notNull(),
});

export const executionQueue = sqliteTable('execution_queue', {
  id: text('id').primaryKey(),
  taskId: text('task_id').notNull().references(() => tasks.id),
  approvalId: text('approval_id').notNull().references(() => approvals.id),
  shiftId: text('shift_id').notNull().references(() => workShifts.id),
  priority: integer('priority').notNull().default(1),
  status: text('status', { enum: ['waiting', 'dispatched', 'removed'] }).notNull().default('waiting'),
  enqueuedAt: ts('enqueued_at').notNull(),
}, (t) => [index('queue_status_idx').on(t.status)]);

export const executions = sqliteTable('executions', {
  id: text('id').primaryKey(),
  taskId: text('task_id').notNull().references(() => tasks.id),
  agentId: text('agent_id').notNull().references(() => agents.id),
  approvalId: text('approval_id').notNull().references(() => approvals.id),
  shiftId: text('shift_id').notNull().references(() => workShifts.id),
  runtime: text('runtime').notNull(), // claude-cli | simulation
  sessionId: text('session_id'),
  pid: integer('pid'),
  model: text('model'),
  status: text('status', { enum: ['starting', 'running', 'completed', 'failed', 'cancelled', 'blocked'] }).notNull(),
  startedAt: ts('started_at').notNull(),
  endedAt: ts('ended_at'),
  exitCode: integer('exit_code'),
  summary: text('summary').notNull().default(''),
  error: text('error'),
}, (t) => [index('executions_status_idx').on(t.status)]);

export const agentRuntimeSessions = sqliteTable('agent_runtime_sessions', {
  id: text('id').primaryKey(), // claude session uuid
  agentId: text('agent_id').references(() => agents.id),
  executionId: text('execution_id').references(() => executions.id),
  kind: text('kind', { enum: ['controlled', 'external', 'simulated'] }).notNull(),
  cwd: text('cwd').notNull().default(''),
  startedAt: ts('started_at').notNull(),
  endedAt: ts('ended_at'),
});

export const activityEvents = sqliteTable('activity_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  ts: ts('ts').notNull(),
  type: text('type').notNull(),
  source: text('source').notNull(),
  agentId: text('agent_id'),
  projectId: text('project_id'),
  taskId: text('task_id'),
  sessionId: text('session_id'),
  correlationId: text('correlation_id'),
  dedupeKey: text('dedupe_key'),
  message: text('message').notNull(),
  payload: json<Record<string, unknown>>('payload').notNull(),
}, (t) => [
  index('events_ts_idx').on(t.ts),
  index('events_agent_idx').on(t.agentId),
  uniqueIndex('events_dedupe_idx').on(t.dedupeKey),
]);

export const usageRecords = sqliteTable('usage_records', {
  id: text('id').primaryKey(),
  executionId: text('execution_id').references(() => executions.id),
  /** official = from Claude Code output; manual = typed by the CEO; estimate = derived. Never mixed in UI. */
  origin: text('origin', { enum: ['official', 'manual', 'estimate'] }).notNull(),
  metric: text('metric').notNull(), // input_tokens | output_tokens | five_hour_used_pct | list_price_estimate_usd ...
  value: integer('value').notNull(), // integers only; pct * 100, usd * 1_000_000
  model: text('model'),
  recordedAt: ts('recorded_at').notNull(),
  note: text('note').notNull().default(''),
});

export const notifications = sqliteTable('notifications', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(), // approval | permission | completed | error | blocked | limit | shutdown | decision
  title: text('title').notNull(),
  body: text('body').notNull().default(''),
  link: text('link'),
  read: integer('read', { mode: 'boolean' }).notNull().default(false),
  createdAt: ts('created_at').notNull(),
});

export const auditLogs = sqliteTable('audit_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  ts: ts('ts').notNull(),
  actor: text('actor').notNull(),
  action: text('action').notNull(),
  target: text('target').notNull().default(''),
  detail: json<Record<string, unknown>>('detail').notNull(),
});

/** Meetings: approved by the CEO, started explicitly, turns run sequentially (one AI call per participant per round). */
export const meetings = sqliteTable('meetings', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  agenda: text('agenda').notNull(),
  projectId: text('project_id').references(() => projects.id),
  participantIds: json<string[]>('participant_ids').notNull(),
  rounds: integer('rounds').notNull().default(1),
  model: text('model').notNull().default('haiku'),
  // awaiting_approval | approved | rejected | running | completed | cancelled | interrupted
  status: text('status').notNull(),
  approvalId: text('approval_id').references(() => approvals.id),
  shiftId: text('shift_id').references(() => workShifts.id),
  minutesPath: text('minutes_path'),
  error: text('error'),
  createdAt: ts('created_at').notNull(),
  startedAt: ts('started_at'),
  endedAt: ts('ended_at'),
}, (t) => [index('meetings_status_idx').on(t.status)]);

export const meetingMessages = sqliteTable('meeting_messages', {
  id: text('id').primaryKey(),
  meetingId: text('meeting_id').notNull().references(() => meetings.id),
  agentId: text('agent_id').notNull().references(() => agents.id),
  round: integer('round').notNull(),
  seq: integer('seq').notNull(),
  status: text('status').notNull(), // running | completed | failed | cancelled
  content: text('content').notNull().default(''),
  error: text('error'),
  pid: integer('pid'),
  sessionId: text('session_id'),
  startedAt: ts('started_at').notNull(),
  endedAt: ts('ended_at'),
}, (t) => [index('meeting_messages_meeting_idx').on(t.meetingId)]);

/* ───────────── Jira integration (polling) ───────────── */

/** Single row ('default'). The API token is stored encrypted (Windows DPAPI) and never leaves the server. */
export const jiraConfig = sqliteTable('jira_config', {
  id: text('id').primaryKey(),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(false),
  baseUrl: text('base_url').notNull(),
  email: text('email').notNull(),
  /** 'dpapi:<base64>' or 'plain:<token>'. Never selected into API responses, events or logs. */
  tokenSecret: text('token_secret'),
  tokenLast4: text('token_last4'),
  jql: text('jql').notNull(),
  intervalMs: integer('interval_ms').notNull(),
  projectId: text('project_id').notNull().references(() => projects.id),
  routes: json<import('@nexus/shared/jira').JiraRoute[]>('routes').notNull(),
  commentsEnabled: integer('comments_enabled', { mode: 'boolean' }).notNull().default(false),
  transitionsEnabled: integer('transitions_enabled', { mode: 'boolean' }).notNull().default(false),
  transitionOnStart: text('transition_on_start').notNull().default(''),
  transitionOnDone: text('transition_on_done').notNull().default(''),
  lastPollAt: ts('last_poll_at'),
  lastOkAt: ts('last_ok_at'),
  nextPollAt: ts('next_poll_at'),
  failures: integer('failures').notNull().default(0),
  lastError: text('last_error'),
  updatedAt: ts('updated_at').notNull(),
});

/** One row per imported issue: the unique key is what prevents creating the same task twice. */
export const jiraLinks = sqliteTable('jira_links', {
  issueKey: text('issue_key').primaryKey(),
  issueId: text('issue_id').notNull(),
  issueUrl: text('issue_url').notNull(),
  taskId: text('task_id').notNull().references(() => tasks.id),
  summary: text('summary').notNull().default(''),
  createdAt: ts('created_at').notNull(),
}, (t) => [uniqueIndex('jira_links_task_idx').on(t.taskId)]);

/** Comments/transitions waiting to be sent to Jira (sent only while the company is open; retried with backoff). */
export const jiraOutbox = sqliteTable('jira_outbox', {
  id: text('id').primaryKey(),
  issueKey: text('issue_key').notNull(),
  kind: text('kind', { enum: ['comment', 'transition'] }).notNull(),
  body: text('body').notNull(),
  status: text('status', { enum: ['pending', 'sent', 'failed'] }).notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: ts('next_attempt_at').notNull(),
  lastError: text('last_error'),
  createdAt: ts('created_at').notNull(),
  sentAt: ts('sent_at'),
}, (t) => [index('jira_outbox_status_idx').on(t.status)]);
