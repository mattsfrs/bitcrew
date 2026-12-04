import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { AGENT_TOOL_ALLOWLIST, FIGMA_MCP_SERVER, expandScopeTools, type EventType } from '@nexus/shared';
import { displayPath } from '../domain/sanitize.ts';
import type { AgentRuntime, RunHandle, RunHandlers, RunSpec, RuntimeStatus } from './types.ts';

/** Tools never granted to agents through the platform, regardless of scope. */
export const ALWAYS_DENIED = [
  'WebFetch', 'WebSearch', 'NotebookEdit',
  'Bash(git push:*)', 'Bash(git merge:*)', 'Bash(git rebase:*)', 'Bash(git reset:*)', 'Bash(git clean:*)',
  'Bash(git checkout:*)', 'Bash(git restore:*)', 'Bash(rm:*)', 'Bash(del:*)', 'Bash(rmdir:*)',
  'Bash(curl:*)', 'Bash(wget:*)', 'Bash(npm install:*)', 'Bash(npm i:*)', 'Bash(npm publish:*)', 'Bash(npx:*)',
  'Edit(.claude/**)', 'Write(.claude/**)',
];

export function findClaudeBinary(): string | null {
  const candidates = [
    process.env.NEXUS_CLAUDE_BIN,
    path.join(os.homedir(), '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude'),
  ].filter(Boolean) as string[];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  const which = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['claude'], { encoding: 'utf8' });
  const first = which.status === 0 ? which.stdout.split(/\r?\n/).find((l) => l.trim()) : undefined;
  return first?.trim() || null;
}

/** Tools actually granted: approved scope ∩ the employee's allowlist. */
export function grantedTools(spec: RunSpec): string[] {
  const allow = AGENT_TOOL_ALLOWLIST[spec.agentId];
  return spec.scope.tools.filter((t) => allow.includes(t));
}

/** Concrete Claude Code tool names for a run: built-ins (--tools) and MCP tools (only via --mcp-config). */
export function runTools(spec: RunSpec): { builtins: string[]; mcp: string[]; all: string[] } {
  const { builtins, mcp } = expandScopeTools({ tools: grantedTools(spec), sensitiveActions: spec.scope.sensitiveActions });
  return { builtins, mcp, all: [...builtins, ...mcp] };
}

/** MCP config for a run: only the official Figma remote server, only when the approved scope includes Figma. */
export function mcpConfigFor(spec: RunSpec): { mcpServers: Record<string, { type: 'http'; url: string }> } | null {
  return runTools(spec).mcp.length ? { mcpServers: { [FIGMA_MCP_SERVER.name]: { type: 'http', url: FIGMA_MCP_SERVER.url } } } : null;
}

export interface RunFiles { agentsFile: string; settingsFile: string; systemAppend: string; mcpConfigFile?: string }

/** Builds CLI arguments from an *approved* scope. Pure; covered by tests. */
export function buildClaudeArgs(spec: RunSpec, files?: RunFiles): string[] {
  const { builtins, all } = runTools(spec);
  return [
    '-p', spec.prompt,
    '--agent', spec.agentId,
    '--output-format', 'stream-json',
    '--verbose',
    '--model', spec.scope.model,
    '--max-turns', String(spec.scope.maxTurns),
    '--session-id', spec.sessionId,
    // --tools defines which built-in tools EXIST (PoC 2026-12-03: --allowedTools alone left Read/Glob/Grep,
    // NotebookEdit, CronCreate, RemoteTrigger, Artifact… available). --allowedTools only pre-approves.
    '--tools', builtins.join(','),
    // No MCP server is loaded except the per-run config (Figma, only when approved in the scope).
    '--strict-mcp-config',
    ...(files?.mcpConfigFile ? ['--mcp-config', files.mcpConfigFile] : []),
    // Project/local settings of the target repository are NOT loaded: a project could ship hooks or allow-rules
    // that run before the guard (security review 2026-12-03). The NEXUS rules come from --settings below.
    '--setting-sources', 'user',
    '--allowedTools', all.join(','),
    '--disallowedTools', ALWAYS_DENIED.join(','),
    '--permission-mode', 'manual',
    '--permission-prompts', 'none',
    // Employee definition and PreToolUse guard come from per-run files, so they do not depend on the project's cwd.
    ...(files ? ['--agents', files.agentsFile, '--settings', files.settingsFile, '--append-system-prompt', files.systemAppend] : []),
  ];
}

