---
name: nexus-development
description: Procedimento de implementação da Bitcrew (analisar, mudança mínima, testar, reportar). Use em tarefas aprovadas de código.
user-invocable: false
---
# Desenvolvimento
1. Leia o contexto: package.json, estrutura, convenções, testes existentes, arquivos do escopo.
2. Confirme que todos os arquivos que vai tocar estão no escopo aprovado. Se não, pare (`scope_change_required`).
3. Implemente a menor mudança correta; siga o estilo existente.
4. Rode typecheck/lint/testes relevantes já configurados.
5. Revise seu próprio diff: escopo, segredos, debug, código morto.
6. Reporte arquivos alterados e resultados reais.
Nunca: instalar dependências, apagar arquivos, alterar BD, usar rede, commit/push/merge sem aprovação específica.
