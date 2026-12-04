import { desc, gt, asc } from 'drizzle-orm';
import { statusFromEvent, type AgentId, type AgentOpStatus, type EventSource, type EventType, type NexusEvent } from '@nexus/shared';
import type { DB } from '../db/client.ts';
import { activityEvents } from '../db/schema.ts';
import { sanitizePayload, sanitizeText } from '../domain/sanitize.ts';

export interface PublishInput {
  type: EventType;
  source: EventSource;
  message: string;
  agentId?: string | null;
  projectId?: string | null;
  taskId?: string | null;
  sessionId?: string | null;
  correlationId?: string | null;
  /** Events with the same dedupe key are stored once (e.g. replayed hook deliveries). */
  dedupeKey?: string | null;
  payload?: Record<string, unknown>;
}

type Listener = (e: NexusEvent) => void;

/**
 * Central event bus. Every event is sanitized and persisted *before* it is broadcast,
 * so SSE clients can always recover with Last-Event-ID. No AI ever interprets events.
 */
export class EventBus {
  private listeners = new Set<Listener>();
  readonly agentStatus = new Map<string, AgentOpStatus>();

  constructor(
    private db: DB,
    private simulated: boolean,
    private now: () => number = Date.now,
  ) {}

  publish(input: PublishInput): NexusEvent | null {
    const row = {
      ts: this.now(),
      type: input.type,
      source: input.source,
      agentId: input.agentId ?? null,
      projectId: input.projectId ?? null,
      taskId: input.taskId ?? null,
      sessionId: input.sessionId ?? null,
      correlationId: input.correlationId ?? null,
      dedupeKey: input.dedupeKey ?? null,
      message: sanitizeText(input.message),
      payload: (sanitizePayload(input.payload ?? {}) as Record<string, unknown>) ?? {},
    };
    const inserted = this.db.insert(activityEvents).values(row).onConflictDoNothing().returning({ id: activityEvents.id }).get();
    if (!inserted) return null; // duplicate

    const event: NexusEvent = { ...row, id: inserted.id, agentId: row.agentId as AgentId | null, simulated: this.simulated };
    this.applyStatus(event);
    for (const l of this.listeners) {
      try {
        l(event);
      } catch {
        /* a failing listener never breaks publishing */
      }
    }
    return event;
  }

  private applyStatus(e: NexusEvent) {
    const next = statusFromEvent(e.type, e.payload);
    if (!next) return;
    if (e.agentId) this.agentStatus.set(e.agentId, next);
    else if (e.type === 'company.closed' || e.type === 'company.paused' || e.type === 'company.resumed' || e.type === 'usage.limit_detected') {
      for (const id of this.agentStatus.keys()) {
        // Company-wide changes don't override agents that are mid-error/limit unless closing.
        this.agentStatus.set(id, next);
      }
    }
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  since(lastId: number, limit = 500): NexusEvent[] {
    return this.db.select().from(activityEvents).where(gt(activityEvents.id, lastId)).orderBy(asc(activityEvents.id)).limit(limit).all()
      .map((r) => ({ ...r, agentId: r.agentId as AgentId | null, type: r.type as EventType, source: r.source as EventSource, simulated: this.simulated }));
  }

  recent(limit = 200): NexusEvent[] {
    return this.db.select().from(activityEvents).orderBy(desc(activityEvents.id)).limit(limit).all().reverse()
      .map((r) => ({ ...r, agentId: r.agentId as AgentId | null, type: r.type as EventType, source: r.source as EventSource, simulated: this.simulated }));
  }
}
