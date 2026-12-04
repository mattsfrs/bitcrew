# Relatório de Qualidade — Fase 7 (2026-12-03)

Mede o MVP contra os critérios de aceitação (§32 do pedido do CEO). Legenda: ✅ verificado por teste ou medição · 🟡 verificado em parte · 👤 depende de avaliação do CEO.

## Como reproduzir
```
npm run check        # typecheck estrito + 96 testes Vitest (sem IA)
npm run test:e2e     # 11 testes Playwright no Edge instalado, instância demo isolada (portas 4327/5183, dados em workspace/e2e/)
npm run build        # build de produção do web
```
Nenhum desses comandos usa IA. O E2E não aprova nada nem abre a empresa (decisões do CEO); esses fluxos são cobertos no nível de serviço pelo Vitest.

## Resultado das suítes
| Suíte | Resultado |
|---|---|
| TypeScript estrito (`strict`, `noUncheckedIndexedAccess`, `noUnused*`, `noImplicitReturns`) nos 3 pacotes | ✅ sem erros |
| Vitest: gate, aprovações, jornada, concorrência, cancelamento, recuperação, guardião, adapter, reuniões, painel, relatórios, HTTP, navegação 3D | ✅ 96/96 |
| Playwright E2E + visual + performance (Edge headless, 1440×900) | ✅ 11/11, estável em 2 execuções seguidas |
| Build de produção | ✅ (chunk 3D `OfficeScene` 987 kB / 267 kB gzip, carregado só na visão do escritório) |

**Lint:** o `typescript-eslint` 8.74 não suporta TypeScript 7 (o compilador do projeto). Forçar a instalação daria resultados quebrados, então ESLint **não foi instalado**. As regras equivalentes (variáveis e parâmetros não usados, retornos implícitos, fallthrough) estão no `tsconfig.base.json`. O Prettier também não foi adotado, para não reformatar todo o código sem pedido.

## Operação
| Critério | Estado | Evidência |
|---|---|---|
| Funciona localmente | ✅ | servidor em 127.0.0.1, E2E sobe instância própria |
| Quatro agentes configurados | ✅ | `.claude/agents/*.md`, seed, `--agents` por execução |
| Empresa inicia fechada | ✅ | `workflow.test` "boot state is closed", E2E 1 |
| Nenhuma IA executa automaticamente | ✅ | `workflow.test` (aprovar com empresa fechada / abrir empresa não executa), reuniões exigem aprovação **e** início |
| CEO abre e fecha a empresa | ✅ | `workflow.test`, `http.test` |
| CEO aprova e rejeita tarefas | ✅ | `workflow.test` approvals |
| Rejeitadas não executam | ✅ | "rejected tasks are never executed" |
| Aprovações verificadas no backend | ✅ | `gate.test` (16 casos), revogação por mudança de escopo |
| Limite de concorrência | ✅ | "runs at most maxConcurrency", reunião ocupa uma vaga |
| Jornada máxima | ✅ | limite diário de 4 h persistido; tempo pausado não conta |
| Parada de emergência | ✅ | "closing the company cancels controlled runs"; `taskkill /T /F` validado na PoC real |
| Cadastro de projetos | ✅ | UI + API; pastas perigosas recusadas (`http.test`) |
| Entregas inspecionáveis | ✅ | entrega aguarda aprovação final; stream bruto em `workspace/runs/` |
| Atividades persistidas | ✅ | `activity_events` + replay SSE |
| Nenhuma cobrança adicional habilitada | ✅ | chaves de API removidas do processo filho; nenhum uso excedente configurado; `isUsingOverage: false` observado |

## Escritório
| Critério | Estado | Evidência |
|---|---|---|
| 3D real, câmera ortográfica isométrica, pixel art 3D, profundidade | ✅ | `docs/OFFICE_3D_ENGINE.md` |
| Móveis reconhecíveis, 4 personagens com identidade, animações | 👤 | aprovado pelo CEO nas Fases 3 e 4 |
| Pathfinding e não atravessar paredes | ✅ | `nav.test`, `layout.test` (alcançabilidade, móveis dentro das salas) |
| Paredes não bloqueiam a visão | ✅ | cutaway testado (`layout.test`) |
| Iluminação, balões legíveis, qualidade visual vs. referência | 👤 | revisão artística do CEO |
| Zoom, pan, rotação, seleção | ✅ | verificados no navegador nas Fases 3–4 |
| Eventos reais → estados visuais | ✅ | `statusFromEvent`; execução real validada na Fase 5 |
| Modo demonstração identificado | ✅ | faixa fixa "Simulação…", banco separado; E2E 1 |

