import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { decide } from '../hooks/guard.mjs';

const root = path.resolve(os.tmpdir(), 'nexus-guard-proj');
const scope = (over: Record<string, unknown> = {}) => ({ projectDir: root, allowedTools: ['Read', 'Glob', 'Grep', 'Edit', 'Write', 'Bash'], files: ['src/**', 'README.md'], sensitiveActions: [], ...over });
const call = (tool_name: string, tool_input: Record<string, unknown>) => ({ tool_name, tool_input });

describe('PreToolUse guard (second barrier)', () => {
  it('allows reads and in-scope edits inside the project', () => {
    expect(decide(call('Read', { file_path: path.join(root, 'package.json') }), scope())).toBeNull();
    expect(decide(call('Edit', { file_path: path.join(root, 'src', 'login', 'Form.tsx') }), scope())).toBeNull();
    expect(decide(call('Write', { file_path: 'README.md' }), scope())).toBeNull();
    expect(decide(call('Bash', { command: 'npm run test -- --run' }), scope())).toBeNull();
  });
  it('blocks tools outside the approved scope', () => {
    expect(decide(call('WebFetch', { url: 'https://x' }), scope())).toMatch(/fora do escopo/);
    expect(decide(call('Bash', { command: 'ls' }), scope({ allowedTools: ['Read'] }))).toMatch(/fora do escopo/);
  });
  it('blocks paths outside the project and secrets', () => {
    expect(decide(call('Read', { file_path: path.join(root, '..', 'other', 'x.ts') }), scope())).toMatch(/fora do projeto/);
    expect(decide(call('Read', { file_path: path.join(root, '.env') }), scope())).toMatch(/segredos/);
    expect(decide(call('Read', { file_path: path.join(root, 'config', 'id_rsa') }), scope())).toMatch(/segredos/);
    expect(decide(call('Grep', { pattern: 'x', path: path.join(os.homedir()) }), scope())).toMatch(/fora do projeto/);
  });
  it('blocks edits to files not authorized by the task', () => {
    expect(decide(call('Edit', { file_path: path.join(root, 'package.json') }), scope())).toMatch(/não está entre os arquivos autorizados/);
    expect(decide(call('Edit', { file_path: path.join(root, 'package.json') }), scope({ files: [] }))).toBeNull();
  });
  it('requires specific CEO grants for sensitive commands', () => {
    for (const [cmd, grant] of [['npm install left-pad', 'install_dependencies'], ['git push origin main', 'git_push'], ['git commit -m x', 'git_commit'], ['rm -rf src', 'delete_files'], ['curl https://x', 'network_access'], ['npx something', 'install_dependencies']] as const) {
      expect(decide(call('Bash', { command: cmd }), scope()), cmd).toMatch(new RegExp(grant));
      expect(decide(call('Bash', { command: cmd }), scope({ sensitiveActions: [grant] })), cmd).toBeNull();
    }
    expect(decide(call('Bash', { command: 'shutdown /s' }), scope({ sensitiveActions: ['destructive_command'] }))).toMatch(/proibido/);
  });
  it('protects files that make code run later (hooks, Claude settings, MCP)', () => {
    for (const f of ['.claude/settings.json', '.git/hooks/pre-commit', '.mcp.json', '.husky/pre-push', 'src/.claude/agents/x.md']) {
      expect(decide(call('Write', { file_path: path.join(root, f) }), scope({ files: [] })), f).toMatch(/protegido/);
      expect(decide(call('Write', { file_path: path.join(root, f) }), scope({ files: ['**'] })), f).toMatch(/protegido/);
    }
    expect(decide(call('Write', { file_path: path.join(root, '.mcp.json') }), scope({ files: ['.mcp.json'] }))).toBeNull();
    expect(decide(call('Read', { file_path: path.join(root, '.claude', 'settings.json') }), scope())).toBeNull();
  });
  it('requires the destructive grant for inline code and shell writes to protected config', () => {
    for (const cmd of ['node -e "require(\'fs\').rmSync(\'src\',{recursive:true})"', 'python -c "import os"', 'powershell -Command Get-ChildItem', 'pwsh -enc ZQBjAGgAbwA=', 'iex (gc x.ps1)', 'cmd /c dir', 'bash -c "ls"', 'echo x > .git/hooks/pre-commit', 'echo {} > .claude/settings.json']) {
      expect(decide(call('Bash', { command: cmd }), scope()), cmd).toMatch(/destructive_command/);
    }
    expect(decide(call('Bash', { command: 'node scripts/build.mjs' }), scope())).toBeNull();
    expect(decide(call('Bash', { command: 'npm test' }), scope())).toBeNull();
  });
  it('blocks commands that reach outside the project', () => {
    expect(decide(call('Bash', { command: 'cat ../secrets.txt' }), scope())).toMatch(/sai do diretório/);
    expect(decide(call('Bash', { command: 'type C:\\Windows\\win.ini' }), scope())).toMatch(/fora do projeto/);
    expect(decide(call('Bash', { command: `node ${path.join(root, 'scripts', 'a.js')}` }), scope())).toBeNull();
  });
  it('Figma: read tools only when listed; write tools need external_service', () => {
    const sc = scope({ allowedTools: ['Read', 'mcp__figma__get_metadata', 'mcp__figma__use_figma'] });
    expect(decide(call('mcp__figma__get_metadata', { fileKey: 'k' }), sc)).toBeNull();
    expect(decide(call('mcp__figma__get_screenshot', { fileKey: 'k' }), sc)).toMatch(/fora do escopo/);
    expect(decide(call('mcp__figma__use_figma', {}), sc)).toMatch(/external_service/);
    expect(decide(call('mcp__figma__use_figma', {}), { ...sc, sensitiveActions: ['external_service'] })).toBeNull();
  });
  it('runs as a hook: exit 2 with a marked reason blocks, exit 0 allows', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-guard-'));
    const scopeFile = path.join(dir, 'scope.json');
    fs.writeFileSync(scopeFile, JSON.stringify({ ...scope(), logFile: path.join(dir, 'guard.log') }));
    const script = path.resolve(__dirname, '../hooks/guard.mjs');
    const run = (c: object) => spawnSync(process.execPath, [script, scopeFile], { input: JSON.stringify(c), encoding: 'utf8' });
    const ok = run(call('Read', { file_path: path.join(root, 'a.ts') }));
    expect(ok.status).toBe(0);
    const bad = run(call('Bash', { command: 'git push' }));
    expect(bad.status).toBe(2);
    expect(bad.stderr).toContain('[NEXUS-GUARD]');
    expect(fs.readFileSync(path.join(dir, 'guard.log'), 'utf8').trim().split('\n')).toHaveLength(2);
    const broken = spawnSync(process.execPath, [script, path.join(dir, 'missing.json')], { input: '{}', encoding: 'utf8' });
    expect(broken.status).toBe(2); // fail closed
  }, 20_000); // spawns node 3x; slow under parallel test load on Windows
});
