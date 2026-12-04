import { describe, expect, it } from 'vitest';
import { parsePlanOutput, parseStructuredPlan, resolvePlanTools } from '@nexus/shared/plan';
import { setup } from './helpers.ts';

const json = (tasks: unknown[]) => '```json\n' + JSON.stringify({ tasks }) + '\n```';

describe('structured prompt → tasks (no AI)', () => {
  it('parses headings by name or area, criteria, options and dependencies', () => {
    const r = parseStructuredPlan(`Notas soltas antes do primeiro título são ignoradas.
## Nova (Marketing)
- Plano de lançamento: público, canais e calendário
  - Calendário em tabela
  prioridade: alta
## Engenharia
- API de login — endpoint POST /login
  ferramentas: Read, Edit, Bash, WebFetch
  depois de: 1
## Fulano
- Ignorada
`);
    expect(r.tasks).toHaveLength(2);
    expect(r.tasks[0]).toMatchObject({ assigneeId: 'nova', title: 'Plano de lançamento', description: 'público, canais e calendário', acceptanceCriteria: ['Calendário em tabela'], priority: 'high' });
    expect(r.tasks[1]).toMatchObject({ assigneeId: 'orion', title: 'API de login', dependsOn: [0] });
    expect(r.errors).toEqual([{ line: 10, message: 'Funcionário não reconhecido: "Fulano"' }]);
    expect(resolvePlanTools('orion', r.tasks[1]!.tools)).toEqual(['Read', 'Edit', 'Bash']); // WebFetch is never granted
    expect(resolvePlanTools('iris', [])).not.toContain('Figma'); // Figma only when named
  });
  it('reports tasks without an employee and invalid dependencies', () => {
    expect(parseStructuredPlan('- tarefa solta').errors[0]?.message).toMatch(/sem funcionário/);
    expect(parseStructuredPlan('## Orion\n- Primeira tarefa\n  depois de: 2').errors[0]?.message).toMatch(/Dependência inválida/);
  });
  it('validates Atlas output strictly', () => {
    expect(parsePlanOutput('sem json').ok).toBe(false);
    expect(parsePlanOutput(json([{ assigneeId: 'ghost', title: 'Xyz' }])).ok).toBe(false);
    expect(parsePlanOutput(json([{ assigneeId: 'orion', title: 'Xyz', dependsOn: [0] }])).ok).toBe(false);
    expect(parsePlanOutput(json([{ assigneeId: 'orion', title: 'Xyz' }]))).toMatchObject({ ok: true });
  });

  it('bulk creation never approves: drafts, or awaiting approval when submitted', () => {
    const { nexus, project, db } = setup();
    const tasks = nexus.createTasksBulk({ projectId: project.id, submit: true, model: 'sonnet', tasks: parseStructuredPlan('## Lyra\n- Logotipo: SVG\n## Hermes\n- Proposta comercial\n  depois de: 1').tasks });
    expect(tasks.map((t) => [t.assigneeId, t.status])).toEqual([['lyra', 'awaiting_approval'], ['hermes', 'awaiting_approval']]);
    expect(tasks[0]!.scope.tools).toEqual(['Read', 'Glob', 'Grep', 'Write', 'Edit', 'Skill']);
    expect(db.$client.prepare('select depends_on_id as d from task_dependencies where task_id = ?').get(tasks[1]!.id)).toEqual({ d: tasks[0]!.id });
    const drafts = nexus.createTasksBulk({ projectId: project.id, submit: false, model: 'sonnet', tasks: parseStructuredPlan('## Nova\n- Copy da landing').tasks });
    expect(drafts[0]!.status).toBe('draft');
    expect(() => nexus.createTasksBulk({ projectId: project.id, submit: false, model: 'sonnet', tasks: [{ ...drafts[0]!, assigneeId: 'nova', dependsOn: [0], tools: [], acceptanceCriteria: [], objective: '', expectedResult: '', description: '', priority: 'medium', complexity: 'M', title: 'abc' }] })).toThrow(/posterior/);
  });
});