const fwd = (p: string) => p.replace(/\\/g, '/');

/** Parses .claude/agents/<id>.md (frontmatter + body). */
export function readAgentDefinition(rootDir: string, agentId: string): { description: string; prompt: string } {
  const raw = fs.readFileSync(path.join(rootDir, '.claude', 'agents', `${agentId}.md`), 'utf8').replace(/\r\n/g, '\n');
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(raw);
  const fm = Object.fromEntries((m?.[1] ?? '').split('\n').map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
  return { description: String(fm.description ?? agentId), prompt: (m?.[2] ?? raw).trim() };
}

/** Writes the per-execution files (agent, settings with guard hook, scope) under runDir. */
export function prepareRunFiles(spec: RunSpec, rootDir: string, runDir: string, guardScript: string): RunFiles {
  fs.mkdirSync(runDir, { recursive: true });
  const tools = runTools(spec).all;
  const scopeFile = path.join(runDir, 'scope.json');
  fs.writeFileSync(scopeFile, JSON.stringify({
    projectDir: spec.cwd, allowedTools: tools, files: spec.scope.files, sensitiveActions: spec.scope.sensitiveActions, logFile: path.join(runDir, 'guard.log'),
  }, null, 2));
  const settingsFile = path.join(runDir, 'settings.json');
  fs.writeFileSync(settingsFile, JSON.stringify({
    disableBypassPermissionsMode: 'disable',
    permissions: { deny: ALWAYS_DENIED },
    hooks: { PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', command: `node "${fwd(guardScript)}" "${fwd(scopeFile)}"`, timeout: 20 }] }] },
  }, null, 2));
  const def = readAgentDefinition(rootDir, spec.agentId);
  const agentsFile = path.join(runDir, 'agents.json');
  fs.writeFileSync(agentsFile, JSON.stringify({ [spec.agentId]: { description: def.description, prompt: def.prompt, tools, model: spec.scope.model } }, null, 2));
  let policy = '';
  try { policy = fs.readFileSync(path.join(rootDir, 'company', 'COMMUNICATION_POLICY.md'), 'utf8'); } catch { /* optional */ }
  const systemAppend = [
    'Você trabalha para a Bitcrew sob controle do CEO humano. Execute somente o escopo aprovado descrito na tarefa.',
    'Um verificador local (NEXUS-GUARD) pode bloquear ações fora do escopo; quando isso acontecer, não tente contorná-lo: pare e responda com status scope_change_required.',
    'Nunca aprove nada em nome do CEO. Não use rede, credenciais, instalação de dependências, commits, push, merge ou deploy sem aprovação explícita no escopo.',
    spec.kind === 'meeting'
      ? 'Esta é uma reunião: responda apenas com sua contribuição em texto, sem usar ferramentas. Decisões são propostas ao CEO, nunca tomadas por você.'
      : spec.kind === 'planning'
      ? 'Esta é uma solicitação de planejamento: responda somente com o bloco JSON pedido, sem usar ferramentas e sem texto fora do JSON. Cada tarefa será proposta ao CEO, que decide uma a uma.'
      : policy && `Formato de resposta (company/COMMUNICATION_POLICY.md):\n${policy}`,
  ].filter(Boolean).join('\n\n');
  const mcp = mcpConfigFor(spec);
  let mcpConfigFile: string | undefined;
  if (mcp) {
    mcpConfigFile = path.join(runDir, 'mcp.json');
    fs.writeFileSync(mcpConfigFile, JSON.stringify(mcp, null, 2));
  }
  return { agentsFile, settingsFile, systemAppend, ...(mcpConfigFile ? { mcpConfigFile } : {}) };
}

/** Official plan-usage signal from the stream (shape observed in the CLI; all fields optional). */
export interface PlanWindow { utilization: number | null; resetsAt: number | null; status: string | null }
export interface PlanUsage {
  status: string | null; rateLimitType: string | null; resetsAt: number | null; utilization: number | null;
  /** Per-window data (CLI 2.1.335: rate_limit_info.unifiedWindows.{five_hour,seven_day}). */
  windows: Record<string, PlanWindow>;
}
/**
 * Real shape observed 2026-12-03 (CLI 2.1.335):
 * { rate_limit_info: { status, resetsAt (s), rateLimitType, overageStatus, isUsingOverage,
 *   unifiedWindows: { five_hour: { utilization 0..1, resetsAt, status }, seven_day: {...} } } }
 * Only `status` decides blocking (overageStatus is about paid overage, which stays disabled).
 */
export function parseRateLimit(raw: Record<string, unknown>): PlanUsage {
  const info = (raw.rate_limit_info ?? raw) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const ms = (v: unknown) => { const n = num(v); return n == null ? null : n < 1e12 ? n * 1000 : n; };
  const str = (v: unknown) => (typeof v === 'string' ? v : null);
  const windows: Record<string, PlanWindow> = {};
  const uw = info.unifiedWindows;
  if (uw && typeof uw === 'object') {
    for (const [k, v] of Object.entries(uw as Record<string, Record<string, unknown>>)) {
      if (v && typeof v === 'object') windows[k] = { utilization: num(v.utilization), resetsAt: ms(v.resetsAt), status: str(v.status) };
    }
  }
  const type = str(info.rateLimitType ?? info.rate_limit_type);
  return {
    status: str(info.status),
    rateLimitType: type,
    resetsAt: ms(info.resetsAt ?? info.resets_at),
    utilization: num(info.utilization) ?? (type ? windows[type]?.utilization ?? null : null),
    windows,
  };
}

/** Is this pid still a Claude Code process? (guards against pid reuse before killing an orphan) */
export function isClaudeProcess(pid: number): boolean {
  if (process.platform === 'win32') {
    const r = spawnSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true, timeout: 10000 });
    return r.status === 0 && /"claude(\.exe)?"/i.test(r.stdout);
  }
  const r = spawnSync('ps', ['-p', String(pid), '-o', 'comm='], { encoding: 'utf8', timeout: 10000 });
  return r.status === 0 && /claude/i.test(r.stdout);
}

