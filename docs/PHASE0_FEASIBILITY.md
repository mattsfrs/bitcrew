# Fase 0 — Validação Técnica (Bitcrew)

> Data: 2026-12-03 · Status: **concluída, aguardando decisões do CEO** (ver §7)
> Este documento descreve apenas o que foi verificado. Nada aqui é marcado como implementado sem estar.

## 1. Ambiente inspecionado

| Item | Resultado | Observação |
|---|---|---|
| Sistema operacional | Windows 10 Home 10.0.19045 | O briefing cita Windows 11; tudo será compatível com ambos. |
| Node.js / npm | v24.21.0 / 11.19.0 | Atende requisito (Node 22+). |
| pnpm | não instalado | Usaremos npm (sem nova instalação global). |
| Git | 2.56.1 (Git for Windows + Git Bash) | OK. |
| Python | não disponível | Não é necessário. |
| GPU | NVIDIA GeForce 940MX + Intel HD 620 | **GPU de entrada (2016).** Ver risco R1. |
| RAM | 8 GB | Limita processos simultâneos (app + 2 agentes + browser). |
| **Claude Code CLI (`claude`)** | **não instalado no PATH** | Existe apenas o Claude Desktop. O runtime interno do Desktop não é exposto para uso programático por outros apps. Ver decisão D1. |
| Workspace | vazio | Nenhum arquivo preexistente a preservar. Não é repositório git. |
| Imagem de referência CodeTown | **não encontrada** | O briefing menciona uma imagem anexada, mas ela não chegou nesta sessão nem existe no workspace. Ver D4. |

## 2. Documentação oficial consultada (code.claude.com/docs, 2026-12-03)

Páginas lidas: headless, cli-reference, hooks, sub-agents, skills, settings, settings-reference, iam, costs, setup, statusline, model-config, agent-sdk/overview.

### 2.1 Matriz de recursos

| Recurso | Disponível com Claude Pro? | Como a Bitcrew usará |
|---|---|---|
| CLI headless `claude -p` | **Sim**, usa o login da assinatura (somente `--bare` exige API key). | Mecanismo principal de execução: o backend local inicia `claude -p` como processo filho, por tarefa aprovada. |
| `--output-format stream-json --verbose` | Sim | Fonte de eventos em tempo real (mensagens, tool_use, resultado final). |
| `--agent <nome>` / `--agents` | Sim | Cada funcionário = um subagent em `.claude/agents/`. |
| `--allowedTools`, `--disallowedTools`, `--permission-mode`, `--permission-prompts none` | Sim | Escopo aprovado → traduzido em flags. Qualquer ação fora do escopo é **negada**, nunca auto-aprovada. |
| `--max-turns`, `--model`, `--append-system-prompt`, `--json-schema` | Sim | Limite de iterações, escolha de modelo, saída estruturada para propostas do Atlas. |
| `--session-id` / `--resume` | Sim | Rastreamento e retomada de sessões. |
| Subagents (`.claude/agents/*.md`) | Sim | Frontmatter: name, description, tools, disallowedTools, model, permissionMode, maxTurns, skills, hooks, memory, effort, isolation, color… |
| Skills (`.claude/skills/<n>/SKILL.md`) | Sim | Carregamento sob demanda (só a descrição fica no contexto). |
| Hooks (34 eventos, tipos command/http/…) | Sim | `PreToolUse` como **segunda barreira** de segurança (exit 2 = bloqueio); `PostToolUse`, `SubagentStart/Stop`, `Stop`, `SessionEnd` alimentam o Event Bus. |
| Settings `permissions` allow/ask/deny | Sim | Deny-list global no projeto; `disableBypassPermissionsMode: "disable"`. |
| MCP | Sim | **Não usado no MVP** (nenhuma integração externa sem aprovação). |
| Agent SDK | Tecnicamente sim, mas… | Política oficial: *"Anthropic does not allow third party developers to offer claude.ai login or rate limits for their products, including agents built on the Claude Agent SDK."* → **Não usaremos o SDK com login Pro.** Para uso pessoal, o caminho documentado e seguro é invocar o próprio CLI oficial. Se a Bitcrew for comercializada, a camada de runtime deverá exigir API key do cliente (adapter separado, desabilitado por padrão). |
| Uso/limites do plano | **Parcial** | Único campo oficial legível por máquina: `rate_limits.five_hour` / `seven_day` (`used_percentage`, `resets_at`) no JSON do **statusline** — só para Pro/Max/Ultra e só após a primeira resposta. `/usage` é apenas interativo. `total_cost_usd` do stream-json é **estimativa de preço de lista**, não cobrança — será exibida como "estimativa", nunca como gasto real. |
| Cancelamento | Sim (controle de processo) | Processos iniciados pela app: SIGTERM/`taskkill /T` na árvore do processo filho. Sessões externas: **apenas monitoradas, nunca prometemos interrompê-las.** |
| Comunicação entre agentes | Indireta | Não há canal oficial agente↔agente em `-p`. Comunicação será **estruturada via backend** (artefatos Markdown/JSON da tarefa anterior entram no prompt da próxima, após aprovação do CEO). Reuniões = execuções sequenciais com limite de interações. |

### 2.2 Prova de conceito

