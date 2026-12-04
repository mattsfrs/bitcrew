# Instalação — Bitcrew

Aplicação local para Windows. Nada é publicado na internet; o servidor escuta apenas em `127.0.0.1`.

## Requisitos
| Item | Versão usada no desenvolvimento | Observação |
|---|---|---|
| Windows | 10 (19045) | Windows 11 deve funcionar; não testado |
| Node.js | 24.21 | inclui o npm 11.19 |
| Navegador | Edge ou Chrome atual | precisa de WebGL 2 |
| Claude Code CLI | 2.1.335, logado com a conta Claude Pro | **só para o modo real**; o modo demonstração não usa |
| GPU | qualquer uma com WebGL 2 | desenvolvido para GeForce 940MX / Intel HD 620 |

Não é necessária chave de API, conta paga adicional nem serviço externo. Se existir `ANTHROPIC_API_KEY` no ambiente, ela é **removida** dos processos dos funcionários: o uso é sempre o da sua assinatura via CLI oficial.

## Instalar
Na pasta do projeto:
```powershell
npm install
```
Instala as dependências aprovadas (lista em `docs/IMPLEMENTATION_PLAN.md`, todas MIT/Apache/OFL). O banco SQLite é criado e migrado automaticamente na primeira execução, em `data/`.

## Executar
**Modo demonstração** (recomendado para conhecer a aplicação; nenhuma IA é usada):
```powershell
npm run dev:demo
```
**Modo real** (funcionários via Claude Code):
```powershell
npm run dev
```
Abra **http://127.0.0.1:5173**. Para parar, use `Ctrl+C` no terminal.

| Modo | Banco | Relatórios | Faixa no topo |
|---|---|---|---|
| Demonstração | `data/nexus-demo.db` | `data/reports-demo/` | "SIMULAÇÃO — NENHUM DADO É REAL…" |
| Real | `data/nexus.db` | `data/reports/` | nenhuma |

Os dois bancos nunca se misturam.

## Preparar o modo real
1. Verifique o CLI: `claude --version` (deve existir em `%USERPROFILE%\.local\bin\claude.exe` ou no PATH) e confirme que está logado, abrindo `claude` uma vez no terminal.
2. Na aplicação: **⚙ Configurações → Runtime de agentes → Detectar novamente**, depois **Habilitar execução real**.
3. Mesmo habilitada, nada roda sem empresa aberta, tarefa aprovada e vaga livre (ver `docs/USER_GUIDE.md`).

## Onde ficam os dados
| Caminho | Conteúdo |
|---|---|
| `data/ceo.token` | credencial local do CEO (gerada na 1ª execução; **não compartilhe**) |
| `data/*.db` | bancos SQLite |
| `data/reports*/` | relatórios de jornada, status e atas (`meetings/`) |
| `data/backups/` | backups criados em Configurações → Dados |
| `workspace/runs/<execução>/` | stream bruto, escopo e log do guardião de cada execução real |
| `workspace/meetings/<reunião>/` | diretório de trabalho (vazio) dos turnos de reunião |
| `projects/<id>/` | pasta padrão de um projeto sem caminho local |

`data/` e `workspace/runs/` ficam fora do git.

## Verificar a instalação
```powershell
npm run check
```
Roda o typecheck e 96 testes sem IA. Opcional, com o Edge instalado:
```powershell
npm run test:e2e
```
Sobe uma instância demonstração isolada (portas 4327/5183, dados em `workspace/e2e/`) e roda 11 testes de navegador.

## Problemas comuns
| Sintoma | Causa provável | Solução |
|---|---|---|
| `Found another Vite dev process` | outra instância do `npm run dev` aberta | feche a outra (Ctrl+C) |
| Porta 4317 ou 5173 em uso | instância anterior ainda rodando | feche-a, ou encerre o processo `node` correspondente |
| Ponto vermelho ao lado do status da empresa | servidor local parado | confira o terminal do `npm run dev` |
| "CLI detectado: não" | `claude` fora do PATH | instale/logue o Claude Code e clique em Detectar novamente |
| Empresa aparece **pausada** ao abrir | o servidor foi reiniciado com a empresa aberta | comportamento intencional: retome manualmente |
| Escritório lento | GPU fraca ou tela grande | Qualidade gráfica **Baixa** (sem sombras, pixel 4×); use **Medir FPS** |

## Atualizar e fazer backup
- Backup: **⚙ Configurações → Dados → Criar backup do banco** (gera cópia em `data/backups/`).
- Atualizar o código: substitua os arquivos, rode `npm install`; as migrations do banco aplicam-se sozinhas na próxima execução.
