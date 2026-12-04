# Limitações conhecidas — Bitcrew (2026-12-03)

Lista honesta do que **não** existe ou **não** foi verificado. Detalhes técnicos em `docs/QUALITY_REPORT.md`.

## Não verificado com execução real
- **Reunião real**: só testada com runtime falso e em demonstração. A primeira reunião real consome IA e precisa da sua autorização.
- **`--setting-sources user`** (ignora configurações do projeto-alvo): aceita pelo `--help` do CLI 2.1.335, ainda não usada numa execução real.
- **Figma (Iris)**: nenhuma execução real ainda. Não verificado se a execução reaproveita o login do Figma feito com `claude mcp add`/`/mcp`; os nomes das ferramentas do MCP do Figma podem mudar.
- **Nova, Lyra e Hermes** (contratados em 2026-12-03): ainda sem nenhuma tarefa real executada. Não têm acesso à internet: pesquisa de mercado depende de arquivos que você fornecer.
- **Planejamento pelo Atlas**: testado só com runtime falso e em demonstração; a primeira execução real precisa da sua autorização. A qualidade da divisão em tarefas depende do modelo.
- **Uso do plano**: o formato do `rate_limit_event` foi observado numa única execução (CLI 2.1.335). Uma versão futura do CLI pode mudá-lo; nesse caso o cabeçalho mostrará "indisponível", nunca um valor inventado.
- **FPS na GeForce 940MX em tela cheia**: não medido por você. Medições: 60 FPS no Intel HD 620 (painel do app) e no Edge headless.

## Não implementado
- Conversa direta com um funcionário (botão *Conversar* desabilitado). Use tarefas ou reuniões.
- Sessões externas monitoradas (hooks em sessões do Claude Code abertas por você): **planejado**.
- Edição de escopo pela interface: a rota existe; a tela não (vale também para tarefas criadas a partir de prompt: ajuste as ferramentas no prompt estruturado antes de criar).
- Edição da base de conhecimento pela interface (é feita nos arquivos).
- Salas e posições do escritório no banco (estão no código). Contorno (outline) dos modelos 3D.
- Login com senha: a proteção é o token local + Host/Origin; qualquer processo do **mesmo usuário Windows** pode usar a API pela porta 5173.
- Instalador ou executável: a aplicação roda a partir do código com `npm`.
- ESLint/Prettier: não adotados (o `typescript-eslint` não suporta TypeScript 7); o TypeScript estrito cobre parte das regras.

## Por desenho
- O guardião de comandos é baseado em padrões; é a **segunda** barreira (a primeira é a lista de ferramentas aprovadas). Scripts já existentes no projeto, chamados por `npm test`, não são inspecionados.
- O uso do plano só é conhecido **durante execuções reais** (o Claude Code não expõe o uso do plano Pro fora delas).
- A estimativa de preço de lista vem do Claude Code e não corresponde à cobrança da assinatura.
- Cancelar ou interromper não desfaz alterações em arquivos.
- Testes visuais têm referências só para Windows; o canvas 3D é verificado por renderização e FPS, não por comparação de pixels.
- Testado apenas em Windows 10, Node 24, Edge/Chrome.
- **Jira:**
  - **Não verificado com um Jira real:** os testes usam um Jira simulado, e a primeira consulta real valida o formato das respostas da API v3 (`/rest/api/3/search/jql`).
  - **Fora do escopo:** webhooks, Jira Server/Data Center, outros sistemas e criação de issues.
  - **Até 200 issues por consulta:** acima disso, restrinja o JQL, por exemplo por status ou data.
  - **Fora do Windows:** o token fica salvo sem criptografia.
