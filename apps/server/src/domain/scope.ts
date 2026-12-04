import { createHash } from 'node:crypto';
import type { TaskScope } from '@nexus/shared';

/** Stable hash binding an approval to an exact scope. Any relevant change requires new approval. */
export function scopeHash(input: { assigneeId: string; projectId: string; scope: TaskScope }): string {
  const s = input.scope;
  const canonical = JSON.stringify({
    a: input.assigneeId,
    p: input.projectId,
    summary: s.summary.trim(),
    files: [...s.files].map((f) => f.trim()).sort(),
    tools: [...s.tools].sort(),
    sensitive: [...s.sensitiveActions].sort(),
    model: s.model,
    maxTurns: s.maxTurns,
  });
  return createHash('sha256').update(canonical).digest('hex').slice(0, 32);
}
