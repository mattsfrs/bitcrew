import { expect, test, type Page } from '@playwright/test';

/** No test here approves anything or opens the company: those are CEO decisions, covered by Vitest at the service level. */
const ready = async (page: Page) => {
  await page.goto('/');
  await expect(page.getByRole('status', { name: /Empresa/ })).toBeVisible();
};

test('starts closed, clearly marked as simulation, nothing running', async ({ page }) => {
  await ready(page);
  await expect(page.getByText('Simulação — nenhum dado é real e nenhuma IA é usada')).toBeVisible();
  await expect(page.getByRole('status', { name: 'Empresa Fechada' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Abrir empresa' })).toBeVisible();
  const state = await page.request.get('/api/state').then((r) => r.json());
  expect(state.mode).toBe('demo');
  expect(state.company.status).toBe('closed');
  expect(state.running).toHaveLength(0);
});

test('every section opens from the header and from keys 1–7', async ({ page }) => {
  await ready(page);
  const sections: Array<[string, string, RegExp]> = [
    ['4', 'Painel', /^Painel$/], ['2', 'Tarefas', /^Tarefas$/], ['3', 'Aprovações', /Central de aprovações/],
    ['5', 'Reuniões', /^Reuniões$/], ['6', 'Conhecimento', /^Conhecimento$/], ['7', 'Relatórios', /^Relatórios$/],
  ];
  for (const [key, , heading] of sections) {
    await page.keyboard.press(key);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  }
  for (const [, label, heading] of sections) {
    await page.getByRole('navigation', { name: 'Seções' }).getByRole('button', { name: new RegExp(`^${label}`) }).click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  }
  await page.keyboard.press('1');
  await expect(page.locator('canvas').first()).toBeVisible();
});

test('dashboard shows real zeros and "Informação indisponível" instead of invented usage', async ({ page }) => {
  await ready(page);
  await page.keyboard.press('4');
  await expect(page.getByText('Tokens (oficial)')).toBeVisible();
  await expect(page.getByText('Informação indisponível').first()).toBeVisible();
});

test('a meeting request only creates a pending approval with its AI cost', async ({ page }) => {
  await ready(page);
  await page.keyboard.press('5');
  await page.getByRole('button', { name: 'Nova', exact: true }).first().click();
  await page.getByPlaceholder('Ex.: Kickoff do MVP').fill('Kickoff E2E');
  await page.locator('textarea').first().fill('Pauta de teste automatizado');
  await page.getByRole('group', { name: 'Participantes' }).getByRole('button', { name: 'Iris', exact: true }).click();
  await expect(page.getByText('2 execuções de IA')).toBeVisible();
  await page.getByRole('button', { name: 'Enviar para aprovação' }).click();
  await expect(page.getByText('Aguardando aprovação').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Iniciar reunião' })).toHaveCount(0);
  await page.keyboard.press('3');
  await expect(page.getByText('Reunião: Kickoff E2E')).toBeVisible();
  await expect(page.getByText(/2 execuções de IA, uma por vez/)).toBeVisible();
  const meetings = await page.request.get('/api/meetings').then((r) => r.json());
  expect(meetings[0].status).toBe('awaiting_approval');
  const state = await page.request.get('/api/state').then((r) => r.json());
  expect(state.running).toHaveLength(0);
});

test('knowledge base renders markdown read-only and refuses traversal', async ({ page }) => {
  await ready(page);
  await page.keyboard.press('6');
  await page.getByRole('button', { name: 'Política de Comunicação' }).click();
  await expect(page.getByRole('heading', { name: 'Política de Comunicação' })).toBeVisible();
  const r = await page.request.get('/api/knowledge/file?path=' + encodeURIComponent('../data/ceo.token'));
  expect(r.status()).toBe(400);
});

test('status report is generated without AI and opens in the reader', async ({ page }) => {
  await ready(page);
  await page.keyboard.press('7');
  await page.getByRole('button', { name: 'Gerar status' }).click();
  await expect(page.getByText(/Dados do banco de demonstração/)).toBeVisible();
});

const ensureProject = async (page: Page) => {
  const projects = await page.request.get('/api/projects').then((r) => r.json());
  if (!projects.length) {
    const r = await page.request.post('/api/projects', { data: { name: 'Projeto E2E', description: '', objective: '', type: 'web', stack: '', localPath: '', priority: 'medium', restrictions: '', memberIds: ['atlas', 'orion'] } });
    expect(r.ok()).toBe(true);
  }
};

test('tasks from a structured prompt: live preview, then created awaiting approval (no AI)', async ({ page }) => {
  await ensureProject(page);
  await ready(page);
  await page.keyboard.press('2');
  await page.getByRole('button', { name: 'Criar a partir de prompt' }).click();
  const dialog = page.getByRole('dialog', { name: 'Criar tarefas a partir de um prompt' });
  await dialog.locator('textarea').fill('## Fulano\n- x');
  await expect(dialog.getByLabel('Problemas no prompt')).toContainText('Funcionário não reconhecido');
  await expect(dialog.getByRole('button', { name: /^Criar/ })).toBeDisabled();
  await dialog.locator('textarea').fill('');
  await dialog.getByRole('button', { name: 'Usar exemplo' }).click();
  const preview = dialog.getByLabel('Prévia das tarefas');
  await expect(preview).toContainText('5 tarefa(s)');
  await expect(preview).toContainText('Lyra');
  await expect(preview).toContainText('depois de 2, 3');
  const before = (await page.request.get('/api/approvals?status=pending').then((r) => r.json())).length;
  await dialog.getByRole('button', { name: 'Criar 5 tarefas' }).click();
  await expect(dialog).toBeHidden();
  const pending = await page.request.get('/api/approvals?status=pending').then((r) => r.json());
  expect(pending.length - before).toBe(5);
  const state = await page.request.get('/api/state').then((r) => r.json());
  expect(state.running).toHaveLength(0);
});

test('asking Atlas to plan only creates a pending planning approval', async ({ page }) => {
  await ensureProject(page);
  await ready(page);
  await page.keyboard.press('2');
  await page.getByRole('button', { name: 'Criar a partir de prompt' }).click();
  const dialog = page.getByRole('dialog', { name: 'Criar tarefas a partir de um prompt' });
  await dialog.getByRole('tab', { name: /Pedir ao Atlas/ }).click();
  await expect(dialog.getByText('Consome 1 execução de IA do Atlas')).toBeVisible();
  await dialog.getByPlaceholder('Ex.: Lançamento da landing page').fill('Plano E2E');
  await dialog.locator('textarea').fill('Criar uma landing page simples com formulário de contato.');
  await dialog.getByRole('button', { name: 'Solicitar planejamento ao Atlas' }).click();
  await expect(dialog.getByText('Aguardando aprovação').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('3');
  await expect(page.getByText('Planejamento: Plano E2E')).toBeVisible();
  await expect(page.getByText('1 execução de IA, sem ferramentas')).toBeVisible();
  const plans = await page.request.get('/api/plans').then((r) => r.json());
  expect(plans[0].payload.planState).toBe('awaiting_approval');
  const state = await page.request.get('/api/state').then((r) => r.json());
  expect(state.running).toHaveLength(0);
});

test('several projects in a row: the form starts clean and errors stay visible in it', async ({ page }) => {
  await ready(page);
  const openForm = async () => {
    await page.getByRole('button', { name: /Novo projeto|Cadastrar primeiro projeto/ }).first().click();
    return page.getByRole('dialog', { name: 'Novo projeto' });
  };
  let d = await openForm();
  await d.getByLabel('Nome').fill('Projeto Um E2E');
  await d.getByRole('button', { name: 'Criar projeto' }).click();
  await expect(d).toBeHidden();
  d = await openForm();
  await expect(d.getByLabel('Nome')).toHaveValue('');
  await d.getByLabel('Nome').fill('Projeto Dois E2E');
  await d.getByLabel('Caminho local').fill('pasta-relativa');
  await d.getByRole('button', { name: 'Criar projeto' }).click();
  await expect(d.getByRole('alert')).toContainText('absoluto');
  await d.getByLabel('Caminho local').fill('');
  await d.getByRole('button', { name: 'Criar projeto' }).click();
  await expect(d).toBeHidden();
  const names = (await page.request.get('/api/projects').then((r) => r.json())).map((p: { name: string }) => p.name);
  expect(names).toEqual(expect.arrayContaining(['Projeto Um E2E', 'Projeto Dois E2E']));
});

test('manage projects: archive hides and restores; delete needs the exact name', async ({ page }) => {
  await ready(page);
  const name = `Temporário ${Date.now()}`;
  const r = await page.request.post('/api/projects', { data: { name, memberIds: ['atlas'] } });
  expect(r.ok()).toBe(true);
  await page.reload();
  const sidebar = page.locator('aside'); // not by role: an open dialog hides the rest of the page from the a11y tree
  await expect(sidebar.getByText(name)).toBeVisible();
  await page.getByRole('button', { name: 'Gerenciar projetos (arquivar ou excluir)' }).click();
  const d = page.getByRole('dialog', { name: 'Gerenciar projetos' });
  const row = d.getByRole('listitem').filter({ hasText: name });
  await row.getByRole('button', { name: 'Arquivar' }).click();
  await expect(row.getByText('Arquivado')).toBeVisible();
  await expect(sidebar.getByText(name)).toHaveCount(0);
  await row.getByRole('button', { name: 'Desarquivar' }).click();
  await expect(sidebar.getByText(name)).toBeVisible();
  await row.getByRole('button', { name: 'Excluir' }).click();
  const confirm = row.getByRole('button', { name: 'Excluir definitivamente' });
  await expect(confirm).toBeDisabled();
  await row.getByLabel('Nome do projeto para confirmar').fill(name);
  await confirm.click();
  await expect(d.getByRole('listitem').filter({ hasText: name })).toHaveCount(0);
  await expect(sidebar.getByText(name)).toHaveCount(0);
  const all = await page.request.get('/api/projects?include=all').then((x) => x.json());
  expect(all.some((p: { name: string }) => p.name === name)).toBe(false);
});

test('Jira settings (demo): saved without calling Jira, token never shown, stopped while closed', async ({ page }) => {
  await ready(page);
  const projects = await page.request.get('/api/projects').then((r) => r.json());
  if (!projects.length) await page.request.post('/api/projects', { data: { name: 'Projeto Jira E2E' } });
  await ready(page);
  await page.getByRole('button', { name: 'Configurações' }).click();
  const dialog = page.getByRole('dialog', { name: 'Configurações' });
  await expect(dialog.getByText('Jira Cloud', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Simulação: issues fictícias, sem chamar o Jira')).toBeVisible();
  await dialog.getByPlaceholder('https://suaempresa.atlassian.net').fill('https://demo.atlassian.net');
  await dialog.getByPlaceholder('voce@empresa.com').fill('demo@example.com');
  await dialog.getByPlaceholder('Cole o token aqui').fill('ATATT-e2e-fake-token-ABCD');
  await dialog.getByLabel('Ligada').check();
  await dialog.getByRole('button', { name: 'Testar conexão' }).click();
  await expect(page.getByText(/\[Simulação\] Conectado como/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(dialog.getByText('Parada (empresa fechada)')).toBeVisible();
  await expect(dialog.getByText(/Salvo: ••••ABCD/)).toBeVisible();
  const cfg = await page.request.get('/api/integrations/jira');
  const body = await cfg.text();
  expect(body).not.toContain('ATATT-e2e-fake-token-ABCD');
  expect((await cfg.json()).routes.map((r: { agentId: string }) => r.agentId)).toEqual(['iris', 'lyra']);
  // Company is closed: nothing was imported.
  expect((await cfg.json()).status.imported).toBe(0);
});
