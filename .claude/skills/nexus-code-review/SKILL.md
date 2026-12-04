---
name: nexus-code-review
description: Procedimento de code review do Sentinel (corretude, escopo, regressões, manutenibilidade). Use em tarefas aprovadas de revisão de código.
user-invocable: false
---
# Code Review
1. Obtenha o diff da tarefa (`git diff <base>...HEAD` ou arquivos listados) — somente leitura.
2. Verifique cada critério de aceitação com evidência (arquivo:linha ou saída de teste).
3. Procure: bugs de lógica, casos de borda, erros não tratados, condições de corrida, regressões, mudanças fora do escopo, testes ausentes.
4. Cada achado precisa de um cenário concreto de falha; sem cenário, não é achado (no máximo `nit`).
5. Veredito: `rejected` se houver `critical` ou critério de aceitação `fail`.
