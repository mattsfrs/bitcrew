import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/http/app.ts';
import { isSafeProjectDir } from '../src/domain/paths.ts';
import { setup } from './helpers.ts';
import { JiraService } from '../src/services/jira.ts';
import { JiraDemoClient } from '../src/services/jiraClient.ts';
import { plainBox } from '../src/services/secret.ts';

const TOKEN = 'a'.repeat(64);
const HOST = '127.0.0.1:4317';

function http() {
  const ctx = setup();
  const app = buildApp({
    nexus: ctx.nexus, ceoToken: TOKEN, mode: 'real', backupDir: path.join(ctx.nexus.rootDir, 'backups'),
    allowedOrigins: new Set(['http://127.0.0.1:5173']), allowedHosts: new Set([HOST]),
    jira: new JiraService({ nexus: ctx.nexus, box: plainBox, makeClient: () => new JiraDemoClient(), simulated: false, now: ctx.clock.get }),
  });
  const req = (method: 'GET' | 'POST' | 'PUT', url: string, opts: { body?: unknown; headers?: Record<string, string> } = {}) =>
    app.inject({ method, url, payload: opts.body as never, headers: { host: HOST, 'x-nexus-ceo': TOKEN, ...opts.headers } });
  return { ...ctx, app, req };
}

describe('HTTP boundary (local CEO only)', () => {
  it('rejects missing or wrong token, foreign Host (DNS rebinding) and foreign Origin (CSRF)', async () => {
    const { req } = http();
    expect((await req('GET', '/api/state', { headers: { 'x-nexus-ceo': '' } })).statusCode).toBe(401);
    expect((await req('GET', '/api/state', { headers: { 'x-nexus-ceo': 'b'.repeat(64) } })).statusCode).toBe(401);
    expect((await req('GET', '/api/state', { headers: { host: 'evil.example:4317' } })).statusCode).toBe(421);
    expect((await req('POST', '/api/company/emergency', { headers: { origin: 'https://evil.example' } })).statusCode).toBe(403);
    expect((await req('POST', '/api/company/emergency', { headers: { origin: 'null' } })).statusCode).toBe(403);
    expect((await req('GET', '/api/state', { headers: { origin: 'http://127.0.0.1:5173' } })).statusCode).toBe(200);
    expect((await req('GET', '/api/health', { headers: { 'x-nexus-ceo': '' } })).statusCode).toBe(200);
  });

  it('validates bodies with Zod and never leaks internals on errors', async () => {
    const { req } = http();
    const bad = await req('POST', '/api/company/open', { body: { objective: 'x', agentIds: ['hacker'], durationMinutes: 9999 } });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error).toBe('validation');
    const r = await req('POST', '/api/meetings', { body: { title: 'ok ok', agenda: 'pauta', participantIds: ['atlas', 'atlas'] } });
    expect(r.statusCode).toBe(400);
  });

  it('only allow-listed settings can be changed, and the company starts closed', async () => {
    const { req } = http();
    expect((await req('PUT', '/api/settings/runtime.enabled', { body: { value: true } })).statusCode).toBe(200);
    expect((await req('PUT', '/api/settings/policy.maxConcurrency', { body: { value: 99 } })).statusCode).toBe(403);
    expect((await req('PUT', '/api/settings/runtime.enabled', { body: { value: 'yes' } })).statusCode).toBe(400);
    expect((await req('GET', '/api/state')).json().company.status).toBe('closed');
  });

  it('file endpoints refuse traversal and absolute paths', async () => {
    const { req } = http();
    for (const p of ['../data/ceo.token', '..%2F..%2Fsecret.md', 'company/../../x.md', 'C:/Windows/win.ini', '/etc/passwd', 'company/.env']) {
      const r1 = await req('GET', `/api/knowledge/file?path=${encodeURIComponent(p)}`);
      const r2 = await req('GET', `/api/reports/file?path=${encodeURIComponent(p)}`);
      expect([400, 404], p).toContain(r1.statusCode);
      expect([400, 404], p).toContain(r2.statusCode);
    }
  });

  it('meetings over HTTP: created as pending, cannot start without approval', async () => {
    const { req, runtime } = http();
    const created = await req('POST', '/api/meetings', { body: { title: 'Kickoff', agenda: 'pauta', participantIds: ['atlas'] } });
    expect(created.statusCode).toBe(201);
    const m = created.json();
    expect(m.status).toBe('awaiting_approval');
    const start = await req('POST', `/api/meetings/${m.id}/start`);
    expect(start.statusCode).toBe(400);
    expect(runtime.started).toHaveLength(0);
  });

  it('dashboard returns null for metrics without a source', async () => {
    const { req } = http();
    const d = (await req('GET', '/api/dashboard')).json();
    expect(d.usage.inputTokens).toBeNull();
    expect(d.usage.plan).toBeNull();
  });
});

describe('project folder safety', () => {
  it('refuses disk roots, home, NEXUS itself and system folders', () => {
    const nexusRoot = path.join(os.tmpdir(), 'nexus-root-x');
    expect(isSafeProjectDir(path.parse(process.cwd()).root, nexusRoot)).toBe(false);
    expect(isSafeProjectDir(os.homedir(), nexusRoot, os.homedir())).toBe(false);
    expect(isSafeProjectDir(nexusRoot, nexusRoot)).toBe(false);
    expect(isSafeProjectDir(path.join(nexusRoot, 'data'), nexusRoot)).toBe(false);
    expect(isSafeProjectDir(path.dirname(nexusRoot), nexusRoot)).toBe(false);
    expect(isSafeProjectDir(path.join(nexusRoot, 'projects', 'site'), nexusRoot)).toBe(true);
    if (process.env.SystemRoot) expect(isSafeProjectDir(path.join(process.env.SystemRoot, 'Temp'), nexusRoot)).toBe(false);
    const ok = fs.mkdtempSync(path.join(os.tmpdir(), 'proj-'));
    expect(isSafeProjectDir(ok, nexusRoot)).toBe(true);
  });
});
