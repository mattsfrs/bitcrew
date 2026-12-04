import { z } from 'zod';
import { AGENT_IDS, AGENT_TOOL_ALLOWLIST, type AgentId } from './index.ts';

/**
 * Jira Cloud integration (polling only; no webhooks).
 * Issues found by the CEO's JQL become *proposed* tasks that still need the CEO's approval to run.
 * The API token is write-only: it is never returned by the API, logged or put in events.
 */

export const JIRA_MATCH_KINDS = ['label', 'component', 'issuetype'] as const;
export type JiraMatchKind = (typeof JIRA_MATCH_KINDS)[number];
export const JIRA_MATCH_LABEL: Record<JiraMatchKind, string> = { label: 'Label', component: 'Componente', issuetype: 'Tipo de issue' };

export const JiraRouteSchema = z.object({
  kind: z.enum(JIRA_MATCH_KINDS),
  value: z.string().trim().min(1).max(120),
  agentId: z.enum(AGENT_IDS),
});
export type JiraRoute = z.infer<typeof JiraRouteSchema>;

/** Only Jira Cloud sites (https://<site>.atlassian.net). Anything else is refused, so the server never calls other hosts. */
export function normalizeJiraUrl(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{0,62}\.atlassian\.net$/.test(host)) return null;
  return `https://${host}`;
}

export const JIRA_INTERVALS = [1, 2, 5, 10, 15, 30, 60] as const;

export const JiraConfigInputSchema = z.object({
  enabled: z.boolean().default(false),
  baseUrl: z.string().trim().max(200).refine((v) => normalizeJiraUrl(v) !== null, 'Use o endereço do Jira Cloud, ex.: https://suaempresa.atlassian.net'),
  email: z.string().trim().email('E-mail inválido.').max(200),
  /** Empty = keep the token already saved. */
  apiToken: z.string().max(2000).default(''),
  jql: z.string().trim().min(3).max(2000),
  intervalMinutes: z.number().int().refine((n) => (JIRA_INTERVALS as readonly number[]).includes(n), 'Intervalo inválido.').default(5),
  /** Bitcrew project that receives the tasks. */
  projectId: z.string().min(1).max(64),
  routes: z.array(JiraRouteSchema).max(50).default([]),
  /** Posting comments is an external publication: off by default; turning it on is recorded in the audit log. */
  commentsEnabled: z.boolean().default(false),
  /** Changing the issue status in Jira: off by default. Empty name = do not transition at that moment. */
  transitionsEnabled: z.boolean().default(false),
  transitionOnStart: z.string().trim().max(120).default(''),
  transitionOnDone: z.string().trim().max(120).default(''),
});
export type JiraConfigInput = z.infer<typeof JiraConfigInputSchema>;

/** Fields the routing looks at. */
export interface JiraIssueFacts { labels: string[]; components: string[]; issueType: string }

/** First matching route wins (rules are checked in the order the CEO wrote them). Case-insensitive. */
export function routeIssue(issue: JiraIssueFacts, routes: readonly JiraRoute[]): AgentId | null {
  const norm = (v: string) => v.trim().toLowerCase();
  for (const r of routes) {
    const want = norm(r.value);
    const hit =
      r.kind === 'label' ? issue.labels.some((l) => norm(l) === want)
        : r.kind === 'component' ? issue.components.some((c) => norm(c) === want)
          : norm(issue.issueType) === want;
    if (hit) return r.agentId;
  }
  return null;
}

/** Shows only the last 4 characters. Never returns the token itself. */
export function maskToken(token: string | null | undefined): string | null {
  if (!token) return null;
  return token.length <= 8 ? '••••' : `••••${token.slice(-4)}`;
}

/** Tools a task created from Jira starts with: the employee's file tools, never Bash or Figma (the CEO can add them). */
export function jiraDefaultTools(agentId: AgentId): string[] {
  const safe = ['Read', 'Glob', 'Grep', 'Write', 'Edit', 'Skill'];
  return AGENT_TOOL_ALLOWLIST[agentId].filter((t) => safe.includes(t));
}

export type JiraHealth = 'off' | 'idle' | 'ok' | 'error' | 'paused';

/** What the API returns about the integration. No secret in here. */
export interface JiraPublicConfig {
  configured: boolean;
  enabled: boolean;
  baseUrl: string;
  email: string;
  tokenMask: string | null;
  /** How the token is stored on disk: 'dpapi' (Windows, tied to this user) or 'plain' (other systems). */
  tokenStorage: 'dpapi' | 'plain' | null;
  jql: string;
  intervalMinutes: number;
  projectId: string;
  routes: JiraRoute[];
  commentsEnabled: boolean;
  transitionsEnabled: boolean;
  transitionOnStart: string;
  transitionOnDone: string;
  status: {
    health: JiraHealth;
    message: string;
    lastPollAt: number | null;
    lastOkAt: number | null;
    nextPollAt: number | null;
    failures: number;
    imported: number;
    pendingOutbox: number;
  };
  simulated: boolean;
}
