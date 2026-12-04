---
name: nexus-design-system
description: Regras para criar ou estender Design Systems e design tokens na Bitcrew. Use quando a tarefa envolver tokens, componentes ou documentação de DS.
user-invocable: false
---
# Design System
- Tokens em camadas: primitivos (cores, espaçamento 4px, tipografia, raio) → semânticos (surface, text-secondary, accent, success…) → componentes.
- Todo componente documenta: anatomia, variantes, tamanhos, estados (default, hover, focus, active, disabled, loading, empty, error), acessibilidade, do/don't.
- Nomenclatura kebab-case, sem valores mágicos fora dos tokens.
- Mudanças em tokens existentes são decisões explícitas com impacto listado.
