# Guia do CEO — Bitcrew

A Bitcrew é a sua software house: sete funcionários de IA (Atlas — produto, Iris — product design, Lyra — design gráfico, Orion — engenharia, Sentinel — qualidade, Nova — marketing, Hermes — negócios) trabalham em projetos que você cadastra, **somente** quando você abre a empresa e aprova cada tarefa. Este guia descreve o que existe hoje. Instalação: `docs/INSTALL.md`. Limitações: `docs/LIMITATIONS.md`.

## 1. Regras que a aplicação garante
- A empresa **inicia fechada**, inclusive depois de reiniciar o computador ou o servidor. Se o servidor cair com a empresa aberta, ela volta **pausada**, e processos que sobraram são encerrados.
- Nenhuma tarefa, reunião ou jornada começa sozinha. Funcionários podem **propor**; só você aprova.
- Nenhuma execução real acontece com o runtime desabilitado (padrão) — ⚙ Configurações.
- Jornada de no máximo **4 horas por dia** (soma das jornadas); aviso 10 minutos antes do fim; encerramento automático no limite.
- De **1 a 7 execuções simultâneas**, escolhidas ao abrir a empresa (padrão 2), e nunca duas do mesmo funcionário. Acima de 3, a máquina usa mais memória (cerca de 300 MB por agente) e o limite do plano acaba mais rápido.
- Ações sensíveis (instalar dependências, apagar arquivos, commit, push, merge, deploy, rede, banco de dados, comandos destrutivos) só com autorização **na jornada e na tarefa**. Um verificador local (guardião) bloqueia o resto e registra o bloqueio.
- Métricas sem fonte oficial aparecem como **"Informação indisponível"**. Nada é estimado como se fosse real.

## 2. A tela
| Área | O que mostra |
|---|---|
| Cabeçalho | status da empresa (ponto verde = conectado ao servidor local), seções, equipe, execuções ativas, aprovações pendentes, tempo restante, uso do plano, botões Abrir/Pausar/Retomar/Encerrar e **⛔ parada de emergência** |
| Barra lateral | funcionários por departamento (status em tempo real) e projetos |
| Centro | a seção escolhida |
| Atividades (rodapé) | eventos em tempo real com filtro por texto e funcionário; pode ser recolhido |
| Painel lateral direito | detalhes do funcionário ou da tarefa selecionada |

Atalhos de teclado: **1** Escritório · **2** Tarefas · **3** Aprovações · **4** Painel · **5** Reuniões · **6** Conhecimento · **7** Relatórios · **Esc** fecha detalhes.

## 3. Primeiro uso (modo demonstração)
Rode `npm run dev:demo`. A faixa roxa no topo indica que **nada é real e nenhuma IA é usada**. Roteiro de 5 minutos:
1. **Cadastrar projeto** — Projetos → *Cadastrar primeiro projeto* (depois, o ícone de pasta ao lado de *Projetos*). Nome, objetivo, equipe. *Caminho local* é opcional (sem ele, usa `projects/<id>/`); pode colar com aspas e marcar *Criar a pasta se ela ainda não existir*. Não são aceitas: raiz do disco, sua pasta de usuário inteira, pastas do sistema e pastas que contenham a Bitcrew (ex.: `Downloads`, se a Bitcrew estiver em `Downloadsbitcrew`).
2. **Criar tarefa** — Tarefas → *Nova tarefa*: responsável, escopo autorizado, arquivos, ferramentas (limitadas ao que o funcionário pode usar), ações sensíveis, modelo e máximo de turnos → *Criar rascunho*.
3. **Pedir aprovação** — clique na tarefa → *Enviar para aprovação*.
4. **Abrir a empresa** — *Abrir empresa*: objetivo, funcionários e projetos autorizados, duração, agentes simultâneos, ações sensíveis permitidas → *Confirmar abertura*.
5. **Aprovar** — Aprovações → *Aprovar*. Com a empresa aberta a tarefa entra na fila e o funcionário caminha até a mesa e "trabalha" (na demonstração, passos fictícios).
6. **Aprovar a entrega** — ao concluir, a tarefa aguarda **aprovação final** em Aprovações.
7. **Encerrar** — *Encerrar* gera um relatório de jornada em Relatórios.

