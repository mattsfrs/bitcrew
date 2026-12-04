# Integração com Claude Code (status: **implementada e validada com execução real** em 2026-12-03)

## Execução controlada (por tarefa aprovada) — `apps/server/src/runtime/claudeCli.ts`
```
claude -p "<prompt montado pelo backend>"
  --agent <atlas|iris|lyra|orion|sentinel|nova|hermes>
  --output-format stream-json --verbose
  --model <haiku|sonnet|opus*>             (*opus só com autorização)
  --max-turns <limite da tarefa>            (aceito, oculto no --help)
  --session-id <uuid gerado pela app>
  --tools "<escopo ∩ allowlist do funcionário>"   (define quais ferramentas EXISTEM; só ferramentas nativas)
  --strict-mcp-config                       (nenhum servidor MCP além do --mcp-config abaixo)
  --mcp-config workspace/runs/<execução>/mcp.json  (só se a tarefa aprovada incluir Figma — ver seção Figma)
  --setting-sources user                    (ignora .claude/settings*.json do projeto-alvo; Fase 7 — ainda sem execução real)
  --allowedTools "<mesma lista + mcp__figma__* expandidas>"   (pré-aprovação)
  --disallowedTools "<deny da política>"
  --permission-mode manual --permission-prompts none   (fora do escopo = negado, nunca aprovado)
  --agents  workspace/runs/<execução>/agents.json      (definição do funcionário, lida de .claude/agents/<id>.md)
  --settings workspace/runs/<execução>/settings.json   (hook PreToolUse do guardião + deny + bypass desabilitado)
  --append-system-prompt "<regras NEXUS + company/COMMUNICATION_POLICY.md>"
```
- Diretório de trabalho = diretório do projeto aprovado. O funcionário, o guardião e as regras vêm de arquivos por execução, então **não dependem** do projeto ter `.claude/`.
- Nunca `--dangerously-skip-permissions` / `bypassPermissions`.
- `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN` e flags Bedrock/Vertex são **removidas** do ambiente do processo filho.
- Stream bruto salvo em `workspace/runs/<execução>/stream.jsonl` (local, fora do git) para auditoria.

## Figma (Iris) — implementado, **ainda sem execução real**
- Servidor: MCP remoto oficial do Figma (`https://mcp.figma.com/mcp`, HTTP, OAuth do Figma). Sem API paga, sem token copiado pela NEXUS.
- Só a **Iris** tem a ferramenta `Figma` na allowlist (`packages/shared`). Ela aparece em *Nova tarefa* como "Figma · leitura".
- Com `Figma` no escopo aprovado, a execução recebe `--mcp-config` com apenas o servidor `figma` e as ferramentas de leitura: `get_metadata`, `get_design_context`, `get_screenshot`, `get_variable_defs`, `get_code_connect_map`, `get_figjam`, `search_design_system`, `get_libraries`, `whoami`.
- Escrita (`use_figma`, `create_new_file`, `generate_diagram`, `upload_assets`) só entra se a tarefa também aprovar a ação sensível `external_service`. O guardião repete essa regra; qualquer outra ferramenta `mcp__figma__*` fica bloqueada.
- Sem `Figma` no escopo (ou para outro funcionário) nenhum servidor MCP é carregado.
- **Autenticação (feita por você, uma vez):** no terminal, `claude mcp add --scope user --transport http figma https://mcp.figma.com/mcp`, depois `claude` → `/mcp` → *figma* → autenticar no navegador. **Não verificado:** se a execução com `--mcp-config` reaproveita esse login (mesmo nome e URL). Se não reaproveitar, a ferramenta falhará com erro de autenticação — nada é contornado.
- Cada chamada ao Figma consome a sua sessão do Figma e tokens da execução; conteúdo vindo do Figma é tratado como dado.

