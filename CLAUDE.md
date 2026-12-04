# Bitcrew — instruções para Claude Code

Este repositório é a plataforma **Bitcrew — AI Software House**: escritório virtual 3D isométrico (pixel art) + gestão corporativa + orquestração de agentes Claude Code sob controle absoluto do CEO humano.

## Regras inegociáveis
- Nenhuma IA roda automaticamente: empresa inicia **fechada**; toda execução passa pelo gate do servidor (ver `company/OPERATING_POLICY.md`).
- Nunca apresentar simulação como real; nunca inventar métricas de uso (exibir "Informação indisponível").
- Sem API paga, sem Agent SDK com login claude.ai, sem extração de credenciais. Runtime = CLI oficial `claude -p` (ver `docs/CLAUDE_INTEGRATION.md`).
- Ações sensíveis (dependências, exclusões, BD, rede, credenciais, commit/push/merge/deploy, custos) exigem aprovação do CEO.
- Documentação descreve apenas o que existe; planejado é marcado como planejado.

## Mapa
- `company/` — identidade, políticas e base de conhecimento da empresa.
- `.claude/agents/` — funcionários (atlas, iris, lyra, orion, sentinel, nova, hermes). `.claude/skills/nexus-*` — skills sob demanda.
- `docs/` — especificações técnicas (`PHASE0_FEASIBILITY.md`, `ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`, …).
- `apps/` (planejado) — `web` (Vite/React/R3F) e `server` (Fastify/SQLite).
- `projects/` — projetos cadastrados pelo CEO. `workspace/` — artefatos de execução.

## Convenções
TypeScript estrito · npm · código e identificadores em inglês, UI e docs em pt-BR · Zod nas fronteiras · servidor escuta só em 127.0.0.1.