## 4. Operação real
1. ⚙ Configurações → *Detectar novamente* → *Habilitar execução real* (exige o Claude Code logado).
2. Siga o mesmo fluxo da seção 3. Cada execução é um processo `claude -p` com o funcionário escolhido, apenas as ferramentas aprovadas, sem servidores MCP (exceto o Figma da Iris, quando aprovado — abaixo), com o guardião ativo e sem chave de API.
3. Acompanhe no escritório (o personagem lê, digita, roda testes conforme os eventos reais) e em Atividades.
4. O uso do plano aparece no cabeçalho como `5h X% · 7d Y%` quando o Claude Code o informa. Se o Claude Code informar limite atingido, novas execuções ficam bloqueadas até a próxima jornada.

### Arquivar ou excluir projeto
Ícone de pasta com engrenagem ao lado de *Projetos* → **Gerenciar projetos**.
- **Arquivar** (reversível): some das listas e do quadro; aprovações pendentes das tarefas são revogadas (voltam a rascunho), reuniões e planejamentos pendentes são cancelados e o projeto sai da jornada atual. Não é possível com trabalho em andamento ou na fila. *Desarquivar* traz de volta.
- **Excluir** (definitivo): digite o nome do projeto para confirmar. Apaga projeto, tarefas, aprovações e reuniões **do banco**; só é permitido se o projeto nunca teve execução de IA (senão, arquive). A pasta no disco **não** é apagada e o registro de auditoria fica.

### Várias tarefas de uma vez (Tarefas → Criar a partir de prompt)
Duas formas; em ambas, **cada tarefa ainda passa pela sua aprovação** antes de rodar, e nenhuma ação sensível é incluída.

**Formato estruturado (sem IA, sem custo).** Escreva um título por funcionário e as tarefas abaixo:
```
## Nova
- Plano de lançamento: público, canais e calendário de 4 semanas
  - Calendário em tabela          (sub-item = critério de aceitação)
  prioridade: alta                (baixa | média | alta | urgente)
  complexidade: G                 (P | M | G)
  ferramentas: Read, Write        (padrão: as do funcionário, sem Figma)
  depois de: 1                    (número de tarefas anteriores)
```
O título aceita o nome (Nova), o id ou a área (Marketing, Negócios, Engenharia, QA…). A prévia mostra cada tarefa e aponta erros por linha; *Usar exemplo* preenche um modelo. Marque *Enviar todas para aprovação* para elas irem direto à Central de aprovações (senão ficam como rascunho).

**Pedir ao Atlas (1 execução de IA).** Cole um prompt livre. Isso cria só um pedido de **Planejamento** em Aprovações (mostra o prompt completo). Ao aprovar, se a empresa estiver aberta com o Atlas e o projeto autorizados, o Atlas roda **uma** execução sem ferramentas e devolve as tarefas, que aparecem como **propostas aguardando aprovação**; caso contrário, use *Iniciar* na aba *Pedir ao Atlas*. A resposta bruta fica em `workspace/plans/<id>/resposta-atlas.md`. Se a resposta vier fora do formato, nada é criado.

### Figma (Iris)
1. Uma vez, no PowerShell: `claude mcp add --scope user --transport http figma https://mcp.figma.com/mcp`; depois rode `claude`, digite `/mcp`, escolha *figma* e autentique no navegador.
2. Em *Nova tarefa* para a Iris, marque **Figma · leitura** e cite na descrição o link do arquivo/frame.
3. Para a Iris criar ou alterar arquivos no Figma, marque também a ação sensível **external_service**.
Detalhes e o que ainda não foi verificado: `docs/CLAUDE_INTEGRATION.md` → Figma.

