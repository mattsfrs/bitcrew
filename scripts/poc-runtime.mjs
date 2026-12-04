// Fase 0 — Prova de conceito do runtime (consome UMA execução curta do Claude via sua assinatura).
// Execute somente com autorização do CEO:   node scripts/poc-runtime.mjs            (execução real, Haiku, 1 turno)
//                                           node scripts/poc-runtime.mjs --dry-run  (só mostra o comando, sem IA)
//                                           node scripts/poc-runtime.mjs --cancel   (inicia e cancela após 4 s)
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

const bin = process.env.NEXUS_CLAUDE_BIN ?? path.join(os.homedir(), '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude');
const args = [
  '-p', process.argv.includes('--cancel') ? 'Escreva os números de 1 a 300 por extenso, um por linha.' : 'Responda apenas com a palavra: PRONTO',
  '--output-format', 'stream-json', '--verbose',
  '--model', 'haiku', '--max-turns', '1',
  '--session-id', randomUUID(),
  '--tools', '', '--strict-mcp-config',
  '--allowedTools', '',
  '--disallowedTools', 'Bash,Edit,Write,WebFetch,WebSearch',
  '--permission-mode', 'manual', '--permission-prompts', 'none',
];
console.log('[poc] comando:', bin, args.map((a) => (a.includes(' ') ? JSON.stringify(a) : a)).join(' '));
if (process.argv.includes('--dry-run')) process.exit(0);

const env = { ...process.env };
delete env.ANTHROPIC_API_KEY; // garante uso da assinatura, nunca da API paga
delete env.ANTHROPIC_AUTH_TOKEN;

const t0 = Date.now();
const child = spawn(bin, args, { env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, shell: false, cwd: os.tmpdir() });
const types = new Map();
readline.createInterface({ input: child.stdout }).on('line', (line) => {
  try {
    const m = JSON.parse(line);
    const key = `${m.type}${m.subtype ? '/' + m.subtype : ''}`;
    types.set(key, (types.get(key) ?? 0) + 1);
    if (m.type === 'rate_limit_event' || m.type === 'system' && m.subtype === 'init') console.log(`[poc] ${key}:`, JSON.stringify(m.type === 'system' ? { model: m.model, permissionMode: m.permissionMode, tools: m.tools, agents: m.agents } : m).slice(0, 1500));
    if (m.type === 'result') {
      console.log('[poc] result:', { subtype: m.subtype, is_error: m.is_error, result: String(m.result).slice(0, 80), num_turns: m.num_turns,
        usage: m.usage && { input: m.usage.input_tokens, output: m.usage.output_tokens }, total_cost_usd_estimate: m.total_cost_usd, keys: Object.keys(m) });
    }
  } catch { console.log('[poc] linha não-JSON:', line.slice(0, 120)); }
});
let stderr = '';
child.stderr.on('data', (d) => (stderr += d));
if (process.argv.includes('--cancel')) {
  setTimeout(() => {
    console.log('[poc] cancelando árvore de processos…');
    if (process.platform === 'win32') spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'inherit' });
    else child.kill('SIGTERM');
  }, 4000);
}
child.on('exit', (code, signal) => {
  console.log('[poc] exit', { code, signal, ms: Date.now() - t0, messageTypes: Object.fromEntries(types) });
  if (stderr.trim()) console.log('[poc] stderr:', stderr.trim().slice(0, 800));
});
