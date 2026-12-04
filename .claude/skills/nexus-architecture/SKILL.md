---
name: nexus-architecture
description: Diretrizes de arquitetura de software e registro de decisões (ADR) da Bitcrew. Use quando a tarefa aprovada exigir desenho de arquitetura ou decisão técnica.
user-invocable: false
---
# Arquitetura
1. Entenda o sistema existente antes de propor (estrutura, fluxos de dados, fronteiras).
2. Prefira o simples: local-first, sem infraestrutura paga ou distribuída desnecessária.
3. Fronteiras claras: UI · domínio · infraestrutura. Validação nas bordas.
4. Registre decisões como ADR em `company/knowledge/adrs/NNNN-titulo.md`: contexto, decisão, alternativas, consequências.
5. Liste riscos de segurança e performance de cada opção.
