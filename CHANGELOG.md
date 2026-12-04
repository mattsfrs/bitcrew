# Changelog

## [0.0.1] — 2026-12-03
### Adicionado
- Relatório de viabilidade técnica (Fase 0).
- Fundação corporativa: perfil, missão/visão/valores, organograma, handbook, políticas operacional, de desenvolvimento, qualidade, comunicação e conhecimento.
- Subagents `atlas`, `iris`, `orion`, `sentinel` e 12 skills `nexus-*`.
- `.claude/settings.json` com regras deny/ask e bypass de permissões desabilitado.
- Arquitetura, plano de implementação e integração com Claude Code (documentos de planejamento).

## [0.1.0] — 2026-12-03
### Adicionado
- Monorepo npm: `packages/shared`, `apps/server`, `apps/web`; `git init`.
- Servidor local (Fastify, 127.0.0.1): SQLite/Drizzle com migration e seed; gate de execução independente; aprovações vinculadas a tarefa/funcionário/projeto/escopo/jornada; limite diário de 4 h persistido; fila com concorrência ≤ 2; Event Bus persistido + SSE com replay; pausa, encerramento e parada de emergência; relatório de jornada determinístico; backup.
- Runtime: simulação determinística (banco separado) e adapter do Claude Code CLI (ainda não validado com execução real).
- UI: header operacional, sidebar de funcionários/projetos, painel de atividades, drawer de funcionário/tarefa, Kanban, Central de aprovações, diálogos de abertura, projeto, tarefa e configurações; avatares pixel art originais.
- 44 testes Vitest. Script de PoC `scripts/poc-runtime.mjs`.
### Alterado
- Adapter usa `--permission-mode manual` (o CLI 2.1.335 não aceita `default`).

## [0.1.1] — 2026-12-03
### Corrigido
- **Migrações do banco** agora rodam com chaves estrangeiras desligadas e conferência de integridade no final (`foreign_key_check`). Assim, reconstruir uma tabela não apaga comentários, dependências ou artefatos em cascata.
- **Segurança:** adapter passa `--tools` (disponibilidade exata) e `--strict-mcp-config`; a PoC mostrou que `--allowedTools` sozinho deixava ferramentas como CronCreate/RemoteTrigger/Artifact disponíveis.
### Adicionado
- Evento `usage.reported` com o `rate_limit_event` oficial do stream (formato ainda não mapeado).
- Resultados da PoC real em docs/CLAUDE_INTEGRATION.md.

## [0.2.0] — 2026-12-03
### Adicionado
- Vertical slice 3D (Fase 3): sala de Engenharia voxel com móveis originais, Orion articulado com animações procedurais dirigidas pelo status real, câmera isométrica ortográfica (rotação, zoom, pan, foco), pixel art por resolução interna, presets de qualidade/luz, cutaway de paredes, pathfinding A* com reservas de assento, balão de atividade e painel de prévia local rotulado (sem IA).
- Docs `OFFICE_3D_ENGINE.md` e `ASSET_LICENSES.md`; 6 testes de navegação.

## [0.3.0] — 2026-12-03
### Adicionado
- Escritório completo (Fase 4): 10 salas + corredor + jardim, ~50 novos modelos voxel originais (copa, banheiros, sala de reuniões, sala do CEO, recepção com totem da marca, lounge etc.).
- Os 4 funcionários com mesa própria; status “Em reunião” leva à sala de reuniões; passeio decorativo só em “Disponível”.
- Cutaway com 3 modos, navegação “Ir para”, nomes das salas, zoom de visão geral ajustado ao canvas, painel de prévia recolhível com escolha de funcionário.
- `apps/web/test/layout.test.ts` (5 testes).
### Alterado
- Mobília estática mesclada por sala (2 draw calls por sala).

