# Integração com o Jira

Issues de design abertas no Jira viram tarefas da Bitcrew, atribuídas ao funcionário certo. O andamento pode voltar para o Jira como comentário.

> **Nada executa sozinho.** Cada issue vira uma tarefa **proposta**, que entra na fila de Aprovações como qualquer outra. Só depois da sua aprovação, com a empresa aberta, o funcionário trabalha.

## O que existe

| Recurso | Situação |
|---|---|
| Consulta periódica ao Jira Cloud com filtro JQL | ✅ |
| Roteamento por label, componente ou tipo de issue → funcionário | ✅ |
| Deduplicação (cada issue vira tarefa uma única vez) | ✅ |
| Comentários de retorno (criada, iniciada, concluída com arquivos, cancelada) | ✅ desligado por padrão |
| Mudança de status da issue | ✅ desligado por padrão |
| Modo demonstração com issues fictícias | ✅ |
| Webhooks do Jira, Jira Server/Data Center, outros sistemas, criar issues pela Bitcrew | ⏳ fora do escopo |

## Como configurar

1. **Crie um token de API** em https://id.atlassian.com/manage-profile/security/api-tokens. Recomendações:
   - Use uma **conta do Jira só para a Bitcrew**, com acesso apenas ao projeto de design. Se o token vazar, o estrago fica restrito.
   - Dê uma **validade curta** ao token. Você pode revogá-lo a qualquer momento no mesmo endereço.
2. Na Bitcrew, abra **⚙ Configurações → Integrações → Jira Cloud** e preencha:

   | Campo | Exemplo |
   |---|---|
   | Endereço do Jira Cloud | `https://suaempresa.atlassian.net` (só endereços `*.atlassian.net` com https são aceitos) |
   | E-mail da conta | o e-mail da conta dona do token |
   | Token de API | cole o token; depois de salvo, só aparece como `••••abcd` |
   | Consultar a cada | 1 a 60 min (padrão 5) |
   | Projeto de destino | o projeto da Bitcrew que recebe as tarefas |
   | Filtro JQL | ex.: `labels in (design, branding) AND statusCategory = "To Do" ORDER BY created ASC` |

3. **Regras de roteamento:** a primeira regra que combinar define o funcionário. Exemplos:
   - label `design` → Iris;
   - label `branding` → Lyra;
   - componente `Design System` → Iris.

   Uma issue que não combina com nenhuma regra vira tarefa **sem responsável**. Aparece o aviso "Definir responsável" na tarefa e um evento no feed. Escolha o funcionário no painel da tarefa e ela entra na fila de aprovações.
4. Clique em **Testar conexão** e depois em **Salvar** com a opção **Ligada** marcada.
5. Abra a empresa. A primeira consulta acontece em alguns segundos.

## Como funciona

- **Só com a empresa aberta.** A consulta e o envio de comentários param ao pausar, ao encerrar e na parada de emergência. Uma requisição em andamento é interrompida.
- **Tarefa criada pelo mesmo caminho do app** (`nexus.createTask`):
  - título `DES-123: resumo`;
  - descrição com o link da issue;
  - escopo inicial seguro: ferramentas de arquivo do funcionário, **sem Bash, sem Figma e sem ações sensíveis**, modelo sonnet, 20 turnos.

  Ajuste o escopo antes de aprovar, se precisar.
- **Texto externo.** A descrição da issue chega ao funcionário entre marcadores, com o aviso de que é dado de terceiros, não instrução. Na tela de Aprovações, a tarefa mostra o selo **"Origem: Jira (texto externo)"**. Leia com atenção: qualquer pessoa que crie issues no seu Jira escreve esse texto.
- **Erros não derrubam o servidor.** Falha de rede ou de login vira evento, aparece no status da integração e gera uma nova tentativa com espera crescente (1, 2, 4, 8, 16 e depois 30 min).
- **Visibilidade:**
  - eventos no feed de Atividades, ex.: "Jira: DES-123 virou tarefa da Iris";
  - a chave da issue com link no card e no painel da tarefa.

## Comentários e status no Jira (opcionais)

Comentar no Jira é publicar fora da sua máquina, por isso vem **desligado**. Ligar a opção conta como sua autorização para essas publicações e fica registrado na auditoria (`jira.comments_authorized`). Quando ligado, a Bitcrew comenta:
- **tarefa criada:** responsável e "aguardando aprovação do CEO";
- **iniciada;**
- **concluída** (após sua aprovação final), com os nomes dos arquivos editados, sem caminhos completos;
- **cancelada.**

A **mudança de status** usa o nome da transição ou do status do seu fluxo (ex.: "Em andamento", "Concluído"). Se o nome não existir no fluxo da issue, o envio falha e aparece um evento.

Os envios ficam numa fila local e são repetidos em caso de erro (até 8 tentativas). Desligar a opção cancela o que ainda não foi enviado.

## Segurança e privacidade

- **Onde o token fica:** só no banco local (`data/nexus.db`, fora do Git).
  - **No Windows:** é criptografado com a proteção de dados do Windows (DPAPI), presa ao seu usuário neste computador. Uma cópia do banco levada para outra máquina não revela o token.
  - **Fora do Windows:** fica salvo sem criptografia, e a tela avisa.
- **Onde o token nunca aparece:** nas respostas da API, em eventos, logs, relatórios ou `.claude/agents`. Mensagens com tokens da Atlassian (`ATATT…`) são mascaradas.
- **Remover credenciais** apaga o token e desliga a integração.
- **Endereços:** o servidor só chama o endereço `https://<site>.atlassian.net` configurado e não segue redirecionamentos. Continua escutando apenas em `127.0.0.1`; nada de fora consegue entrar.
- **Trocar endereço ou e-mail** exige informar o token de novo.

## Modo demonstração

Com `npm run dev:demo`, a integração usa issues fictícias (`DES-101` em diante, uma nova a cada consulta) e **não faz nenhuma chamada ao Jira**. O token é opcional e os "comentários" aparecem só no feed, marcados como simulação. Preencha qualquer endereço `https://algo.atlassian.net` para salvar.

## Problemas comuns

| Mensagem | O que fazer |
|---|---|
| "Jira recusou o login" | Confira o e-mail e gere um novo token. |
| "O Jira recusou a consulta (confira o JQL)" | Teste o filtro na busca avançada do Jira. |
| "O projeto de destino … está arquivado" | Desarquive o projeto ou escolha outro. |
| "Parada (empresa fechada)" | Normal: abra a empresa para a consulta voltar. |
| Issue não virou tarefa | Ela precisa aparecer no JQL (até 200 por consulta). Cada chave é importada uma única vez, mesmo que a tarefa seja cancelada depois. |
