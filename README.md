<p align="center">
  <img src="docs/assets/avatar-512.png" alt="Bitcrew" width="120" />
</p>

<h1 align="center">Bitcrew — AI Software House</h1>

<p align="center">
  Sua equipe de agentes de IA, agora com escritório.<br />
  Os subagentes do <b>Claude Code</b> viram funcionários com cargo, mesa e permissões, num escritório isométrico em pixel art que roda na sua máquina.
  <br />Você delega, acompanha e aprova. <b>Nada roda sem o seu OK.</b>
</p>

<p align="center">
  <a href="#instalação">Instalação</a> ·
  <a href="#primeiros-passos">Primeiros passos</a> ·
  <a href="#a-equipe">A equipe</a> ·
  <a href="#segurança-e-controle">Segurança</a> ·
  <a href="docs/USER_GUIDE.md">Guia completo</a> ·
  <a href="https://buymeacoffee.com/bitcrew">☕ Apoie</a>
</p>

<p align="center">
  <img src="docs/assets/og.png" alt="O escritório da Bitcrew em pixel art" width="900" />
</p>

---

## O que é

Quando vários agentes trabalham ao mesmo tempo no terminal, fica difícil saber quem está fazendo o quê, o que cada um pode fazer e o que já foi feito. A Bitcrew organiza isso como uma empresa:

- **Escritório 3D em pixel art.** Cada funcionário tem mesa e anda pelo escritório conforme o **status real**: senta para trabalhar, vai à sala de reuniões, circula quando está livre.
- **Tarefas com escopo.** Você define responsável, arquivos, ferramentas, ações sensíveis, modelo e limite de turnos. O funcionário só usa o que você liberou.
- **Aprovações.** Toda tarefa, reunião e entrega passa pela sua aprovação. Funcionários podem propor, nunca aprovar.
- **Jornada.** A empresa começa **fechada**. Você abre o expediente, escolhe quem trabalha, em quais projetos e por quanto tempo (até 4 h/dia).
- **Reuniões, planejamento e relatórios.** Reuniões com ata, o Atlas quebra um pedido em tarefas, e relatórios de jornada e de status são gerados localmente.
- **Integração com o Jira.** Issues de design viram tarefas propostas, atribuídas ao funcionário certo por regras, e o andamento pode voltar ao Jira como comentário. Os comentários ficam desligados por padrão. Veja [docs/INTEGRATION_JIRA.md](docs/INTEGRATION_JIRA.md).
- **Sem API paga.** Usa o **Claude Code oficial** (`claude -p`) logado na sua conta. Não pede chave de API nem serviço externo.

> Há também um **modo demonstração** que não usa IA nenhuma, para conhecer tudo sem gastar nada.

## Requisitos

