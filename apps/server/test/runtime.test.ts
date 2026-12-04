import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildClaudeArgs, childEnv, parseRateLimit, parseStreamLine, prepareRunFiles } from '../src/runtime/claudeCli.ts';
import { sanitizeText } from '../src/domain/sanitize.ts';
import { isInside } from '../src/domain/paths.ts';
import { scopeHash } from '../src/domain/scope.ts';

const spec = { executionId: 'e', sessionId: '00000000-0000-0000-0000-000000000000', agentId: 'sentinel' as const, taskId: 't', projectId: 'p', cwd: '.', prompt: 'x',
  scope: { summary: 's', files: [], tools: ['Read', 'Edit', 'Bash'], sensitiveActions: [], model: 'haiku' as const, maxTurns: 3 } };

describe('claude cli adapter', () => {
  it('never grants tools outside the agent allowlist and never bypasses permissions', () => {
    const args = buildClaudeArgs(spec);
    const allowed = args[args.indexOf('--allowedTools') + 1];
    expect(allowed).toBe('Read,Bash');
    expect(args[args.indexOf('--tools') + 1]).toBe('Read,Bash'); // availability, not just pre-approval
    expect(args).toContain('--strict-mcp-config');
    expect(args).toContain('--permission-prompts');
    expect(args[args.indexOf('--permission-mode') + 1]).toBe('manual');
    expect(args.join(' ')).not.toMatch(/bypass|dangerously/);
    expect(args[args.indexOf('--agent') + 1]).toBe('sentinel');
  });
  it('strips API keys from the child environment', () => {
    const env = childEnv({ ANTHROPIC_API_KEY: 'sk-ant-xxx', PATH: 'p' });
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(env.PATH).toBe('p');
  });
  it('maps tool_use to sanitized events without absolute paths', () => {
    const line = JSON.stringify({ type: 'assistant', session_id: 's1', message: { content: [
      { type: 'tool_use', name: 'Read', input: { file_path: 'C:\\Users\\x\\proj\\src\\App.tsx' } },
      { type: 'tool_use', name: 'Bash', input: { command: 'npm run test -- --watch=false' } },
    ] } });
    const p = parseStreamLine(line);
    expect(p.sessionId).toBe('s1');
    expect(p.events[0]).toMatchObject({ type: 'file.read', message: 'Lendo src/App.tsx' });
    expect(p.events[1]).toMatchObject({ type: 'command.started', payload: { isTest: true } });
  });
  it('detects usage-limit results', () => {
    const p = parseStreamLine(JSON.stringify({ type: 'result', subtype: 'error', is_error: true, result: 'Claude usage limit reached' }));
    expect(p.result?.usageLimited).toBe(true);
  });
  it('captures rate_limit_event raw for official usage mapping', () => {
    const p = parseStreamLine(JSON.stringify({ type: 'rate_limit_event', session_id: 's', rate_limit_info: { status: 'allowed' } }));
    expect(p.rateLimit).toEqual({ rate_limit_info: { status: 'allowed' } });
  });
  it('ignores garbage lines', () => expect(parseStreamLine('not json').events).toEqual([]));
});