## [0.4.0] — 2026-12-03
### Adicionado
- Guardião PreToolUse (`apps/server/hooks/guard.mjs`): escopo de ferramentas, caminhos do projeto, segredos, arquivos autorizados e comandos sensíveis; fail-closed; log por execução.
- Execuções passam `--agents`, `--settings` e `--append-system-prompt` gerados por execução (não dependem do `.claude/` do projeto).
- Evento `tool.denied`; uso oficial do plano no header a partir do `rate_limit_event` (nada estimado).
- Encerramento seguro de processos `claude` órfãos ao reiniciar o servidor.
- `scripts/poc-guard.ts` (validação real, exige autorização; `--dry-run` sem IA).
- Testes de cancelamento, concorrência, pausa, recuperação, guardião e arquivos de execução.
### Corrigido
- A UI agora ressincroniza estado e eventos a cada reconexão (antes ficava vazia se carregasse com o servidor reiniciando).

## [0.4.1] — 2026-12-03
### Validado
- Execução real autorizada (Haiku, 3 turnos): guardião PreToolUse roda no Windows e bloqueou `git commit`; `--tools` limitou a Read/Bash; `--agents`/`--append-system-prompt` aceitos.
### Corrigido
- Uso do plano lido de `rate_limit_info.unifiedWindows` (formato real), exibido como `5h X% · 7d Y%`.

## [0.5.0] — 2026-12-03
### Adicionado
- **Painel** com métricas reais do banco local (tarefas, execuções, tempo de jornada, aprovações, reuniões, tokens oficiais, estimativa de preço de lista rotulada, bloqueios do guardião, entregas). Sem fonte: "Informação indisponível".
- **Reuniões**: criação gera aprovação `meeting` com o total de execuções de IA; nada roda sem aprovação **e** início explícito do CEO; turnos sequenciais sem ferramentas; cancelamento, pausa, encerramento e reinício do servidor interrompem com registro parcial; ata determinística.
- **Base de conhecimento** (somente leitura de `company/` e `docs/`) e **Relatórios** (jornada, atas, status sob demanda — sem IA).
- Migration `0001` (tabelas `meetings`, `meeting_messages`); atalhos 4–7; 15 testes.
### Corrigido
- `/api/usage` agora devolve o último sinal oficial de uso em vez de um texto fixo.
- Relatório de jornada lista as reuniões da jornada.

## [0.6.0] — 2026-12-03
### Segurança
- Guardião bloqueia edição de `.claude/`, `.git/`, `.husky/`, `.vscode/` e `.mcp.json` (salvo se listados nominalmente no escopo) e exige `destructive_command` para código inline e escrita nesses arquivos via shell.
- Execuções passam `--setting-sources user`: hooks e regras do repositório-alvo não são carregados.
- Cadastro de projeto recusa raiz do disco, pasta do usuário, pastas do sistema e a própria Bitcrew.
### Corrigido
- SSE confirma a conexão mesmo sem eventos (antes a UI mostrava "Sem conexão" num banco novo).
- Grupos de seleção usam `fieldset`/`legend` (a legenda virava o nome do primeiro botão).
### Adicionado
- `@playwright/test` 1.65.2 (aprovado em D3), rodando no Edge instalado, sem baixar navegador; instância demo isolada em `workspace/e2e/`.
- 6 testes E2E, 4 visuais, 1 de performance; 7 testes HTTP/segurança; 2 do guardião (96 Vitest no total).
- Scripts `npm run check` e `npm run test:e2e`; TypeScript com `noUnused*`/`noImplicitReturns`.
- `docs/QUALITY_REPORT.md` (critérios §32, revisão de segurança, limitações).
### Não adotado
- ESLint: `typescript-eslint` não suporta TypeScript 7.

## [0.7.0] — 2026-12-03 — MVP aceito pelo CEO
### Adicionado
- `docs/INSTALL.md`, `docs/USER_GUIDE.md` (também visível em Conhecimento) e `docs/LIMITATIONS.md`; README como índice da documentação.
### Corrigido
- Configurações → Uso do plano mostra o último sinal oficial (5h/7d) em vez de sempre "indisponível".
- Botão *Conversar* não promete mais um recurso "da Fase 5": informa que a conversa direta não está implementada.
- Rótulo "Bitcrew · Fase 4" removido do escritório; títulos da base de conhecimento sem marcas de Markdown.