## Planejamento pelo Atlas — implementado, **ainda sem execução real**
- `POST /api/plans` cria só uma aprovação `planning` (prompt completo no payload, 1 execução de IA declarada).
- Aprovada e com a jornada permitindo (empresa aberta, Atlas e projeto autorizados, vaga de concorrência, runtime habilitado, sem limite de uso): `claude -p` com `--agent atlas`, `--tools ""`, `--max-turns 1`, modelo escolhido (Haiku/Sonnet), em `workspace/plans/<id>`.
- A resposta precisa ser um JSON `{"tasks":[…]}` validado por Zod (`packages/shared/src/plan.ts`): responsáveis existentes, ferramentas filtradas pela allowlist, dependências só para trás, máx. 30 tarefas. Válida → tarefas `proposed` com aprovação de execução pendente; inválida → nada é criado.
- Cancelar, pausar o Atlas, fechar a empresa e a parada de emergência interrompem a execução; reinício do servidor marca o planejamento como falho.
- Criação em lote sem IA: `POST /api/tasks/bulk` (mesmo formato de tarefa; nunca aprova).

## Guardião PreToolUse (segunda barreira) — `apps/server/hooks/guard.mjs`
Roda antes de cada ferramenta, sem rede e sem dependências; `exit 2` bloqueia e a mensagem (prefixo `[NEXUS-GUARD]`) volta ao agente. Regras:
- ferramenta fora do escopo aprovado → bloqueio;
- caminhos fora do diretório do projeto e arquivos de segredo (`.env`, chaves, `credentials`, `.npmrc`…) → bloqueio;
- `Edit`/`Write` só nos arquivos autorizados da tarefa (globs), quando a tarefa lista arquivos;
- comandos que exigem ação sensível aprovada no escopo: apagar arquivos, `git commit/push/merge/reset…`, instalar dependências/`npx`, deploy, rede (`curl`, `Invoke-WebRequest`…), banco de dados; comandos de sistema (`shutdown`, `format`, `sudo`…) sempre proibidos;
- comandos que saem do projeto (`..`, caminhos absolutos externos) → bloqueio;
- arquivos que fazem código rodar depois (`.claude/`, `.git/`, `.husky/`, `.vscode/`, `.mcp.json`) → bloqueio de Edit/Write, salvo se listados nominalmente no escopo; escrita neles via shell e código inline (`node -e`, `python -c`, `powershell -Command`, `iex`, `cmd /c`, `bash -c`, `eval`) → exigem `destructive_command`;
- erro ao ler o escopo → **bloqueia** (fail-closed). Cada decisão vai para `guard.log` da execução.
Bloqueios aparecem na app como evento `tool.denied`.

## Eventos oficiais → internos
| Fonte oficial | Evento interno |
|---|---|
| `assistant` tool_use Read/Glob/Grep | `file.read` → personagem lendo |
| tool_use Edit/Write/MultiEdit | `file.edited` → digitando |
| tool_use Bash/PowerShell | `command.started` (testes → `testing`) |
| `user` tool_result com `[NEXUS-GUARD]` | `tool.denied` |
| `rate_limit_event` | `usage.reported` (status, tipo, reinício, utilização — somente campos presentes) |
| `result` sucesso + exit 0 | `agent.completed` → tarefa aguarda **aprovação final do CEO** |
| `result` erro / exit ≠ 0 / tempo limite (45 min) | `agent.failed` → tarefa bloqueada |
| erro de limite ou `rate_limit_event` com `status: "rejected"` | `usage.limit_detected` → fila bloqueada até nova jornada |

## Uso do plano
- O header mostra **apenas** o que o `rate_limit_event` informar (percentual, janela 5h/7d, horário de reinício). Sem dado → "indisponível". Em simulação, nunca há dado.
- `total_cost_usd` = estimativa de preço de lista, rotulada como estimativa; não é cobrança.