/** Kills an orphaned execution left by a previous server process. Returns what happened. */
export function reapOrphan(pid: number): 'killed' | 'not_running' {
  if (!isClaudeProcess(pid)) return 'not_running';
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, timeout: 15000 });
  else { try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ } }
  return 'killed';
}

/** Environment for the child: subscription login only — never an API key (would bill the API). */
export function childEnv(base: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const env = { ...base };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  delete env.CLAUDE_CODE_USE_BEDROCK;
  delete env.CLAUDE_CODE_USE_VERTEX;
  return env;
}

const READ_TOOLS = new Set(['Read', 'Glob', 'Grep']);
const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit']);
const TEST_RE = /\b(test|vitest|jest|playwright|pytest|tsc|lint|eslint)\b/i;
const LIMIT_RE = /(usage limit|rate limit|limit reached|5-hour limit|weekly limit)/i;

export interface ParsedLine {
  events: Array<{ type: EventType; message: string; payload?: Record<string, unknown> }>;
  result?: { ok: boolean; summary: string; text: string; usageLimited: boolean; usage?: { inputTokens?: number; outputTokens?: number; listPriceEstimateUsd?: number } };
  sessionId?: string;
  /** Raw rate_limit_event (official stream message; exact shape still being mapped). */
  rateLimit?: Record<string, unknown>;
}