describe('Atlas planning (one approved AI execution)', () => {
  it('nothing runs before approval; approval with the company closed does not run either', () => {
    const { nexus, project, runtime } = setup();
    const p = nexus.createPlanRequest({ projectId: project.id, title: 'Lançamento', prompt: 'Planejar o lançamento do produto X.', model: 'haiku' });
    expect(p.status).toBe('pending');
    expect(() => nexus.startPlan(p.id)).toThrow(/aprovado/);
    nexus.decideApproval(p.id, 'approve');
    expect(runtime.started).toHaveLength(0);
    expect(nexus.plans()[0]!.payload.planState).toBe('approved');
    expect(() => nexus.startPlan(p.id)).toThrow(); // company closed
  });

  it('runs Atlas without tools after approval and turns the answer into proposals awaiting approval', async () => {
    const { nexus, project, runtime, open } = setup();
    open();
    const p = nexus.createPlanRequest({ projectId: project.id, title: 'Lançamento', prompt: 'Planejar o lançamento do produto X.', model: 'haiku' });
    nexus.decideApproval(p.id, 'approve_with_restrictions', '', 'Sem custos');
    expect(runtime.started).toHaveLength(1);
    const run = runtime.started[0]!;
    expect(run.spec).toMatchObject({ agentId: 'atlas', kind: 'planning', scope: { tools: [], maxTurns: 1, model: 'haiku' } });
    expect(run.spec.prompt).toMatch(/Planejar o lançamento/);
    expect(run.spec.prompt).toMatch(/Restrições do CEO: Sem custos/);
    expect(nexus.plans()[0]!.payload.planState).toBe('running');
    const text = json([
      { assigneeId: 'nova', title: 'Plano de campanha', acceptanceCriteria: ['Calendário'], tools: ['Read', 'Write', 'Bash'] },
      { assigneeId: 'orion', title: 'Landing page', dependsOn: [0] },
    ]);
    run.h.onExit({ status: 'completed', summary: text.slice(0, 10), text, exitCode: 0 });
    const plan = nexus.plans()[0]!;
    expect(plan.payload).toMatchObject({ planState: 'completed', error: null });
    const ids = plan.payload.createdTaskIds as string[];
    expect(ids).toHaveLength(2);
    const [a, b] = ids.map((id) => nexus.task(id));
    expect(a).toMatchObject({ assigneeId: 'nova', status: 'awaiting_approval', createdBy: 'atlas' });
    expect(a!.scope.tools).toEqual(['Read', 'Write']); // Bash is not in Nova's allowlist
    expect(b).toMatchObject({ assigneeId: 'orion', status: 'awaiting_approval' });
    expect(runtime.started).toHaveLength(1); // proposals are not executed
  });

  it('invalid answers create nothing; cancel and restart are handled', async () => {
    const { nexus, project, runtime, open } = setup();
    open();
    const p = nexus.createPlanRequest({ projectId: project.id, title: 'Plano', prompt: 'Qualquer pedido longo o bastante.', model: 'sonnet' });
    nexus.decideApproval(p.id, 'approve');
    runtime.started[0]!.h.onExit({ status: 'completed', summary: 'Desculpe', text: 'Desculpe, não sei.', exitCode: 0 });
    expect(nexus.plans()[0]!.payload).toMatchObject({ planState: 'failed', createdTaskIds: [] });

    const q = nexus.createPlanRequest({ projectId: project.id, title: 'Plano 2', prompt: 'Outro pedido longo o bastante.', model: 'sonnet' });
    nexus.decideApproval(q.id, 'approve');
    await nexus.cancelPlan(q.id);
    expect(runtime.started[1]!.cancelled).toBe(true);
    expect(nexus.plans().find((x) => x.id === q.id)!.payload.planState).toBe('cancelled');

    const r = nexus.createPlanRequest({ projectId: project.id, title: 'Plano 3', prompt: 'Mais um pedido longo o bastante.', model: 'sonnet' });
    await nexus.cancelPlan(r.id);
    expect(nexus.plans().find((x) => x.id === r.id)).toMatchObject({ status: 'revoked', payload: { planState: 'cancelled' } });
  });
});

describe('projects: more than one, pasted paths, folder creation', () => {
  it('creates several projects; accepts quoted paths; creates the folder only when asked; explains refusals', async () => {
    const { nexus } = setup();
    const os = await import('node:os');
    const fs = await import('node:fs');
    const path = await import('node:path');
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-proj-'));
    const mk = (name: string, localPath = '', createDir = false) => nexus.createProject({ name, description: '', objective: '', type: 'web', stack: '', localPath, repository: '', priority: 'medium', restrictions: '', memberIds: ['atlas'], createDir });
    mk('Segundo');
    mk('Terceiro', `"${base}\\"`);
    const target = path.join(base, 'novo-app');
    expect(() => mk('Quarto', target)).toThrow(/não existe/);
    expect(fs.existsSync(target)).toBe(false);
    const p = mk('Quarto', target, true);
    expect(fs.statSync(target).isDirectory()).toBe(true);
    expect(p.localPath).toBe(target);
    expect(() => mk('Ruim', 'projetos/x', true)).toThrow(/absoluto/);
    expect(() => mk('Ruim', path.parse(base).root)).toThrow(/raiz do disco/);
  });
});
