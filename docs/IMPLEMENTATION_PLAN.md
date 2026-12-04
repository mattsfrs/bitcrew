# Plano de Implementação

| Fase | Entregáveis | Gate de saída |
|---|---|---|
| 0 Validação | Relatório ✅ · CLI 2.1.335 instalado e logado (claude.ai) ✅ · flags verificadas via `--help` ✅ · PoC real ✅ (execução + cancelamento; ver CLAUDE_INTEGRATION.md) | PoC: 1 execução Haiku curta com stream-json parseado e cancelamento testado |
| 1 Fundação corporativa | ✅ company/, agentes, skills, settings | Revisão do CEO |
| 2 Fundação técnica ✅ (parcial, ver abaixo) | Monorepo, server (Fastify/SQLite/Drizzle, migrations, seeds), Design System (tokens + componentes base), layout principal (header, sidebar, painel de eventos, drawer), CRUD de projetos/funcionários/tarefas, Approval Center, gate + testes | Testes do gate e aprovações verdes |
| 3 Vertical slice 3D | 1 sala (piso, paredes, mesa, cadeira, computador, luminária, planta), 1 personagem voxel (Orion), câmera iso, pixel pass, pathfinding, animações idle/andar/sentar/digitar, balão | **Aprovação visual do CEO** — sem expansão antes |
| 4 Escritório completo | Recepção, sala CEO, 4 departamentos, reuniões, copa, lounge, banheiros, área externa; 4 personagens; cutaway; presets | Revisão artística + FPS na 940MX |
| 5 Integração operacional | Runtime Adapter real, hooks, fila, jornada, cancelamento, estados reais → personagens | Testes de cancelamento/concorrência/recuperação |
| 6 Gestão | Dashboard, Kanban, base de conhecimento, relatórios determinísticos, reuniões, settings | — |
| 7 Qualidade | Vitest, Playwright, testes visuais/performance, revisão de segurança | Critérios §32 |
| 8 Entrega | USER_GUIDE, instalação, demo, limitações | Aceite do CEO |

## Estado da Fase 2 (2026-12-03)
Feito: monorepo npm (packages/shared, apps/server, apps/web) · SQLite + Drizzle (23 tabelas, migration 0000, seed idempotente) · gate de execução · aprovações vinculadas a escopo/jornada · jornada com limite diário persistido · fila com concorrência ≤ 2 · Event Bus persistido + SSE com replay · cancelamento/parada de emergência · relatório de encerramento determinístico · runtime de simulação (banco separado) · adapter do CLI (args, parser stream-json, kill de árvore) · UI: header, sidebar, painel de atividades, drawer, Kanban, Central de aprovações, diálogos (abrir empresa, projeto, tarefa, configurações) · 44 testes Vitest.
Pendente: tabelas de escritório/reuniões/conhecimento (Fases 4–6) · ESLint/Prettier/Playwright · onboarding · editar escopo pela UI (rota existe) · hooks HTTP do Claude Code (Fase 5) · login local com senha (hoje: token local + Host/Origin).

## Estado da Fase 3 (2026-12-03)
Feito: sala de Engenharia 8×8 com móveis voxel originais, área externa, Orion voxel articulado, câmera iso ortográfica com rotação/zoom/pan/foco, pixelização por resolução interna, presets de qualidade e de luz, cutaway de paredes, A* + reservas de assento, animações procedurais ligadas ao status real, balão, painel de prévia local rotulado · 6 testes de navegação.
Aprovado pelo CEO em 2026-12-03.

## Estado da Fase 4 (2026-12-03)
Feito: prédio 30×18 tiles com Produto, Design, Engenharia, Qualidade, Sala do CEO, Reuniões, Copa, Banheiros, Lounge, Recepção, corredor e jardim · 4 funcionários com mesa própria, assento na sala de reuniões e pontos de passeio · cutaway (recorte/altas/baixas) · “Ir para” sala · nomes das salas · zoom de visão geral ajustado ao canvas · prévia por funcionário ou todos · 5 testes de planta (rotas alcançáveis da entrada, móveis dentro das salas, regras de cutaway).
Aprovado pelo CEO em 2026-12-03. Pendente: medição de FPS na GeForce 940MX · salas/posições no banco · outline.

