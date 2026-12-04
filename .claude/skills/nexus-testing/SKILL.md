---
name: nexus-testing
description: Estratégia de testes da Bitcrew (unitário, integração, e2e, regressão) e regras de reporte honesto. Use quando a tarefa aprovada envolver escrever ou executar testes.
user-invocable: false
---
# Testes
- Use somente os runners já configurados no projeto (ex.: Vitest, Playwright). Não instale nada.
- Priorize: regras de aprovação/gate, cancelamento, concorrência, validação de entrada, regressões do bug corrigido.
- Testes determinísticos: sem rede, relógio injetável, fixtures fixas.
- Reporte comandos executados e contagem real de passou/falhou. Teste não executado = `not_verified` com motivo.
