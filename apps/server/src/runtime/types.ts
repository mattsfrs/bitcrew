import type { AgentId, EventType, TaskScope } from '@nexus/shared';

export interface RunSpec {
  executionId: string;
  sessionId: string;
  agentId: AgentId;
  taskId: string;
  projectId: string;
  cwd: string;
  prompt: string;
  scope: TaskScope;
  /** 'meeting' = one contribution turn, no tools. 'planning' = Atlas returns a JSON plan, no tools. Defaults to 'task'. */
  kind?: 'task' | 'meeting' | 'planning';
}

export interface RunHandlers {
  onEvent(type: EventType, message: string, payload?: Record<string, unknown>): void;
  onExit(result: RunResult): void;
}

export interface RunResult {
  status: 'completed' | 'failed' | 'cancelled';
  summary: string;
  /** Full final answer (summary is truncated for display). */
  text?: string;
  error?: string;
  exitCode?: number | null;
  usageLimited?: boolean;
  usage?: { inputTokens?: number; outputTokens?: number; listPriceEstimateUsd?: number; model?: string };
}

export interface RunHandle {
  pid: number | null;
  cancel(): Promise<void>;
}

export interface RuntimeStatus {
  kind: 'claude-cli' | 'simulation';
  detected: boolean;
  enabled: boolean;
  version: string | null;
  detail: string;
}

export interface AgentRuntime {
  readonly kind: 'claude-cli' | 'simulation';
  status(): RuntimeStatus;
  start(spec: RunSpec, handlers: RunHandlers): RunHandle;
  /** Kills an execution process orphaned by a previous server run (verifies the pid is still Claude Code). */
  reap?(pid: number): 'killed' | 'not_running';
}