describe('security helpers', () => {
  it('redacts secrets', () => {
    expect(sanitizeText('key sk-ant-api03-abcdefghijklmnop here')).not.toContain('sk-ant-api03');
    expect(sanitizeText('password=hunter22')).toContain('[redacted]');
  });
  it('detects path traversal', () => {
    expect(isInside('/proj', 'src/a.ts')).toBe(true);
    expect(isInside('/proj', '../etc/passwd')).toBe(false);
  });
  it('scope hash is order-insensitive but content-sensitive', () => {
    const a = scopeHash({ assigneeId: 'orion', projectId: 'p', scope: { summary: 's', files: ['a', 'b'], tools: ['Read', 'Edit'], sensitiveActions: [], model: 'sonnet', maxTurns: 5 } });
    const b = scopeHash({ assigneeId: 'orion', projectId: 'p', scope: { summary: 's', files: ['b', 'a'], tools: ['Edit', 'Read'], sensitiveActions: [], model: 'sonnet', maxTurns: 5 } });
    const c = scopeHash({ assigneeId: 'orion', projectId: 'p', scope: { summary: 's', files: ['a'], tools: ['Read', 'Edit'], sensitiveActions: [], model: 'sonnet', maxTurns: 5 } });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});

describe('per-run files and stream mapping (Phase 5)', () => {
  const root = path.resolve(__dirname, '../../..');
  it('passes the employee definition, guard settings and policy explicitly', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-run-'));
    const s2 = { ...spec, cwd: dir, agentId: 'orion' as const, scope: { ...spec.scope, files: ['src/**'] } };
    const files = prepareRunFiles(s2, root, path.join(dir, 'run'), '/x/guard.mjs');
    const args = buildClaudeArgs(s2, files);
    expect(args[args.indexOf('--agents') + 1]).toBe(files.agentsFile);
    expect(args[args.indexOf('--settings') + 1]).toBe(files.settingsFile);
    const agents = JSON.parse(fs.readFileSync(files.agentsFile, 'utf8'));
    expect(agents.orion.tools).toEqual(['Read', 'Edit', 'Bash']);
    expect(agents.orion.prompt).toMatch(/Orion/);
    const settings = JSON.parse(fs.readFileSync(files.settingsFile, 'utf8'));
    expect(settings.hooks.PreToolUse[0].hooks[0].command).toMatch(/guard\.mjs" ".*scope\.json"$/);
    expect(settings.disableBypassPermissionsMode).toBe('disable');
    const sc = JSON.parse(fs.readFileSync(path.join(dir, 'run', 'scope.json'), 'utf8'));
    expect(sc).toMatchObject({ projectDir: dir, allowedTools: ['Read', 'Edit', 'Bash'], files: ['src/**'] });
    expect(files.systemAppend).toMatch(/scope_change_required/);
  });
  it('Figma: only for Iris, only when approved, read-only unless external_service is granted', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-run-'));
    const iris = { ...spec, cwd: dir, agentId: 'iris' as const, scope: { ...spec.scope, tools: ['Read', 'Figma'] } };
    const files = prepareRunFiles(iris, root, path.join(dir, 'run'), '/x/guard.mjs');
    const args = buildClaudeArgs(iris, files);
    expect(args[args.indexOf('--tools') + 1]).toBe('Read'); // MCP tools are not built-ins
    expect(args[args.indexOf('--mcp-config') + 1]).toBe(files.mcpConfigFile);
    expect(args).toContain('--strict-mcp-config');
    const allowed = (args[args.indexOf('--allowedTools') + 1] ?? '').split(',');
    expect(allowed).toContain('mcp__figma__get_design_context');
    expect(allowed).not.toContain('mcp__figma__use_figma');
    expect(JSON.parse(fs.readFileSync(files.mcpConfigFile!, 'utf8'))).toEqual({ mcpServers: { figma: { type: 'http', url: 'https://mcp.figma.com/mcp' } } });
    const sc = JSON.parse(fs.readFileSync(path.join(dir, 'run', 'scope.json'), 'utf8'));
    expect(sc.allowedTools).toContain('mcp__figma__get_metadata');
    const write = buildClaudeArgs({ ...iris, scope: { ...iris.scope, sensitiveActions: ['external_service' as const] } });
    expect(write[write.indexOf('--allowedTools') + 1]).toContain('mcp__figma__use_figma');
    // without Figma in scope (or for another agent) no MCP server is configured at all
    const noFigma = prepareRunFiles({ ...iris, scope: { ...iris.scope, tools: ['Read'] } }, root, path.join(dir, 'run2'), '/x/guard.mjs');
    expect(noFigma.mcpConfigFile).toBeUndefined();
    const nova = buildClaudeArgs({ ...iris, agentId: 'nova' as const });
    expect(nova).not.toContain('--mcp-config');
    expect(nova[nova.indexOf('--allowedTools') + 1]).toBe('Read');
  });
  it('surfaces guard denials from tool results', () => {
    const line = JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', is_error: true, content: '[NEXUS-GUARD] Comando exige aprovação específica do CEO (git_push). Pare e informe' }] } });
    expect(parseStreamLine(line).events[0]).toMatchObject({ type: 'tool.denied', message: 'Bloqueado pelo guardião: Comando exige aprovação específica do CEO (git_push).' });
  });
  it('parses the official rate limit signal without inventing values', () => {
    // exact shape captured from the real CLI run (scripts/poc-guard.ts, 2026-12-03)
    const real = { rate_limit_info: { status: 'allowed', resetsAt: 1796344200, rateLimitType: 'five_hour', overageStatus: 'rejected', overageDisabledReason: 'org_level_disabled', isUsingOverage: false,
      unifiedWindows: { five_hour: { utilization: 0.5, resetsAt: 1796344200, status: 'allowed' }, seven_day: { utilization: 0.11, resetsAt: 1796392800, status: 'allowed' } } } };
    expect(parseRateLimit(real)).toEqual({
      status: 'allowed', rateLimitType: 'five_hour', resetsAt: 1796344200000, utilization: 0.5,
      windows: { five_hour: { utilization: 0.5, resetsAt: 1796344200000, status: 'allowed' }, seven_day: { utilization: 0.11, resetsAt: 1796392800000, status: 'allowed' } },
    });
    expect(parseRateLimit({ rate_limit_info: { status: 'allowed' } })).toEqual({ status: 'allowed', rateLimitType: null, resetsAt: null, utilization: null, windows: {} });
  });
});
