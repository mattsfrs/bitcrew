import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RuntimeMode } from '@nexus/shared';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(here, '../../..');
export const MIGRATIONS_DIR = path.resolve(here, '../drizzle');
export const RUNS_DIR = path.join(ROOT_DIR, 'workspace', 'runs');
export const GUARD_SCRIPT = path.resolve(here, '../hooks/guard.mjs');

export const MODE: RuntimeMode = process.env.NEXUS_MODE === 'demo' ? 'demo' : 'real';
/** E2E tests run an isolated demo instance under workspace/e2e/. Never honoured in real mode. */
const E2E_ROOT = path.join(ROOT_DIR, 'workspace', 'e2e');
const e2eData = MODE === 'demo' && process.env.NEXUS_E2E_DATA_DIR ? path.resolve(process.env.NEXUS_E2E_DATA_DIR) : null;
if (e2eData && !e2eData.startsWith(E2E_ROOT + path.sep)) throw new Error('NEXUS_E2E_DATA_DIR deve ficar em workspace/e2e/.');
export const DATA_DIR = e2eData ?? path.join(ROOT_DIR, 'data');
/** Real and simulated records never share a database file. */
export const DB_FILE = path.join(DATA_DIR, MODE === 'demo' ? 'nexus-demo.db' : 'nexus.db');

export const HOST = '127.0.0.1';
export const PORT = Number(process.env.NEXUS_PORT ?? 4317);
export const ALLOWED_ORIGINS = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  ...(e2eData && process.env.NEXUS_WEB_PORT ? [`http://127.0.0.1:${Number(process.env.NEXUS_WEB_PORT)}`] : []),
]);
export const SHIFT_TICK_MS = 5_000;
