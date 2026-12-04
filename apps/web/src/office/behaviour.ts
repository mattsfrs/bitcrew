import type { AgentOpStatus } from '@nexus/shared';

/** What the character should do visually. Derived ONLY from the operational status (real events). */
export type Intent =
  | { kind: 'absent' }
  | { kind: 'wander' }
  | { kind: 'stand'; pose: 'idle' | 'worried' | 'waiting' }
  | { kind: 'seat'; action: 'idle' | 'type' | 'read'; at: 'desk' | 'meeting' }
  | { kind: 'celebrate' };

export function intentFor(status: AgentOpStatus): Intent {
  switch (status) {
    case 'offline': return { kind: 'absent' };
    case 'available': return { kind: 'wander' };
    case 'task_approved': return { kind: 'seat', action: 'idle', at: 'desk' };
    case 'processing': return { kind: 'seat', action: 'type', at: 'desk' };
    case 'editing': return { kind: 'seat', action: 'type', at: 'desk' };
    case 'running_command': return { kind: 'seat', action: 'type', at: 'desk' };
    case 'testing': return { kind: 'seat', action: 'type', at: 'desk' };
    case 'reading': return { kind: 'seat', action: 'read', at: 'desk' };
    case 'waiting_dependency': return { kind: 'seat', action: 'idle', at: 'desk' };
    case 'in_meeting': return { kind: 'seat', action: 'idle', at: 'meeting' };
    case 'completed': return { kind: 'celebrate' };
    case 'awaiting_approval': return { kind: 'stand', pose: 'waiting' };
    case 'blocked':
    case 'error':
    case 'limit_reached': return { kind: 'stand', pose: 'worried' };
    case 'paused': return { kind: 'stand', pose: 'idle' };
    default: return { kind: 'stand', pose: 'idle' };
  }
}

/** Icon shown above the head (real status, not decoration). */
export const STATUS_GLYPH: Partial<Record<AgentOpStatus, { glyph: string; color: string }>> = {
  awaiting_approval: { glyph: '!', color: '#fbbf24' },
  blocked: { glyph: '■', color: '#fbbf24' },
  error: { glyph: '×', color: '#f87171' },
  limit_reached: { glyph: '⏻', color: '#f87171' },
  completed: { glyph: '✓', color: '#4ade80' },
  running_command: { glyph: '>_', color: '#a78bfa' },
  testing: { glyph: '✓?', color: '#a78bfa' },
  paused: { glyph: 'Ⅱ', color: '#9ca8b5' },
  in_meeting: { glyph: '…', color: '#60a5fa' },
};