| Item | Versão | Observação |
|---|---|---|
| Sistema | Windows 10 (testado) | Windows 11 deve funcionar. macOS e Linux não foram testados. |
| [Node.js](https://nodejs.org/) | 24.21 ou superior | já inclui o npm 11 |
| Navegador | Edge ou Chrome atual | precisa de WebGL 2 (qualquer GPU integrada serve) |
| [Claude Code](https://docs.anthropic.com/claude-code) | CLI oficial, logado | **só para o modo real**. O modo demonstração não usa. |

## Instalação

```powershell
git clone https://github.com/mattsfrs/bitcrew.git
cd bitcrew
npm install
```

O banco de dados (SQLite) é criado sozinho na primeira execução, na pasta `data/`.

### Modo demonstração (sem IA, sem custo)

```powershell
npm run dev:demo
```

Abra **http://127.0.0.1:5173**. Uma faixa no topo avisa que nada é real. Os funcionários "trabalham" com passos fictícios e o banco é separado (`data/nexus-demo.db`).

### Modo real (com o Claude Code)

1. Confira se o Claude Code está instalado e logado:
   ```powershell
   claude --version
   ```
   Se for a primeira vez, rode `claude` uma vez no terminal e faça login.
2. Inicie a Bitcrew:
   ```powershell
   npm run dev
   ```
3. Abra **http://127.0.0.1:5173**, vá em **⚙ Configurações → Runtime de agentes → Detectar novamente** e depois **Habilitar execução real**.

Para parar, use `Ctrl+C` no terminal.

## Primeiros passos

Roteiro de 5 minutos (funciona igual nos dois modos):

1. **Cadastre um projeto.** Projetos → *Cadastrar primeiro projeto*. Informe nome, objetivo e equipe. A pasta local é opcional (sem ela, a Bitcrew usa `projects/<id>/`).
2. **Crie uma tarefa.** Tarefas → *Nova tarefa*: responsável, escopo, arquivos, ferramentas, ações sensíveis, modelo e máximo de turnos.
   Para criar várias de uma vez, use **Criar a partir de prompt**, em texto estruturado (sem IA) ou pedindo ao Atlas (com aprovação).
3. **Envie para aprovação.** Abra a tarefa → *Enviar para aprovação*.
4. **Abra a empresa.** *Abrir empresa*: objetivo do dia, funcionários e projetos autorizados, duração e ações sensíveis permitidas.
5. **Aprove.** Em **Aprovações**, clique em *Aprovar*. A tarefa entra na fila e o funcionário vai até a mesa trabalhar.
6. **Aprove a entrega.** Quando terminar, a tarefa espera sua **aprovação final**.
7. **Encerre o expediente.** *Encerrar* gera o relatório da jornada em **Relatórios**.

**Atalhos:** `1` Escritório · `2` Tarefas · `3` Aprovações · `4` Painel · `5` Reuniões · `6` Conhecimento · `7` Relatórios · `Esc` fecha detalhes.
**No escritório:** arraste para mover · roda do mouse para zoom · `Q`/`E` gira · `0` visão geral.

O passo a passo completo, com reuniões, Figma, arquivar e excluir projetos e parada de emergência, está no **[Guia do CEO](docs/USER_GUIDE.md)**. Ele também pode ser lido dentro do app, em *Conhecimento*.

## A equipe

Cada funcionário é um subagente do Claude Code definido em [`.claude/agents/`](.claude/agents/). Edite o arquivo para mudar cargo, personalidade, ferramentas e skills.

| | Funcionário | Cargo | Pode | Não pode |
|---|---|---|---|---|
| <img src="docs/assets/portrait-atlas.webp" width="32" /> | **Atlas** | Chief of Staff / Product Manager | discovery, PRDs, quebrar pedidos em tarefas | executar comandos, aprovar nada |
| <img src="docs/assets/portrait-iris.webp" width="32" /> | **Iris** | Senior Product Designer | UX, UI, Design Systems, **ler arquivos do Figma** | executar comandos, escrever no Figma sem aprovação |
| <img src="docs/assets/portrait-lyra.webp" width="32" /> | **Lyra** | Designer Gráfica | identidade visual, logos em SVG, peças | executar comandos, acessar a rede |
| <img src="docs/assets/portrait-orion.webp" width="32" /> | **Orion** | Full Stack / Tech Lead | código, testes, arquitetura (com terminal) | deploy, push, merge ou ações destrutivas sem aprovação |
| <img src="docs/assets/portrait-sentinel.webp" width="32" /> | **Sentinel** | QA / Segurança | revisar código, rodar testes, reprovar entregas | editar arquivos, autorizar publicação |
| <img src="docs/assets/portrait-nova.webp" width="32" /> | **Nova** | Head de Marketing | posicionamento, campanhas, copy, SEO | publicar ou enviar qualquer coisa |
| <img src="docs/assets/portrait-hermes.webp" width="32" /> | **Hermes** | Head de Negócios | modelo de negócio, preço, propostas | negociar ou se comprometer em seu nome |

## Segurança e controle

- **Começa fechada.** A empresa sempre inicia fechada, inclusive depois de reiniciar. A execução real começa **desabilitada**.
- **Limites.** De 1 a 7 execuções simultâneas (você escolhe ao abrir a empresa; padrão 2) e nunca duas do mesmo funcionário.
- **Ações sensíveis** (instalar dependências, apagar arquivos, banco de dados, rede, credenciais, commit, push, merge, deploy) só rodam com autorização **na jornada e na tarefa**.
- **Guardião.** Um hook `PreToolUse` revisa cada ferramenta numa execução real e bloqueia o que estiver fora do escopo.
- **Rede local.** O servidor escuta só em `127.0.0.1`, com verificação de Host e Origin. O token do CEO fica em `data/ceo.token` e nunca vai para o navegador.
- **Sem chave de API.** `ANTHROPIC_API_KEY` é removida do ambiente dos funcionários, então o uso é sempre o da sua assinatura via CLI oficial.
- **Parada de emergência.** O botão ⛔ encerra todos os processos e fecha a empresa.
- **Métricas honestas.** O que não tem fonte oficial aparece como "Informação indisponível". Nada é inventado.

> **Consumo:** no modo real, cada tarefa e cada fala de reunião é uma execução do Claude Code e conta no limite do **seu** plano. O cabeçalho mostra o uso informado pelo Claude Code (`5h X% · 7d Y%`). O modo demonstração não consome nada.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev:demo` | app em modo demonstração (sem IA) |
| `npm run dev` | app em modo real (Claude Code) |
| `npm run check` | typecheck e testes unitários (sem IA) |
| `npm run test:e2e` | testes de navegador (Playwright + Edge, instância isolada, sem IA) |

## Estrutura

```
apps/server      servidor local (Fastify + SQLite/Drizzle): aprovações, jornada, fila, reuniões, eventos, runtime do Claude Code, guardião
apps/web         o app (Vite + React + Tailwind + React Three Fiber): escritório 3D, tarefas, aprovações, reuniões, relatórios
packages/shared  tipos, schemas Zod e regras compartilhadas
.claude/         funcionários (agents), skills e permissões
company/         identidade, políticas e decisões da empresa
docs/            documentação
e2e/             testes Playwright
data/            bancos, token local e relatórios (fora do git)
```

## Documentação

| Para | Leia |
|---|---|
| Instalar e resolver problemas | [docs/INSTALL.md](docs/INSTALL.md) |
| Usar no dia a dia | [docs/USER_GUIDE.md](docs/USER_GUIDE.md) |
| O que ainda não existe ou não foi verificado | [docs/LIMITATIONS.md](docs/LIMITATIONS.md) |
| Como a Bitcrew usa o Claude Code (e o Figma) | [docs/CLAUDE_INTEGRATION.md](docs/CLAUDE_INTEGRATION.md) |
| Configurar a integração com o Jira | [docs/INTEGRATION_JIRA.md](docs/INTEGRATION_JIRA.md) |
| Testes, critérios e revisão de segurança | [docs/QUALITY_REPORT.md](docs/QUALITY_REPORT.md) |
| Arquitetura, motor 3D e direção de arte | [ARCHITECTURE](docs/ARCHITECTURE.md) · [OFFICE_3D_ENGINE](docs/OFFICE_3D_ENGINE.md) · [ART_DIRECTION](docs/ART_DIRECTION.md) |
| Histórico de mudanças | [CHANGELOG.md](CHANGELOG.md) |

## Perguntas frequentes

**Preciso pagar algo além do Claude?** Não. A Bitcrew usa a assinatura do Claude Code que você já tem. O modo demonstração não usa IA.

**Os agentes rodam sozinhos?** Não. Sem empresa aberta, tarefa aprovada e execução real habilitada, nada roda.

**Meus dados saem da máquina?** A Bitcrew não envia nada para servidores próprios. O que vai para a nuvem são as execuções do Claude Code, como em qualquer uso dele.

**Posso criar novos funcionários?** Hoje você ajusta os 7 existentes editando os arquivos em `.claude/agents/`. Cadastrar novos pela interface está planejado.

**Funciona no Mac ou no Linux?** Não foi testado. O desenvolvimento e os testes foram feitos no Windows 10.

## Apoie

A Bitcrew é gratuita para uso pessoal. Se ela te ajudou, um café ajuda a manter o projeto:

<a href="https://buymeacoffee.com/bitcrew"><img src="https://img.shields.io/badge/Buy%20me%20a%20coffee-bitcrew-d9a85b?logo=buymeacoffee&logoColor=white" alt="Buy me a coffee" /></a>

## Licença

[PolyForm Noncommercial 1.0.0](LICENSE). Grátis para uso pessoal, estudo, pesquisa e organizações sem fins lucrativos. **Uso comercial exige uma licença do titular.** Bibliotecas e fontes de terceiros mantêm as próprias licenças: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

A Bitcrew é um projeto independente: não é produto da Anthropic nem afiliado a ela. "Claude" e "Claude Code" são marcas da Anthropic.
