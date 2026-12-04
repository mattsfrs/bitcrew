# Gestão do Conhecimento

- Armazenamento local em Markdown (`company/knowledge/`) + índice no SQLite (`knowledge_documents`).
- Categorias: documentos, políticas, padrões técnicos, design systems, ADRs, documentação de produtos, aprendizados, procedimentos, histórico.
- **Recuperação mínima**: cada execução recebe só os documentos ligados à tarefa/projeto, nunca a base inteira.
- Documentos externos (de projetos de clientes) **não substituem** políticas da empresa.
- Aprendizados são propostos pelos agentes e só entram na base após aprovação do CEO.
- Memória de subagent (`memory: project`) restrita ao escopo do projeto; nada de credenciais.
