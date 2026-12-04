import { normalizeJiraUrl } from '@nexus/shared/jira';

/** What the integration needs from Jira. The real client talks to Jira Cloud REST v3; the demo client invents issues. */
export interface JiraIssue {
  id: string;
  key: string;
  summary: string;
  description: string;
  labels: string[];
  components: string[];
  issueType: string;
  url: string;
}

export interface JiraCredentials { baseUrl: string; email: string; token: string }

export interface JiraApi {
  readonly simulated: boolean;
  myself(signal?: AbortSignal): Promise<{ displayName: string }>;
  search(jql: string, signal?: AbortSignal): Promise<JiraIssue[]>;
  addComment(issueKey: string, text: string, signal?: AbortSignal): Promise<void>;
  /** Moves the issue to the transition whose name or target status matches `name` (case-insensitive). */
  transition(issueKey: string, name: string, signal?: AbortSignal): Promise<void>;
}

export class JiraHttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
  get auth(): boolean { return this.status === 401 || this.status === 403; }
}

const MAX_ISSUES_PER_POLL = 50;
/** Up to 200 issues per poll (4 pages); already imported keys are skipped cheaply. */
const MAX_PAGES = 4;
const TIMEOUT_MS = 20_000;
const ISSUE_KEY = /^[A-Z][A-Z0-9_]{0,30}-\d{1,9}$/;

/** Atlassian Document Format → plain text (paragraphs and list items on their own lines). */
export function adfToText(node: unknown, depth = 0): string {
  if (!node || typeof node !== 'object' || depth > 40) return '';
  const n = node as { type?: string; text?: string; content?: unknown[] };
  if (n.type === 'text') return typeof n.text === 'string' ? n.text : '';
  if (n.type === 'hardBreak') return '\n';
  const inner = Array.isArray(n.content) ? n.content.map((c) => adfToText(c, depth + 1)).join('') : '';
  return ['paragraph', 'heading', 'listItem', 'codeBlock', 'blockquote'].includes(n.type ?? '') ? `${inner}\n` : inner;
}

function messageFor(status: number): string {
  if (status === 401) return 'Jira recusou o login (e-mail ou token inválido).';
  if (status === 403) return 'O usuário do token não tem permissão para esta ação no Jira.';
  if (status === 404) return 'Recurso não encontrado no Jira.';
  if (status === 400) return 'O Jira recusou a consulta (confira o JQL).';
  if (status === 429) return 'O Jira limitou as requisições (muitas chamadas). Nova tentativa mais tarde.';
  return `Erro ${status} do Jira.`;
}

export class JiraHttpClient implements JiraApi {
  readonly simulated = false;
  private base: string;
  private auth: string;

  constructor(creds: JiraCredentials) {
    const base = normalizeJiraUrl(creds.baseUrl);
    if (!base) throw new Error('Endereço do Jira inválido.');
    this.base = base;
    this.auth = `Basic ${Buffer.from(`${creds.email}:${creds.token}`).toString('base64')}`;
  }