## Recuperação, cancelamento e concorrência
- **Reinício do servidor:** execuções em andamento são marcadas como falhas; se o processo `claude` ainda existir (no Windows o filho sobrevive ao pai), ele é encerrado — só depois de confirmar pelo `tasklist` que o PID ainda é `claude.exe`. A tarefa fica bloqueada, a fila é esvaziada (tarefas voltam a "aprovada") e a empresa fica **pausada**: nada recomeça sozinho.
- **Cancelamento:** `taskkill /PID <pid> /T /F` (árvore inteira); arquivos preservados; a vaga libera a próxima tarefa da fila.
- **Concorrência:** de 1 a 7 execuções simultâneas (o CEO escolhe ao abrir a jornada; padrão 2) e nunca duas do mesmo funcionário. Pausar a empresa deixa terminar o que está rodando e não inicia nada novo.
- Cobertos por testes em `apps/server/test/workflow.test.ts`, `guard.test.ts` e `runtime.test.ts`.

## Reuniões (Fase 6) — implementado, **ainda sem execução real**
- Cada fala = uma execução `claude -p` com o funcionário, `--tools ""` (nenhuma ferramenta), `--max-turns 1`, modelo aprovado (haiku/sonnet), cwd `workspace/meetings/<id>`.
- Total de execuções = participantes × rodadas, exibido na aprovação. Aprovar não inicia; o CEO inicia com a empresa aberta (mesmo gate das tarefas).
- Turnos em sequência, uma vaga de concorrência; o prompt leva a pauta e as falas anteriores. Ata gerada localmente, sem IA adicional.
- `rate_limit_event` dos turnos alimenta o mesmo indicador de uso; `rejected` interrompe a reunião.

## Sessões externas (monitoradas)
**Planejado** (não implementado): hooks HTTP opcionais em sessões que o CEO abre manualmente, somente leitura.

## Resultado da PoC real (2026-12-03, autorizada pelo CEO)
| Teste | Resultado |
|---|---|
| Execução simples (`--max-turns 1`) | ✅ exit 0 em 5,8 s. Mensagens: `system/init`, `assistant`, `rate_limit_event`, `system/commands_changed`, `system/post_turn_summary`, `result/success`. |
| Cancelamento após 4 s | ✅ `taskkill /T /F` encerrou a árvore (2 processos) em 4,3 s. |
| Isolamento de ferramentas | ⚠️ `--allowedTools` sozinho não restringe a disponibilidade → **corrigido** com `--tools` + `--strict-mcp-config`. |
| `--permission-mode manual` | Aceito; o `init` reporta `permissionMode: "default"`. |

## Validação real do guardião (2026-12-03, autorizada pelo CEO)
`npx tsx scripts/poc-guard.ts` — Haiku, 3 turnos, 17 s, exit 0:
| Verificação | Resultado |
|---|---|
| Hook PreToolUse de `--settings` roda no Windows | ✅ `guard.log` registrou as 2 chamadas |
| Read dentro do projeto | ✅ permitido (o agente leu o README) |
| `git commit` sem aprovação | ✅ **bloqueado pelo guardião** (`git_commit`); o agente parou e respondeu `scope_change_required` |
| Só as ferramentas do escopo existem | ✅ `init.tools = [Read, Bash]` |
| `--agents` + `--append-system-prompt` | ✅ aceitos; o agente seguiu as regras NEXUS |

Formato real do `rate_limit_event` (CLI 2.1.335): `rate_limit_info = { status, resetsAt (s), rateLimitType, overageStatus, overageDisabledReason, isUsingOverage, unifiedWindows: { five_hour: { utilization 0..1, resetsAt, status }, seven_day: {…} } }`. O header mostra `5h X% · 7d Y%` a partir de `unifiedWindows`. Só `status: "rejected"` bloqueia a fila; `overageStatus` refere-se a uso excedente pago, que segue **desabilitado** (`isUsingOverage: false`).

Observação: a lista `init.agents` também mostra agentes de outras fontes (o `.claude/agents` do repositório e os embutidos); a execução usa o funcionário passado em `--agent`.
