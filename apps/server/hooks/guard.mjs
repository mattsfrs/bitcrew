#!/usr/bin/env node
/**
 * Bitcrew — PreToolUse guard (second security barrier, after --tools/--disallowedTools).
 *
 * Claude Code runs this before every tool call of a platform-started execution and sends the call
 * as JSON on stdin. Exit 0 = allow; exit 2 = block (stderr is shown to the agent).
 * Usage: node guard.mjs <scope.json>
 * scope.json: { projectDir, allowedTools[], files[], sensitiveActions[], logFile }
 * No network, no dependencies, deterministic. Never grants anything the CLI flags did not already allow.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const MARK = '[NEXUS-GUARD]';

const SECRET_RE = /(^|[\\/])(\.env(\..*)?|id_rsa[^\\/]*|id_ed25519[^\\/]*|credentials(\.json)?|\.npmrc|\.git-credentials|.*\.pem|.*\.key|.*\.p12|.*\.pfx)$/i;

/** Bash/PowerShell patterns that always need a specific sensitive-action grant (or are never allowed). */
const COMMAND_RULES = [
  { re: /\b(rm|rmdir|del|erase|rd|Remove-Item|ri|shred|unlink)\b/i, needs: 'delete_files' },
  { re: /\bgit\s+push\b/i, needs: 'git_push' },
  { re: /\bgit\s+(merge|rebase|pull)\b/i, needs: 'git_merge' },
  { re: /\bgit\s+commit\b/i, needs: 'git_commit' },
  { re: /\bgit\s+(reset|clean|checkout|restore|stash|branch\s+-D|tag\s+-d)\b/i, needs: 'destructive_command' },
  { re: /\b(npm|pnpm|yarn|bun)\s+(i|install|add|uninstall|remove|update|upgrade|ci)\b|\bpip3?\s+install\b|\bnpx\b|\bpnpm\s+dlx\b/i, needs: 'install_dependencies' },
  { re: /\b(npm|pnpm|yarn)\s+publish\b|\bvercel\b|\bnetlify\b|\bfirebase\s+deploy\b|\bkubectl\b|\bterraform\b|\bdocker\s+push\b/i, needs: 'deploy' },
  { re: /\b(curl|wget|Invoke-WebRequest|Invoke-RestMethod|iwr|irm|ssh|scp|sftp|ftp|nc|ncat|telnet)\b/i, needs: 'network_access' },
  { re: /\b(sqlite3|psql|mysql|mongo|mongosh|redis-cli|prisma\s+(migrate|db)|drizzle-kit\s+(push|migrate))\b/i, needs: 'database_change' },
  { re: /\b(shutdown|format|diskpart|reg\s+(add|delete)|Set-ExecutionPolicy|chmod\s+-R|chown\s+-R|sudo|runas)\b/i, needs: null },
  // Inline code hides what will run from the rules above (review 2026-12-03): needs the destructive grant.
  { re: /\b(node|deno|bun)(\.exe)?\s+(-e|--eval|-p|--print)\b|\bpython[23]?(\.exe)?\s+-c\b|\b(powershell|pwsh)(\.exe)?\b.*\s-(e|ec|enc|encodedcommand|c|command)\b|\b(Invoke-Expression|iex)\b|\bcmd(\.exe)?\s+\/[ck]\b|\b(ba|z)?sh\s+-c\b|\beval\b/i, needs: 'destructive_command' },
  // Config that runs code later (hooks, agent settings, MCP servers) must not be changed through the shell.
  { re: /(^|[\s"'=/\\])(\.git[\\/]hooks|\.claude[\\/]|\.mcp\.json|\.husky[\\/])/i, needs: 'destructive_command' },
];

/** Files that make code run later (git hooks, Claude Code settings/agents/hooks, MCP servers). Editable only if listed by exact name. */
const PROTECTED_RE = /(^|\/)(\.git|\.claude|\.husky|\.vscode)(\/|$)|(^|\/)\.mcp\.json$/i;

function globToRegex(glob) {
  const g = glob.replace(/\\/g, '/').replace(/^\.\//, '');
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') { if (g[i + 1] === '*') { re += '.*'; i++; if (g[i + 1] === '/') i++; } else re += '[^/]*'; }
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}(/.*)?$`, 'i');
}

function inside(root, p) {
  const rel = path.relative(root, p);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

const FIGMA_READ = new Set(['get_metadata', 'get_design_context', 'get_screenshot', 'get_variable_defs', 'get_code_connect_map', 'get_figjam', 'search_design_system', 'get_libraries', 'whoami']);

/** Pure decision function (exported for tests). Returns null to allow, or a reason string to block. */
export function decide(call, scope) {
  const tool = String(call.tool_name ?? '');
  const input = call.tool_input ?? {};
  const root = path.resolve(scope.projectDir);
  const allowed = new Set(scope.allowedTools ?? []);
  const grants = new Set(scope.sensitiveActions ?? []);

  if (!allowed.has(tool)) return `Ferramenta ${tool} fora do escopo aprovado.`;
  // Figma (MCP remoto oficial): só leitura por padrão; qualquer outra ferramenta Figma exige external_service.
  if (tool.startsWith('mcp__figma__') && !FIGMA_READ.has(tool.slice(12)) && !grants.has('external_service')) {
    return 'Alteração no Figma exige aprovação específica do CEO (external_service).';
  }

  const target = input.file_path ?? input.notebook_path ?? (tool === 'Glob' || tool === 'Grep' ? input.path : undefined);
  if (target != null && String(target) !== '') {
    const abs = path.resolve(root, String(target));
    if (!inside(root, abs)) return `Caminho fora do projeto aprovado: ${path.basename(abs)}.`;
    if (SECRET_RE.test(abs)) return 'Acesso a arquivo de credenciais/segredos bloqueado.';
    const rel = path.relative(root, abs).replace(/\\/g, '/');
    if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(tool) && PROTECTED_RE.test(rel) && !(scope.files ?? []).includes(rel)) {
      return `Arquivo protegido (${rel}): altera configuração que executa código; só com o arquivo listado nominalmente no escopo.`;
    }
    if (['Edit', 'Write', 'MultiEdit'].includes(tool) && (scope.files ?? []).length) {
      if (!scope.files.some((f) => globToRegex(f).test(rel))) return `Arquivo ${rel} não está entre os arquivos autorizados da tarefa.`;
    }
  }
  if ((tool === 'Glob' || tool === 'Grep') && /(^|[\\/])\.\.([\\/]|$)/.test(String(input.pattern ?? ''))) return 'Padrão de busca sai do projeto.';

  if (tool === 'Bash' || tool === 'PowerShell') {
    const cmd = String(input.command ?? '');
    for (const rule of COMMAND_RULES) {
      if (!rule.re.test(cmd)) continue;
      if (!rule.needs) return 'Comando de sistema proibido.';
      if (!grants.has(rule.needs)) return `Comando exige aprovação específica do CEO (${rule.needs}).`;
    }
    if (/(^|[\s"'=/\\])\.\.([\\/]|$|\s)/.test(cmd)) return 'Comando sai do diretório do projeto.';
    const absPaths = cmd.match(/(?<![\w])[a-zA-Z]:[\\/][^\s"'|;&<>]*|(?<![\w.~-])\/(?:etc|usr|home|Users|tmp|var|root|[a-zA-Z])\/[^\s"'|;&<>]*/g) ?? [];
    for (const t of absPaths) {
      const p = /^\/[a-zA-Z]\//.test(t) ? t.replace(/^\/([a-zA-Z])\//, '$1:/') : t;
      if (!inside(root, path.resolve(p))) return 'Comando referencia caminhos fora do projeto aprovado.';
    }
    if (SECRET_RE.test(cmd.split(/\s+/).find((t) => SECRET_RE.test(t)) ?? '')) return 'Acesso a arquivo de credenciais/segredos bloqueado.';
  }
  return null;
}

async function main() {
  const scopeFile = process.argv[2];
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  let scope, call;
  try {
    scope = JSON.parse(fs.readFileSync(scopeFile, 'utf8'));
    call = JSON.parse(raw);
  } catch {
    process.stderr.write(`${MARK} Verificação de escopo indisponível; ação bloqueada por segurança.`);
    process.exit(2);
  }
  const reason = decide(call, scope);
  if (scope.logFile) {
    try {
      fs.appendFileSync(scope.logFile, JSON.stringify({ ts: Date.now(), tool: call.tool_name, allowed: !reason, reason }) + '\n');
    } catch { /* logging must never change the decision */ }
  }
  if (reason) {
    process.stderr.write(`${MARK} ${reason} Pare e informe "scope_change_required" se precisar disso.`);
    process.exit(2);
  }
  process.exit(0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main();
}
