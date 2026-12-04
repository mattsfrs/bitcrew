import type { AgentRuntime, RunHandle, RunHandlers, RunSpec, RuntimeStatus } from './types.ts';

/**
 * Demo-mode runtime. Emits a deterministic fixture timeline. Consumes zero AI.
 * Only ever constructed when NEXUS_MODE=demo (separate database).
 */
export class SimulationRuntime implements AgentRuntime {
  readonly kind = 'simulation' as const;
  constructor(private stepMs = 2500) {}

  status(): RuntimeStatus {
    return { kind: 'simulation', detected: true, enabled: true, version: 'fixtures-v1', detail: 'Simulação determinística — nenhuma IA é usada.' };
  }

  start(spec: RunSpec, h: RunHandlers): RunHandle {
    const files = spec.scope.files.length ? spec.scope.files : ['README.md', 'src/index.ts'];
    const steps: Array<() => void> = spec.kind === 'meeting' || spec.kind === 'planning' ? [() => {}] : [
      () => h.onEvent('agent.started', `[Simulação] ${spec.agentId} iniciou a tarefa`),
      () => h.onEvent('file.read', `[Simulação] Lendo ${files[0]}`, { path: files[0] }),
      () => h.onEvent('file.edited', `[Simulação] Editando ${files[files.length - 1]}`, { path: files[files.length - 1] }),
      () => h.onEvent('command.started', '[Simulação] Executando testes', { command: 'npm test', isTest: true }),
      () => h.onEvent('command.completed', '[Simulação] Testes finalizados', { exitCode: 0 }),
    ];
    let i = 0;
    let cancelled = false;
    const timer = setInterval(() => {
      if (cancelled) return;
      const step = steps[i++];
      if (step) return step();
      clearInterval(timer);
      if (spec.kind === 'planning') {
        const text = '```json\n' + JSON.stringify({ tasks: [
          { assigneeId: 'atlas', title: '[Simulação] Requisitos do pedido', description: 'Tarefa fictícia gerada sem IA.', acceptanceCriteria: ['Dados fictícios'] },
          { assigneeId: 'orion', title: '[Simulação] Implementação', description: 'Tarefa fictícia gerada sem IA.', dependsOn: [0] },
        ] }) + '\n```';
        return h.onExit({ status: 'completed', exitCode: 0, summary: text, text });
      }
      h.onExit({
        status: 'completed', exitCode: 0,
        summary: spec.kind === 'meeting'
          ? `[Simulação] Contribuição fictícia de ${spec.agentId}. Nenhuma IA foi usada; este texto não representa uma opinião real.`
          : '[Simulação] Tarefa concluída com dados fictícios.',
      });
    }, this.stepMs);
    return {
      pid: null,
      cancel: async () => {
        if (cancelled) return;
        cancelled = true;
        clearInterval(timer);
        h.onExit({ status: 'cancelled', summary: '[Simulação] Cancelada.' });
      },
    };
  }
}