### Jira
Issues do Jira podem virar tarefas automaticamente. Elas chegam como **propostas** e só rodam com a sua aprovação.
1. **Configurar:** em ⚙ Configurações → Integrações → Jira Cloud, informe o endereço, o e-mail, o token de API, o filtro JQL, o projeto de destino e as regras (ex.: label `design` → Iris).
2. **Ligar:** clique em *Testar conexão* e depois em *Salvar*, com a opção *Ligada* marcada.
3. **Funcionamento:** com a empresa aberta, a Bitcrew consulta o Jira no intervalo escolhido.
4. **Tarefas sem responsável:** uma issue sem regra correspondente vira tarefa sem responsável. Escolha o funcionário no painel da tarefa.
5. **Origem externa:** a aprovação mostra o selo **Origem: Jira (texto externo)**. Confira a descrição antes de aprovar.
6. **Comentários e status no Jira:** ficam desligados por padrão. Ligá-los é a sua autorização para publicar lá.

Passo a passo e segurança: `docs/INTEGRATION_JIRA.md`.

### Decisões em Aprovações
| Botão | Efeito |
|---|---|
| Aprovar | libera (e enfileira, se a empresa estiver aberta) |
| Aprovar com restrições | idem, e as restrições vão para o funcionário |
| Solicitar alterações | volta para rascunho (exige observação) |
| Adiar | volta para proposta |
| Rejeitar | nunca será executada |

Mudar o escopo de uma tarefa aprovada **revoga** a aprovação e pede outra.

### Interromper
- **Cancelar** (na tarefa): encerra o processo, revoga as aprovações e marca a tarefa como cancelada; arquivos ficam como estão (nada é revertido).
- **Pausar** (no funcionário): interrompe só aquele funcionário.
- **Pausar empresa**: deixa terminar o que está rodando e não inicia nada novo.
- **⛔ Parada de emergência**: encerra todos os processos controlados e fecha a empresa.

## 5. Escritório 3D
- **Arrastar**: mover a câmera · **roda do mouse** ou **+ / −**: zoom · **Q / E**: girar 90° · **0**: visão geral.
- Botões: focar no funcionário selecionado, tela cheia, *Ir para* (salas), paredes (recorte/altas/baixas), nomes das salas, luz (manhã/tarde/noite), qualidade gráfica (Baixa/Média/Alta/Ultra) e **Medir FPS**.
- Clique num personagem para ver os detalhes. A posição e a animação vêm do **status real**: disponível circula pelo escritório, trabalhando senta à mesa, em reunião vai para a sala de reuniões.
- O painel *Prévia* mostra estados de exemplo **apenas localmente** (rotulado, sem IA, nada é gravado).
- Em máquina fraca, use qualidade **Baixa**.

## 6. Reuniões
1. Reuniões → *Nova*: título, pauta, projeto (opcional), participantes, rodadas (1–3), modelo (haiku é o mais econômico). A tela mostra quantas execuções de IA serão usadas (participantes × rodadas).
2. *Enviar para aprovação* → decida em Aprovações. **Aprovar não inicia.**
3. Com a empresa aberta, em Reuniões → *Iniciar reunião*. Cada participante fala uma vez por rodada, um de cada vez, sem ferramentas, vendo a pauta e as falas anteriores.
4. Ao final (ou se cancelada/interrompida), a **ata** fica em Relatórios. A ata é montada localmente, sem IA adicional. Nada que um funcionário sugere vira tarefa sem você criá-la e aprová-la.

## 7. Painel, Conhecimento e Relatórios
- **Painel**: números do banco local (tarefas, execuções, tempo, aprovações, reuniões, tokens oficiais, bloqueios do guardião, entregas). A estimativa de preço de lista é do Claude Code e **não é cobrança**.
- **Conhecimento**: leitura dos documentos de `company/` e `docs/` (políticas, ADRs, especificações). Edição é feita nos arquivos, não pela aplicação.
- **Relatórios**: relatórios de jornada, atas e *Gerar status* (resumo por projeto do banco local, sem IA).

## 8. Configurações e dados
⚙ Configurações: runtime (detectar, habilitar/desabilitar execução real), uso do plano (último sinal oficial), integração com o Jira e *Criar backup do banco*. A conta, o plano e os limites da assinatura **não** são alterados pela aplicação.
