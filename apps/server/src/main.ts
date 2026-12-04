import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { ALLOWED_ORIGINS, DATA_DIR, DB_FILE, GUARD_SCRIPT, HOST, MODE, PORT, ROOT_DIR, RUNS_DIR, SHIFT_TICK_MS } from './config.ts';
import { openDb } from './db/client.ts';
import { seed } from './db/seed.ts';
import { EventBus } from './services/events.ts';
import { Nexus } from './services/nexus.ts';
import { ClaudeCliRuntime } from './runtime/claudeCli.ts';
import { SimulationRuntime } from './runtime/simulation.ts';
import type { AgentRuntime } from './runtime/types.ts';
import { buildApp } from './http/app.ts';
import { JiraService } from './services/jira.ts';
import { JiraDemoClient, JiraHttpClient } from './services/jiraClient.ts';
import { defaultSecretBox, plainBox } from './services/secret.ts';

/** Local CEO credential: random token in data/ceo.token, read by the local web dev proxy. Never sent elsewhere. */
function loadCeoToken(): string {
  const file = path.join(DATA_DIR, 'ceo.token');
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(file)) fs.writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(file, 'utf8').trim();
}

const db = openDb(DB_FILE);
seed(db);
const bus = new EventBus(db, MODE === 'demo');
let nexus: Nexus;
const runtime: AgentRuntime = MODE === 'demo'
  ? new SimulationRuntime()
  : new ClaudeCliRuntime(() => nexus.setting<boolean>('runtime.enabled', false), { rootDir: ROOT_DIR, runsDir: RUNS_DIR, guardScript: GUARD_SCRIPT });
nexus = new Nexus({ db, bus, runtime, rootDir: ROOT_DIR, reportsDir: path.join(DATA_DIR, MODE === 'demo' ? 'reports-demo' : 'reports') });
nexus.recoverOnBoot();

// Jira: demo mode never touches the network (fake issues); real mode calls only the configured *.atlassian.net site.
const demoJira = new JiraDemoClient();
const jira = new JiraService({
  nexus,
  box: MODE === 'demo' ? plainBox : defaultSecretBox(),
  makeClient: (creds) => (MODE === 'demo' ? demoJira : new JiraHttpClient(creds)),
  simulated: MODE === 'demo',
});

const app = buildApp({
  nexus,
  ceoToken: loadCeoToken(),
  allowedOrigins: ALLOWED_ORIGINS,
  allowedHosts: new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]),
  mode: MODE,
  backupDir: path.join(DATA_DIR, 'backups'),
  jira,
});

setInterval(() => {
  void nexus.tick().catch((e) => console.error('[nexus] tick error', e));
  // Errors are recorded on the integration status; never logged with details (no secrets in logs).
  void jira.tick().catch(() => console.error('[nexus] jira tick error'));
}, SHIFT_TICK_MS).unref();

await app.listen({ host: HOST, port: PORT });
console.log(`[nexus] ${MODE === 'demo' ? 'SIMULAÇÃO' : 'real'} · http://${HOST}:${PORT} · db=${path.relative(ROOT_DIR, DB_FILE)} · runtime=${runtime.status().detail}`);

const shutdown = async () => {
  await app.close();
  db.$client.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