## [Não lançado]
### Adicionado
- **Integração com o Jira Cloud** (Configurações → Integrações):
  - **Consulta:** filtro JQL consultado em intervalo configurável, só com a empresa aberta (para ao pausar, encerrar ou na emergência).
  - **Tarefas:** regras label/componente/tipo → funcionário; cada issue vira uma tarefa **proposta** uma única vez (`jira_links`).
  - **Sem regra correspondente:** a tarefa nasce sem responsável e o CEO escolhe (`POST /api/tasks/:id/assign`).
  - **Retorno ao Jira:** comentários e mudança de status opcionais e desligados por padrão, com fila e novas tentativas.
  - **Erros:** viram eventos, com espera crescente entre tentativas e status na tela.
  - **Token:** criptografado com DPAPI do Windows, nunca retornado nem registrado; tokens `ATATT…` são mascarados nos eventos.
  - **Texto externo:** a descrição da issue chega marcada como dado de terceiros, com selo na aprovação.
  - **Modo demonstração:** issues fictícias, sem nenhuma chamada ao Jira.
  - **Testes:** 15 testes Vitest e 1 E2E. Guia em `docs/INTEGRATION_JIRA.md`.
- **Até 7 agentes simultâneos:** o CEO escolhe de 1 a 7 ao abrir a empresa (padrão 2; aviso acima de 3).
- **Novo nome: Bitcrew — AI Software House** (antes NEXUS HQ): interface, logo "B" no cabeçalho e no totem da recepção, documentação, agentes e skills. Nomes internos (pacotes `@nexus/*`, variáveis `NEXUS_*`, banco `data/nexus.db`, skills `nexus-*`) foram mantidos para não perder dados nem quebrar integrações.
- **Licença:** PolyForm Noncommercial 1.0.0 (`LICENSE`) e `THIRD_PARTY_NOTICES.md`.
- **Apoio:** link "Buy me a coffee" (buymeacoffee.com/bitcrew) no README; avatar pixel art da marca.
- **Três novos funcionários:** Nova (Head de Marketing, departamento Marketing), Lyra (Designer Gráfica, Design e Experiência) e Hermes (Head de Negócios, departamento Negócios): definições em `.claude/agents/`, skills `nexus-marketing`, `nexus-brand-design`, `nexus-business-analysis`, personagens originais (cabelos coque, longo e cacheado; suéter), mesas na Recepção, no Design e no Produto. Sem Bash, sem rede; nunca publicam nem enviam nada.
- **Figma na Iris:** ferramenta `Figma` (MCP remoto oficial) — leitura por padrão; escrita só com `external_service` aprovado; `--mcp-config` por execução apenas quando aprovada; regra repetida no guardião. Skill `nexus-figma`. Ainda sem execução real.
- **Criar tarefas a partir de prompt** (Tarefas): formato estruturado interpretado sem IA, com prévia e erros por linha, criando várias tarefas de uma vez (rascunho ou direto para aprovação); ou prompt livre planejado pelo Atlas em 1 execução de IA aprovada pelo CEO, sem ferramentas, gerando tarefas propostas que ainda exigem aprovação. Rotas `/api/tasks/bulk` e `/api/plans`; 7 testes de serviço e 2 E2E.
- **Gerenciar projetos** (ícone ao lado de *Projetos*): arquivar/desarquivar (revoga aprovações pendentes, cancela reuniões e planejamentos pendentes, tira o projeto da jornada; bloqueia novo trabalho) e excluir definitivamente com confirmação pelo nome — só sem execuções de IA; a pasta no disco nunca é apagada e a auditoria é mantida.
- Sala de reuniões com 8 lugares (mesa maior, TV e quadro nas paredes norte/sul).
- 2 testes (Figma no adapter e no guardião); 110 Vitest e 15 Playwright no total.
### Corrigido
- **Novo projeto:** o formulário agora começa limpo a cada abertura (antes mantinha os dados do projeto anterior); erros aparecem dentro do formulário, com o motivo exato; caminhos colados com aspas ("Copiar como caminho") ou barra final são aceitos; opção "Criar a pasta se ela ainda não existir".
### Alterado
- O seed sincroniza a allowlist de ferramentas e as skills dos funcionários já existentes no banco.
- Novo projeto inclui todos os funcionários por padrão.
### Alterado
- Cores de departamento e paletas dos personagens movidas para `packages/shared/src/cast.ts` (o seed do servidor importa de lá; valores inalterados).
- Tokens de design do app extraídos para `apps/web/src/tokens.css`.
