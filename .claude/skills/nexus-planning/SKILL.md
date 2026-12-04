---
name: nexus-planning
description: Quebra de objetivos em tarefas propostas para aprovação do CEO, com dependências, responsáveis e critérios de aceitação. Use quando Atlas planejar uma solicitação.
user-invocable: false
---
# Planejamento
- Tarefas pequenas (S/M); divida L em partes independentes quando possível.
- Um responsável por tarefa: `iris` (design), `orion` (engenharia), `sentinel` (revisão/testes).
- Toda tarefa de código tem uma tarefa de revisão do Sentinel dependente dela.
- Declare `sensitive_actions` (dependências, exclusões, BD, rede, credenciais, commit/push/merge/deploy, custos) — cada uma exige aprovação específica.
- `tools_required` mínimo. `suggested_model`: haiku p/ tarefas mecânicas, sonnet padrão, opus só se justificar.
- Ordene por dependência; marque o caminho crítico.
- Limite: no máximo 8 tarefas por plano; acima disso proponha fases.