A PoC executável (spawn de `claude -p --output-format stream-json`, parse de eventos, cancelamento) **não pôde ser rodada**: o CLI não está instalado. Instalá-lo é uma decisão sensível (D1). Assim que aprovado, a PoC será `scripts/poc-runtime.mjs` e consumirá **uma única execução curta com Haiku** (`--max-turns 1`, prompt trivial), mediante sua autorização explícita no momento.

## 3. Arquitetura de integração escolhida

```
CEO (UI) ──aprova──► Approval Engine (servidor) ──► Execution Gate (verificação independente)
                                                         │ empresa aberta? jornada válida? tarefa aprovada?
                                                         │ escopo? concorrência < 2? runtime conectado?
                                                         ▼
                                          Process Manager ── spawn ──► claude -p --agent orion
                                                         ▲               --output-format stream-json --verbose
                                                         │               --allowedTools <escopo aprovado>
                                stdout stream-json ──────┘               --permission-prompts none
                                hooks (PreToolUse/PostToolUse) ─HTTP 127.0.0.1─► Event Bus ► SQLite ► SSE ► UI/3D
```

Três modos de runtime, sempre identificados na UI: **Controlado** (spawn pela app), **Externo monitorado** (sessões que você abre manualmente, via hooks; somente leitura) e **Simulação** (fixtures determinísticas, zero IA, faixa "SIMULAÇÃO" permanente, tabelas separadas).

## 4. Riscos

| ID | Risco | Mitigação |
|---|---|---|
| R1 | GeForce 940MX não sustenta 60 FPS com sombras dinâmicas + pós-processamento em 1080p. | Renderização em resolução interna baixa (o próprio pixel art favorece: ~480p upscale nearest), sombras baked/estáticas no preset Médio, instancing, `frameloop="demand"` quando ocioso, preset padrão **Média**. Meta realista: 60 FPS em Baixa/Média, 30+ em Alta neste equipamento. |
| R2 | 8 GB RAM com 2 processos `claude` + navegador + app. | Limite de 2 agentes simultâneos (já previsto); monitorar memória; sugerir 1 no preset "economia". |
| R3 | Limites do Pro podem acabar no meio de uma jornada. | Detectar erro de rate limit no stream → `usage.limit_detected` → bloqueia fila, salva checkpoint. Jornada de 4h não garante disponibilidade. |
| R4 | Mudanças de flags/formatos do CLI entre versões. | Adapter isolado com testes de contrato; versão mínima registrada; detecção no onboarding. |
| R5 | Prompt injection via arquivos dos projetos. | Políticas da empresa no system prompt têm precedência; deny-list nativa; hook PreToolUse; diretórios restritos ao projeto aprovado. |
| R6 | Escopo enorme (24 docs, 30+ tabelas, 10 ambientes 3D). | Entrega por fases com vertical slice 3D aprovado antes de expandir (Fase 3). |
| R7 | Qualidade artística de modelos procedurais. | Biblioteca voxel própria (licença 100% original), direção de arte validada no vertical slice. |

## 5. Limitações confirmadas (não serão contornadas)

1. Sem leitura oficial do saldo do Pro fora do statusline → onde indisponível, a UI mostra **"Informação indisponível"** + registro manual opcional rotulado como manual.
2. `total_cost_usd` não é cobrança real para assinantes → rotulado "estimativa de referência".
3. Não é possível interromper sessões que a app não iniciou.
4. Sem uso do Agent SDK com login claude.ai; API desabilitada por padrão.
5. Nenhuma extração de tokens/credenciais de sessão do Desktop ou do CLI.

## 6. Ajustes de stack propostos (vs. briefing)

| Briefing | Proposta | Motivo |
|---|---|---|
| Next.js | **Vite + React SPA** + **servidor Node (Fastify)** separado | A app precisa de processos filhos de longa duração, SSE e um gate de execução sempre ativo; um servidor Node dedicado é mais simples e robusto que API routes do Next. Sem SSR necessário (app local). |
| WebSocket ou SSE | **SSE** (servidor→UI) + REST (UI→servidor) | Unidirecional basta; reconexão com `Last-Event-ID` nativa = deduplicação/recuperação. |
| SQLite + Drizzle | Mantido (`better-sqlite3`) | Local-first, migrations, sem infraestrutura. |
| R3F + Drei + Zustand | Mantido | Adequado; assets voxel gerados em código (sem GLB de terceiros no MVP). |
| shadcn/ui + Tailwind | Mantido | Com tokens do Design System NEXUS. |

## 6b. Atualização após aprovação (2026-12-03)
D1–D5 aprovadas. CLI instalado pelo CEO (2.1.335, login claude.ai). `git init` feito. Stack Vite+Fastify adotada. Imagem CodeTown ainda não fornecida (`docs/reference/`). PoC real pendente de autorização pontual.

## 7. Decisões (aprovadas em 2026-12-03)

- **D1 — Instalar o Claude Code CLI** (instalador nativo oficial: `irm https://claude.ai/install.ps1 | iex`, sem admin) e fazer login com sua conta Pro. Recomendo que **você** execute o comando e o login. Sem isso, só o modo Simulação funciona.
- **D2 — Stack**: aprovar Vite+React+Fastify no lugar de Next.js (§6).
- **D3 — Dependências npm** da Fase 2/3 (lista em `IMPLEMENTATION_PLAN.md` §Dependências).
- **D4 — Imagem CodeTown**: coloque-a em `docs/reference/` para eu analisar a composição.
- **D5 — `git init`** neste diretório (versionamento local, sem remoto).