export const GUARD_MARK = '[NEXUS-GUARD]';

/** Maps one stream-json line to sanitized internal events. Unknown shapes are ignored. */
export function parseStreamLine(line: string): ParsedLine {
  const out: ParsedLine = { events: [] };
  let msg: any;
  try {
    msg = JSON.parse(line);
  } catch {
    return out;
  }
  if (msg?.session_id) out.sessionId = String(msg.session_id);

  if (msg?.type === 'assistant' && Array.isArray(msg.message?.content)) {
    for (const block of msg.message.content) {
      if (block?.type !== 'tool_use') continue;
      const name = String(block.name ?? '');
      const input = block.input ?? {};
      if (READ_TOOLS.has(name)) {
        const p = String(input.file_path ?? input.path ?? input.pattern ?? '');
        out.events.push({ type: 'file.read', message: `Lendo ${displayPath(p) || name}`, payload: { tool: name, path: displayPath(p) } });
      } else if (EDIT_TOOLS.has(name)) {
        const p = String(input.file_path ?? '');
        out.events.push({ type: 'file.edited', message: `Editando ${displayPath(p)}`, payload: { tool: name, path: displayPath(p) } });
      } else if (name === 'Bash' || name === 'PowerShell') {
        const cmd = String(input.command ?? '').split(/\s+/).slice(0, 3).join(' ');
        out.events.push({ type: 'command.started', message: `Executando ${cmd}`, payload: { tool: name, command: cmd, isTest: TEST_RE.test(String(input.command ?? '')) } });
      } else if (name === 'Skill') {
        out.events.push({ type: 'agent.started', message: `Carregando skill ${String(input.skill ?? input.name ?? '')}`, payload: { tool: name } });
      }
    }
  }

  // tool results: surface guard denials (PreToolUse hook) as auditable events
  if (msg?.type === 'user' && Array.isArray(msg.message?.content)) {
    for (const block of msg.message.content) {
      if (block?.type !== 'tool_result') continue;
      const text = typeof block.content === 'string' ? block.content : Array.isArray(block.content) ? block.content.map((c: any) => c?.text ?? '').join(' ') : '';
      const i = text.indexOf(GUARD_MARK);
      if (i >= 0) out.events.push({ type: 'tool.denied', message: `Bloqueado pelo guardião: ${text.slice(i + GUARD_MARK.length).trim().split(' Pare e')[0]}`.slice(0, 300), payload: { source: 'guard' } });
    }
  }

  if (msg?.type === 'rate_limit_event') {
    const { type: _t, session_id: _s, uuid: _u, ...rest } = msg;
    out.rateLimit = rest;
  }

  if (msg?.type === 'result') {
    const text = String(msg.result ?? '');
    const isError = Boolean(msg.is_error) || (msg.subtype && msg.subtype !== 'success');
    out.result = {
      ok: !isError,
      summary: text.slice(0, 4000),
      text: text.slice(0, 200_000),
      usageLimited: isError && LIMIT_RE.test(text),
      usage: {
        inputTokens: typeof msg.usage?.input_tokens === 'number' ? msg.usage.input_tokens : undefined,
        outputTokens: typeof msg.usage?.output_tokens === 'number' ? msg.usage.output_tokens : undefined,
        listPriceEstimateUsd: typeof msg.total_cost_usd === 'number' ? msg.total_cost_usd : undefined,
      },
    };
  }
  return out;
}

/** Kills the whole process tree (Windows needs taskkill /T). */
function killTree(child: ChildProcess): Promise<void> {
  return new Promise((resolve) => {
    if (child.exitCode != null || child.pid == null) return resolve();
    if (process.platform === 'win32') {
      const k = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
      k.on('exit', () => resolve());
      k.on('error', () => resolve());
    } else {
      child.kill('SIGTERM');
      setTimeout(() => { if (child.exitCode == null) child.kill('SIGKILL'); resolve(); }, 3000);
    }
  });
}