## Qualidade
| Critério | Estado | Evidência |
|---|---|---|
| Testes críticos passando | ✅ | acima |
| Documentação atualizada | ✅ | README, plano, integração, este relatório |
| Limitações documentadas | ✅ | seção abaixo |
| Performance aceitável no equipamento | 🟡 | Edge headless nesta máquina: **60 FPS** no escritório (limite do vsync), heap JS ~57 MB. Medição na GeForce 940MX em tela cheia, pelo CEO, ainda pendente |
| Licenças de assets | ✅ | `docs/ASSET_LICENSES.md` (modelos 100% originais em código; fontes OFL) |
| Nenhuma simulação marcada como real | ✅ | runtime de simulação só em `NEXUS_MODE=demo`, banco próprio, textos `[Simulação]`, sem registros de uso |

## Revisão de segurança (2026-12-03)
Escopo: fronteira HTTP, proxy de desenvolvimento, leitura de arquivos, guardião, adapter do CLI, cadastro de projetos.

**Corrigido nesta fase**
1. **Configuração que executa código** — um agente com Write/Edit podia alterar `.claude/settings.json`, `.git/hooks/*`, `.mcp.json`, `.husky/`, `.vscode/` do projeto e plantar código que rodaria depois. Agora o guardião bloqueia esses arquivos, a menos que o escopo aprovado os liste nominalmente, e bloqueia a escrita neles via shell.
2. **Código inline** — `node -e`, `python -c`, `powershell -Command/-enc`, `iex`, `cmd /c`, `bash -c`, `eval` escondiam o comando real das regras. Agora exigem a ação sensível `destructive_command`.
3. **Configurações do repositório-alvo** — hooks ou regras `allow` de um projeto cadastrado seriam carregados pelo Claude Code e poderiam rodar antes do guardião. As execuções agora usam `--setting-sources user`. ⚠️ Flag confirmada no `--help` do CLI 2.1.335, **ainda não exercitada numa execução real**.
4. **Pasta do projeto** — antes, qualquer pasta existente era aceita (inclusive `C:\`, a pasta do usuário ou a própria Bitcrew, com o token). Agora essas pastas são recusadas.
5. **Leitura de documentos** — `company/../arquivo.md` escapava do prefixo permitido (achado por teste na Fase 6, corrigido).
6. **SSE sem eventos** — com banco vazio a conexão nunca confirmava e a UI mostrava "Sem conexão". Agora os cabeçalhos são enviados imediatamente.
7. **Acessibilidade** — legendas de grupos de seleção viravam o nome do primeiro botão (e clicá-las marcava o primeiro item). Agora são `fieldset`/`legend`.

**Verificado sem achados**: token comparado em tempo constante; Host (DNS rebinding) e Origin (CSRF) recusados (`http.test`); Zod em todas as entradas; erros 500 sem detalhes internos; configurações editáveis por lista fechada; arquivos limitados a `.md` dentro de bases fixas com `realpath`; segredos redigidos nos eventos; processo filho sem `ANTHROPIC_API_KEY`/Bedrock/Vertex; nunca `bypassPermissions`.

**Riscos residuais (aceitos, documentados)**
- O guardião de comandos é baseado em padrões. Ele é a **segunda** barreira: a primeira é o conjunto de ferramentas (`--tools`), e Bash só é concedido por tarefa a Orion/Sentinel. Um script já existente no projeto (`npm test` chamando código arbitrário) não é inspecionado.
- O proxy do Vite injeta o token do CEO: qualquer processo do **mesmo usuário Windows** pode chamar a API pela porta 5173. A fronteira de confiança é a conta do usuário local.
- `npm install` desta fase mostrou scripts de instalação pendentes (esbuild) bloqueados pelo npm; nada foi aprovado ou executado.

## Limitações conhecidas
- Reunião real (com IA) e `--setting-sources user` ainda não exercitados numa execução real (exigem autorização).
- FPS na GeForce 940MX não medido pelo CEO; testes visuais têm baselines só para Windows (`*-win32.png`).
- Testes visuais cobrem Painel, Tarefas, Aprovações e Reuniões; o canvas 3D é verificado por renderização não vazia e FPS, não por comparação de pixels (animações).
- Salas e posições do escritório estão no código, não no banco. Contorno (outline) não implementado. Sessões externas monitoradas: planejado.