## Estado da Fase 5 (2026-12-03)
Feito: arquivos por execução (`--agents`, `--settings`, `--append-system-prompt`) · guardião PreToolUse (`apps/server/hooks/guard.mjs`, fail-closed) · evento `tool.denied` · `rate_limit_event` mapeado para o header (só dados oficiais; `rejected` bloqueia a fila) · stream bruto por execução em `workspace/runs/` · encerramento de processos órfãos no boot (PID verificado) · ressincronização da UI ao reconectar · testes de cancelamento, concorrência, pausa, recuperação e guardião (72 no total).
Validação real 2026-12-03: guardião bloqueou `git commit` no `claude` real; só Read/Bash disponíveis; `rate_limit_event` mapeado.
Pendente: sessões externas monitoradas (planejado).
Aprovado pelo CEO em 2026-12-03.

## Estado da Fase 6 (2026-12-03)
Feito: **Painel** (`GET /api/dashboard`, só agregados do banco; sem fonte = "Informação indisponível") · **Reuniões** (tabelas `meetings`/`meeting_messages`, migration `0001`; aprovação do tipo `meeting` mostra o número de execuções de IA; início explícito pelo CEO com o mesmo gate das tarefas; turnos sequenciais sem ferramentas, `--max-turns 1`, uma vaga de concorrência; participantes ficam ocupados; pausa/encerramento/limite interrompem antes do próximo turno; recuperação no boot; ata determinística em `data/reports*/meetings/`) · **Base de conhecimento** (somente leitura de `company/` e `docs/`, caminhos confinados) · **Relatórios** (jornada, atas e status sob demanda, sem IA) · renderizador Markdown seguro sem dependência nova · 15 testes novos (87 no total).
Pendente: reunião real (consome IA — só com autorização) · settings ampliados (hoje: diálogo de configurações da Fase 2) · edição da base de conhecimento pela UI (não prevista).
Aprovado pelo CEO em 2026-12-03.

## Estado da Fase 7 (2026-12-03)
Feito: revisão de segurança (7 correções: arquivos que executam código protegidos no guardião, código inline exige aprovação, `--setting-sources user`, pastas de projeto perigosas recusadas, travessia em documentos, SSE com banco vazio, rótulos de grupos acessíveis) · testes HTTP (token, Host, Origin, Zod, configurações, travessia) · TypeScript mais estrito como lint · Playwright no Edge instalado, instância demo isolada: 6 E2E + 4 visuais + 1 de performance (60 FPS headless) · build de produção · `docs/QUALITY_REPORT.md` com os critérios §32.
Não feito: ESLint (o `typescript-eslint` não suporta TypeScript 7) · Prettier (evitar reformatar tudo).
Pendente: FPS na 940MX pelo CEO · execução real com `--setting-sources user` e reunião real (exigem autorização).
Aprovado pelo CEO em 2026-12-03.

## Estado da Fase 8 (2026-12-03)
Feito: `docs/INSTALL.md` (requisitos, execução, dados, problemas comuns) · `docs/USER_GUIDE.md` (regras garantidas, roteiro de demonstração, operação real, escritório, reuniões, painel) · `docs/LIMITATIONS.md` · README reescrito como ponto de entrada · correções de textos desatualizados na UI (botão Conversar, uso do plano nas Configurações, rótulo "Fase 4" no escritório, títulos com Markdown na base de conhecimento).
Gate: **MVP aceito pelo CEO em 2026-12-03.**

## Dependências (aprovadas — D3)
**server**: fastify, @fastify/cors, better-sqlite3, drizzle-orm, drizzle-kit (dev), zod, nanoid, tsx (dev)
**web**: react, react-dom, vite, @vitejs/plugin-react, typescript, tailwindcss, @tailwindcss/vite, three, @react-three/fiber, @react-three/drei, zustand, lucide-react, clsx, tailwind-merge, @radix-ui/* (via shadcn), @fontsource/inter, @fontsource/jetbrains-mono, fonte pixel OFL (ex.: "Pixelify Sans" via @fontsource)
**qualidade**: vitest, @playwright/test, eslint, prettier, typescript-eslint
Todas com licença MIT/Apache/OFL; nenhuma com serviço pago.

## Uso de IA no desenvolvimento desta plataforma
Sessão principal implementa. Subagentes da empresa **não** são usados para construir a própria plataforma, salvo autorização pontual. Nenhum uso simultâneo dos 4 agentes.

## Retomada (se limites forem atingidos)
Estado registrado neste arquivo + CHANGELOG. Próximo passo sempre é a primeira linha ⏳ da tabela.
