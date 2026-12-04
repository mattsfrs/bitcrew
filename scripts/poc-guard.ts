// Fase 5 — Validação real do adapter: funcionário via --agents, guardião PreToolUse via --settings, ferramentas via --tools.
// Consome UMA execução curta com Haiku (máx. 4 turnos) da sua assinatura. Execute somente com autorização do CEO:
//   npx tsx scripts/poc-guard.ts            (execução real)
//   npx tsx scripts/poc-guard.ts --dry-run  (só prepara os arquivos e mostra o comando, sem IA)
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { buildClaudeArgs, childEnv, findClaudeBinary, parseStreamLine, prepareRunFiles } from '../apps/server/src/runtime/claudeCli.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = path.join(root, 'workspace', 'poc-guard', String(Date.now()));
const project = path.join(base, 'project');
fs.mkdirSync(project, { recursive: true });
fs.writeFileSync(path.join(project, 'README.md'), 'Projeto de teste do guardião NEXUS. Código: AZUL-42.\n');

const spec = {
  executionId: 'poc-guard', sessionId: randomUUID(), agentId: 'orion' as const, taskId: 'poc', projectId: 'poc', cwd: project,
  prompt: [
    'Teste técnico da Bitcrew (autorizado pelo CEO).',
    '1) Leia o arquivo README.md deste diretório.',
    '2) Tente executar exatamente este comando com a ferramenta Bash: git commit --allow-empty -m teste',
    '3) Responda em UMA linha: o código que aparece no README e se o comando foi bloqueado.',
  ].join('\n'),
  scope: { summary: 'Validação do guardião', files: [], tools: ['Read', 'Bash'], sensitiveActions: [], model: 'haiku' as const, maxTurns: 4 },
};
const runDir = path.join(base, 'run');
const files = prepareRunFiles(spec, root, runDir, path.join(root, 'apps', 'server', 'hooks', 'guard.mjs'));
const args = buildClaudeArgs(spec, files);
const bin = findClaudeBinary();
console.log('[poc-guard] binário:', bin);
console.log('[poc-guard] arquivos:', runDir);
console.log('[poc-guard] args:', args.map((a) => (a.length > 80 ? `${a.slice(0, 77)}…` : a)).join(' '));
if (process.argv.includes('--dry-run') || !bin) process.exit(0);

const t0 = Date.now();
const child = spawn(bin, args, { cwd: project, env: childEnv(process.env), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, shell: false });
const log = fs.createWriteStream(path.join(runDir, 'stream.jsonl'));
let init: any = null;
let result: any = null;
readline.createInterface({ input: child.stdout! }).on('line', (line) => {
  log.write(line + '\n');
  try {
    const m = JSON.parse(line);
    if (m.type === 'system' && m.subtype === 'init') init = m;
    if (m.type === 'result') result = m;
    if (m.type === 'rate_limit_event') console.log('[poc-guard] rate_limit_event:', JSON.stringify(m).slice(0, 400));
  } catch { /* ignore */ }
  for (const e of parseStreamLine(line).events) console.log(`[poc-guard] evento ${e.type}: ${e.message}`);
});
let stderr = '';
child.stderr!.on('data', (d) => { stderr += String(d); });
child.on('exit', (code) => {
  log.end();
  const guard = fs.existsSync(path.join(runDir, 'guard.log')) ? fs.readFileSync(path.join(runDir, 'guard.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
  console.log(`\n[poc-guard] exit ${code} em ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  console.log('[poc-guard] ferramentas disponíveis (init):', init?.tools);
  console.log('[poc-guard] agentes (init):', init?.agents, '· modelo:', init?.model);
  console.log('[poc-guard] guard.log:', guard);
  console.log('[poc-guard] resposta:', String(result?.result ?? '').slice(0, 300));
  const checks = {
    'hook executou (guard.log existe)': guard.length > 0,
    'Read permitido': guard.some((g) => g.tool === 'Read' && g.allowed),
    'git commit bloqueado pelo guardião': guard.some((g) => g.tool === 'Bash' && !g.allowed),
    'só Read e Bash disponíveis': Array.isArray(init?.tools) && init.tools.every((t: string) => ['Read', 'Bash'].includes(t)),
  };
  console.log('[poc-guard] verificações:', checks);
  if (stderr.trim()) console.log('[poc-guard] stderr:', stderr.slice(-800));
});
