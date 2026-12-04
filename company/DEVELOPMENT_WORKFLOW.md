# Workflow de Desenvolvimento

```
Solicitação do CEO → [aprovação: planejamento] → Atlas planeja → propostas de tarefas
→ [aprovação por tarefa] → fila → execução (Iris / Orion) → [aprovação: revisão] → Sentinel
→ correções propostas (novo ciclo de aprovação) → entrega → [aprovação final do CEO]
```

| Etapa | Responsável | Saída |
|---|---|---|
| 1 Solicitação | CEO | Objetivo |
| 2 Planejamento | Atlas | Escopo, requisitos, dependências, riscos, tarefas, critérios de aceitação (JSON estruturado) |
| 3 Aprovação | CEO | Aprovar / rejeitar / adiar / editar escopo / pedir alterações / aprovar com restrições |
| 4 Design | Iris | Specs, fluxos, tokens, componentes em Markdown |
| 5 Engenharia | Orion | Código no branch/worktree da tarefa + resumo |
| 6 Qualidade | Sentinel | Relatório de revisão com veredito |
| 7 Correções | Atlas propõe | Novas tarefas (exigem aprovação) |
| 8 Entrega | Plataforma | Resumo, arquivos, diff, testes, problemas, riscos |
| 9 Aprovação final | CEO | Aceite ou rejeição |

Regras Git: um branch (ou worktree) por tarefa de código (`nexus/<task-id>`); nunca push/merge/deploy sem aprovação; nunca descartar alterações do usuário; limite de 2 ciclos de correção por tarefa antes de escalar ao CEO.
