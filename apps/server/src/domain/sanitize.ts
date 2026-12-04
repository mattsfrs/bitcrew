const SECRET_PATTERNS: RegExp[] = [
  /sk-ant-[A-Za-z0-9_\-]{10,}/g,
  /sk-[A-Za-z0-9]{20,}/g,
  /gh[pousr]_[A-Za-z0-9]{20,}/g,
  /AKIA[0-9A-Z]{16}/g,
  /ATATT[A-Za-z0-9_=-]{20,}/g, // Atlassian API tokens
  /eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{5,}/g,
  /(?<=(?:password|passwd|secret|token|api[_-]?key)\s*[=:]\s*)["']?[^\s"']{4,}/gi,
];

/** Redacts likely secrets and truncates. Used for every event message and payload string. */
export function sanitizeText(input: string, max = 300): string {
  let out = input;
  for (const re of SECRET_PATTERNS) out = out.replace(re, '[redacted]');
  out = out.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '');
  return out.length > max ? `${out.slice(0, max - 1)}…` : out;
}

export function sanitizePayload(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[depth]';
  if (typeof value === 'string') return sanitizeText(value, 500);
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => sanitizePayload(v, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value).slice(0, 50)) {
      out[k] = /secret|token|password|apikey|api_key|authorization|cookie/i.test(k) ? '[redacted]' : sanitizePayload(v, depth + 1);
    }
    return out;
  }
  return value;
}

/** Display-safe file name for activity bubbles (no absolute paths). */
export function displayPath(p: string): string {
  const parts = p.replace(/\\/g, '/').split('/').filter(Boolean);
  return parts.slice(-2).join('/');
}
