# Política de Comunicação

- **Estruturada, não conversacional**: agentes se comunicam por artefatos da tarefa (Markdown/JSON) que o backend repassa à próxima etapa após aprovação. Não há conversa livre agente↔agente.
- **Reuniões**: somente autorizadas pelo CEO, com pauta, participantes e limite de interações. Produzem ata (resumo, decisões, divergências, recomendações, próximos passos, responsáveis).
- **Ao CEO**: objetivo, decisão necessária primeiro, opções com recomendação, sem jargão desnecessário.
- **Balões de atividade**: apenas eventos sanitizados (ex.: "Editando Dashboard.tsx"). Nunca raciocínio interno, segredos ou conteúdo de arquivos.
- **Idioma padrão**: português do Brasil; código e identificadores em inglês.

## Formato padrão de retorno de qualquer agente
```json
{ "status": "completed | blocked | failed | scope_change_required",
  "summary": "…", "artifacts": ["caminho"], "files_changed": ["caminho"],
  "tests": {"ran": true, "passed": 0, "failed": 0, "notes": "…"},
  "risks": ["…"], "next_steps": ["…"], "questions_for_ceo": ["…"] }
```