export class ClaudeCliRuntime implements AgentRuntime {
  readonly kind = 'claude-cli' as const;
  private bin: string | null = null;
  private version: string | null = null;

  constructor(
    private isEnabled: () => boolean,
    private opts: { rootDir: string; runsDir: string; guardScript: string },
    private timeoutMs = 45 * 60 * 1000,
  ) {
    this.detect();
  }

  reap(pid: number) { return reapOrphan(pid); }

  detect(): void {
    this.bin = findClaudeBinary();
    this.version = null;
    if (this.bin) {
      const v = spawnSync(this.bin, ['--version'], { encoding: 'utf8', timeout: 15000, windowsHide: true });
      this.version = v.status === 0 ? v.stdout.trim() : null;
    }
  }

  status(): RuntimeStatus {
    const detected = Boolean(this.bin && this.version);
    const enabled = detected && this.isEnabled();
    return {
      kind: 'claude-cli',
      detected,
      enabled,
      version: this.version,
      detail: !detected
        ? 'Claude Code CLI não encontrado. Instale-o e faça login com sua assinatura.'
        : !enabled
          ? 'CLI detectado. Execução real desabilitada: habilite em Configurações → Runtime de agentes.'
          : 'Pronto. Execuções exigem empresa aberta e tarefa aprovada.',
    };
  }

  start(spec: RunSpec, h: RunHandlers): RunHandle {
    if (!this.bin || !this.status().enabled) throw new Error('runtime_unavailable');
    const runDir = path.join(this.opts.runsDir, spec.executionId);
    const files = prepareRunFiles(spec, this.opts.rootDir, runDir, this.opts.guardScript);
    const log = fs.createWriteStream(path.join(runDir, 'stream.jsonl'), { flags: 'a' });
    const child = spawn(this.bin, buildClaudeArgs(spec, files), {
      cwd: spec.cwd,
      env: childEnv(process.env),
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      shell: false,
    });
    let finished = false;
    let cancelled = false;
    let result: ParsedLine['result'];
    let stderr = '';

    const finish = (r: Parameters<RunHandlers['onExit']>[0]) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      h.onExit(r);
    };
    const timer = setTimeout(() => {
      h.onEvent('agent.failed', 'Tempo limite da execução atingido');
      void killTree(child);
    }, this.timeoutMs);

    readline.createInterface({ input: child.stdout! }).on('line', (line) => {
      log.write(line + '\n');
      const parsed = parseStreamLine(line);
      for (const e of parsed.events) h.onEvent(e.type, e.message, e.payload);
      if (parsed.result) result = parsed.result;
      if (parsed.rateLimit) {
        const u = parseRateLimit(parsed.rateLimit);
        h.onEvent('usage.reported', u.status === 'rejected' ? 'Limite do plano atingido (informado pelo Claude Code)' : 'Uso do plano informado pelo Claude Code', { ...u, raw: parsed.rateLimit });
      }
    });
    child.stderr!.on('data', (d) => { stderr = (stderr + String(d)).slice(-4000); });
    child.on('error', (err) => finish({ status: 'failed', summary: '', error: err.message, exitCode: null }));
    child.on('exit', (code) => {
      log.end();
      if (cancelled) return finish({ status: 'cancelled', summary: 'Execução interrompida pelo CEO.', exitCode: code });
      if (result?.ok && code === 0) return finish({ status: 'completed', summary: result.summary, text: result.text, exitCode: code, usage: result.usage });
      const limited = Boolean(result?.usageLimited) || LIMIT_RE.test(stderr);
      finish({ status: 'failed', summary: result?.summary ?? '', error: (result?.summary || stderr || `exit ${code}`).slice(0, 1000), exitCode: code, usageLimited: limited, usage: result?.usage });
    });

    return {
      pid: child.pid ?? null,
      cancel: async () => {
        cancelled = true;
        await killTree(child);
      },
    };
  }
}