  private async call<T>(method: 'GET' | 'POST', path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    const signals = [AbortSignal.timeout(TIMEOUT_MS), ...(signal ? [signal] : [])];
    let res: Response;
    try {
      res = await fetch(`${this.base}${path}`, {
        method,
        redirect: 'error', // never follow a redirect to another host with the credentials
        signal: AbortSignal.any(signals),
        headers: { Authorization: this.auth, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (err) {
      if (signal?.aborted) throw new Error('Consulta ao Jira interrompida.');
      const e = err as Error;
      throw new Error(e.name === 'TimeoutError' ? 'O Jira não respondeu a tempo.' : 'Sem conexão com o Jira.');
    }
    if (!res.ok) throw new JiraHttpError(res.status, messageFor(res.status));
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  async myself(signal?: AbortSignal) {
    const me = await this.call<{ displayName?: string }>('GET', '/rest/api/3/myself', undefined, signal);
    return { displayName: String(me.displayName ?? '') };
  }

  async search(jql: string, signal?: AbortSignal): Promise<JiraIssue[]> {
    type Page = { issues?: Array<{ id: string; key: string; fields?: Record<string, unknown> }>; nextPageToken?: string; isLast?: boolean };
    const all: NonNullable<Page['issues']> = [];
    let next: string | undefined;
    for (let page = 0; page < MAX_PAGES; page++) {
      const r = await this.call<Page>('POST', '/rest/api/3/search/jql', {
        jql, maxResults: MAX_ISSUES_PER_POLL, fields: ['summary', 'description', 'labels', 'components', 'issuetype'], ...(next ? { nextPageToken: next } : {}),
      }, signal);
      all.push(...(r.issues ?? []));
      next = r.nextPageToken;
      if (!next || r.isLast) break;
    }
    return all.filter((i) => ISSUE_KEY.test(i.key)).map((i) => {
      const f = i.fields ?? {};
      return {
        id: String(i.id),
        key: i.key,
        summary: String(f.summary ?? '').slice(0, 200),
        description: (typeof f.description === 'string' ? f.description : adfToText(f.description)).slice(0, 6000),
        labels: Array.isArray(f.labels) ? f.labels.map(String) : [],
        components: Array.isArray(f.components) ? f.components.map((c) => String((c as { name?: string }).name ?? '')) : [],
        issueType: String((f.issuetype as { name?: string } | undefined)?.name ?? ''),
        url: `${this.base}/browse/${i.key}`,
      };
    });
  }

  async addComment(issueKey: string, text: string, signal?: AbortSignal) {
    if (!ISSUE_KEY.test(issueKey)) throw new Error('Chave de issue inválida.');
    const content = text.split('\n').map((line) => ({ type: 'paragraph', content: line ? [{ type: 'text', text: line }] : [] }));
    await this.call('POST', `/rest/api/3/issue/${issueKey}/comment`, { body: { type: 'doc', version: 1, content } }, signal);
  }

  async transition(issueKey: string, name: string, signal?: AbortSignal) {
    if (!ISSUE_KEY.test(issueKey)) throw new Error('Chave de issue inválida.');
    const r = await this.call<{ transitions?: Array<{ id: string; name?: string; to?: { name?: string } }> }>('GET', `/rest/api/3/issue/${issueKey}/transitions`, undefined, signal);
    const want = name.trim().toLowerCase();
    const t = (r.transitions ?? []).find((x) => x.name?.toLowerCase() === want || x.to?.name?.toLowerCase() === want);
    if (!t) throw new Error(`Transição "${name}" não disponível para ${issueKey} no Jira.`);
    await this.call('POST', `/rest/api/3/issue/${issueKey}/transitions`, { transition: { id: t.id } }, signal);
  }
}

/** Demo mode: invents issues locally (one new one per poll, up to 6). Never touches the network. */
export class JiraDemoClient implements JiraApi {
  readonly simulated = true;
  private polls = 0;
  readonly sent: Array<{ kind: 'comment' | 'transition'; key: string; text: string }> = [];
  private static SAMPLES = [
    { summary: 'Redesenhar a tela de login', labels: ['design'], components: [], issueType: 'Tarefa' },
    { summary: 'Novo logotipo para a campanha de verão', labels: ['branding'], components: [], issueType: 'Tarefa' },
    { summary: 'Revisar contraste dos botões', labels: ['design', 'acessibilidade'], components: [], issueType: 'Bug' },
    { summary: 'Ícones do menu lateral', labels: [], components: ['Design System'], issueType: 'Tarefa' },
    { summary: 'Banner para redes sociais', labels: ['branding'], components: [], issueType: 'História' },
    { summary: 'Pesquisa com usuários do onboarding', labels: ['pesquisa'], components: [], issueType: 'Tarefa' },
  ];

  async myself() { return { displayName: 'Usuário de demonstração' }; }

  async search(): Promise<JiraIssue[]> {
    this.polls = Math.min(this.polls + 1, JiraDemoClient.SAMPLES.length);
    return JiraDemoClient.SAMPLES.slice(0, this.polls).map((s, i) => ({
      id: String(10_100 + i), key: `DES-${101 + i}`, summary: `[Simulação] ${s.summary}`,
      description: 'Issue fictícia do modo demonstração. Nenhuma chamada ao Jira foi feita.',
      labels: s.labels, components: s.components, issueType: s.issueType, url: `https://demo.atlassian.net/browse/DES-${101 + i}`,
    }));
  }

  async addComment(key: string, text: string) { this.sent.push({ kind: 'comment', key, text }); }
  async transition(key: string, name: string) { this.sent.push({ kind: 'transition', key, text: name }); }
}
