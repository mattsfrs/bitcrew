# Padrões de Qualidade

## Definition of Done (toda tarefa)
- Critérios de aceitação atendidos e verificados individualmente.
- Nenhuma alteração fora do escopo aprovado.
- Testes relevantes executados (ou explicitamente declarados como não executados, com motivo).
- Lint/typecheck sem erros novos.
- Sem segredos, logs de debug ou código morto introduzidos.
- Resumo da entrega com arquivos alterados e riscos conhecidos.

## Código
TypeScript estrito · funções pequenas e nomeadas pelo domínio · validação de entrada com Zod nas fronteiras · erros tratados explicitamente · sem dependências novas sem aprovação.

## Design
WCAG 2.2 AA · contraste mínimo 4.5:1 para texto · foco visível · navegação por teclado · densidade alta e hierarquia clara · sem excesso de cards, gradientes decorativos ou padrões genéricos de "UI gerada por IA".

## Severidade de achados (Sentinel)
`critical` bloqueia entrega · `high` bloqueia salvo aceite explícito do CEO · `medium` corrigir ou registrar · `low`/`nit` opcional.
