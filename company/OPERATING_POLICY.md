# Política Operacional

## Estados da empresa
`FECHADA` (padrão ao iniciar) → `ABERTA` (jornada autorizada) → `PAUSADA` ↔ `ABERTA` → `ENCERRADA`.

- Ao iniciar a aplicação: empresa **fechada**, zero chamadas de IA, zero processos de agente.
- **Abrir empresa** exige confirmação de: objetivo, projetos, funcionários, duração (≤ 4 h), concorrência (≤ 2), permissões, restrições, horário de encerramento.
- Abrir a empresa **não aprova tarefas**.
- Jornada encerra manualmente ou automaticamente no limite. Sem reinício automático. Sem execução após fechamento.
- Limite diário de 4 h é persistido (sobrevive a reinícios).

## Gate de execução (verificado no servidor, independente da UI)
Uma execução só começa se **todas** forem verdadeiras: empresa aberta · jornada válida e com tempo · tarefa com status `aprovada` · aprovação vinculada a (tarefa, funcionário, projeto, escopo, jornada) · funcionário autorizado na jornada · slots de concorrência livres · runtime conectado · nenhum limite de uso detectado.

## Encerramento / parada de emergência
Bloquear novas execuções → solicitar interrupção (encerrar árvore de processos controlados) → preservar arquivos → registrar tarefas incompletas → checkpoint → atualizar estados visuais → relatório local determinístico (sem IA).
