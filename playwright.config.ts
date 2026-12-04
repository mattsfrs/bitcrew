import path from 'node:path';
import { defineConfig } from '@playwright/test';

/**
 * E2E against an ISOLATED demo instance (simulation runtime, no AI, own database under workspace/e2e/<run>).
 * Uses the Microsoft Edge already installed on Windows (channel 'msedge') — no browser download.
 * Ports 4327 (API) and 5183 (web) so the CEO's dev servers on 4317/5173 are untouched.
 */
const run = process.env.NEXUS_E2E_RUN ?? String(Date.now());
process.env.NEXUS_E2E_RUN = run; // stable across the config re-evaluation in workers
const dataDir = path.resolve('workspace', 'e2e', run);
const env = { NEXUS_MODE: 'demo', NEXUS_E2E_DATA_DIR: dataDir, NEXUS_PORT: '4327', NEXUS_WEB_PORT: '5183' };

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 1, // one shared server; keeps the low-end machine responsive
  reporter: [['list'], ['html', { open: 'never' }]],
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.02, animations: 'disabled' } },
  use: { baseURL: 'http://127.0.0.1:5183', channel: 'msedge', viewport: { width: 1440, height: 900 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' },
  webServer: [
    { command: 'npm run start -w @nexus/server', url: 'http://127.0.0.1:4327/api/health', env, reuseExistingServer: false, timeout: 60_000 },
    { command: 'npm run dev -w @nexus/web -- --bypass-lock', url: 'http://127.0.0.1:5183', env, reuseExistingServer: false, timeout: 60_000 },
  ],
});
