import type { AgentOpStatus, NexusEvent, TaskScope, TaskStatus } from '@nexus/shared';

export interface Agent {
  id: string; name: string; role: string; departmentId: string; personality: string[]; responsibilities: string[];
  skills: string[]; allowedTools: string[]; forbiddenTools: string[]; preferredModel: string; agentFile: string;
  accentColor: string; active: boolean; status: AgentOpStatus;
  character: { palette: Record<string, string>; traits: Record<string, unknown> } | null;
}
export interface Department { id: string; name: string; description: string; color: string }
export interface Project {
  id: string; name: string; description: string; objective: string; type: string; stack: string; localPath: string;
  priority: string; memberIds: string[]; createdAt: number;
}
export interface Task {
  id: string; key: string; projectId: string; title: string; description: string; objective: string;
  /** Null only for Jira imports that matched no routing rule. */
  assigneeId: string | null;
  /** Linked Jira issue (imported tasks). */
  jira?: { key: string; url: string } | null;
  status: TaskStatus; priority: string; complexity: string; expectedResult: string; acceptanceCriteria: string[]; risks: string[];
  scope: TaskScope; scopeHash: string; restrictions: string; createdBy: string; createdAt: number; updatedAt: number;
}
export interface Approval {
  id: string; kind: string; status: string; title: string; description: string; taskId: string | null; agentId: string | null;
  projectId: string | null; shiftId: string | null; payload: Record<string, any>; requestedBy: string; restrictions: string;
  decisionNote: string; decidedAt: number | null; createdAt: number;
}
export interface Notification { id: string; kind: string; title: string; body: string; read: boolean; createdAt: number }
export interface RuntimeStatus { kind: string; detected: boolean; enabled: boolean; version: string | null; detail: string }
export interface AppState {
  now: number; mode: 'real' | 'demo';
  company: { id: string; name: string; status: 'closed' | 'open' | 'paused'; currentShiftId: string | null };
  shift: null | { id: string; objective: string; agentIds: string[]; projectIds: string[]; maxConcurrency: number; plannedDurationMs: number;
    elapsedMs: number; remainingMs: number; status: string; startedAt: number; allowedSensitiveActions: string[] };
  daily: { usedMs: number; limitMs: number; remainingMs: number };
  running: Array<{ executionId: string; taskId: string; agentId: string }>;
  queueLength: number; pendingApprovals: number; agentStatus: Record<string, AgentOpStatus>;
  usageLimited: boolean; runtime: RuntimeStatus;
  /** Official signal from the Claude Code stream (rate_limit_event); null = unavailable. Never estimated. */
  planUsage?: { status: string | null; rateLimitType: string | null; resetsAt: number | null; utilization: number | null; windows?: Record<string, { utilization: number | null; resetsAt: number | null; status: string | null }>; at: number } | null;
}
export type { NexusEvent };

export interface Meeting {
  id: string; title: string; agenda: string; projectId: string | null; participantIds: string[]; rounds: number; model: string;
  status: 'awaiting_approval' | 'approved' | 'rejected' | 'running' | 'completed' | 'cancelled' | 'interrupted';
  approvalId: string | null; shiftId: string | null; minutesPath: string | null; error: string | null;
  createdAt: number; startedAt: number | null; endedAt: number | null;
}
export interface MeetingMessage {
  id: string; meetingId: string; agentId: string; round: number; seq: number; status: string; content: string; error: string | null;
  startedAt: number; endedAt: number | null;
}
export interface MarkdownFile { path: string; title: string; content: string; updatedAt: number }
export interface KnowledgeEntry { path: string; group: string; title: string; size: number; updatedAt: number }
export interface ReportEntry { path: string; kind: 'shift' | 'meeting' | 'status'; title: string; size: number; createdAt: number }
export interface Dashboard {
  now: number; simulated: boolean;
  tasks: { total: number; byStatus: Record<string, number> };
  executions: { total: number; today: number; byStatus: Record<string, number>; avgDurationMs: number | null; running: number };
  agents: Record<string, { tasksOpen: number; tasksDone: number; executions: number; completed: number; failed: number }>;
  approvals: { pending: number; pendingByKind: Record<string, number> };
  meetings: { total: number; byStatus: Record<string, number> };
  time: { usedTodayMs: number; limitMs: number; shiftsTotal: number };
  usage: { inputTokens: number | null; outputTokens: number | null; listPriceEstimateUsd: number | null; plan: AppState['planUsage']; limited: boolean };
  guard: { deniedTotal: number };
  deliveries: Array<{ id: string; key: string; title: string; assigneeId: string; updatedAt: number }>;
}
