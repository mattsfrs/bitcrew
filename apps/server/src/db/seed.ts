import { AGENT_TOOL_ALLOWLIST, CHARACTERS, DEPARTMENTS, POLICY } from '@nexus/shared';
import type { DB } from './client.ts';
import * as s from './schema.ts';

export const COMPANY_ID = 'nexus';

/** Idempotent seed: inserts the founding company, departments and the employees if absent; agent tool allowlists are re-synced. */
export function seed(db: DB, now = Date.now()): void {
  db.transaction((tx) => {
    tx.insert(s.companies)
      .values({ id: COMPANY_ID, name: 'Bitcrew — AI Software House', status: 'closed', createdAt: now, updatedAt: now })
      .onConflictDoNothing()
      .run();

    const settings: Record<string, unknown> = {
      'shift.maxDailyMs': POLICY.maxDailyShiftMs,
      'shift.maxConcurrency': POLICY.maxConcurrency,
      'shift.autoClose': true,
      'shift.autoRestart': false,
      'runtime.apiEnabled': false,
      'approvals.required': true,
      'git.commitPolicy': 'approval_required',
      'ui.language': 'pt-BR',
      'graphics.quality': 'medium',
    };
    for (const [key, value] of Object.entries(settings)) {
      tx.insert(s.companySettings).values({ companyId: COMPANY_ID, key, value, updatedAt: now }).onConflictDoNothing().run();
    }

    const departments = DEPARTMENTS.map((d) => ({ ...d }));
    for (const d of departments) tx.insert(s.departments).values(d).onConflictDoNothing().run();

    const agents = [
      {
        id: 'atlas', name: 'Atlas', role: 'Chief of Staff / Senior Product Manager', departmentId: 'product',
        personality: ['Estratégico', 'Organizado', 'Objetivo', 'Analítico', 'Responsável', 'Orientado a resultados'],
        responsibilities: ['Discovery', 'Requisitos e PRDs', 'Histórias e critérios de aceitação', 'Roadmap e backlog', 'Quebra em tarefas', 'Riscos', 'Relatórios executivos'],
        skills: ['nexus-product-discovery', 'nexus-prd', 'nexus-planning', 'nexus-executive-report'],
        forbiddenTools: ['Bash', 'WebFetch', 'WebSearch', 'NotebookEdit'], accentColor: '#7C8CF8',
      },
      {
        id: 'iris', name: 'Iris', role: 'Senior Product Designer', departmentId: 'design',
        personality: ['Criativa', 'Detalhista', 'Inovadora', 'Crítica', 'Empática', 'Orientada à experiência'],
        responsibilities: ['UX Research', 'Arquitetura da informação', 'User flows e wireframes', 'UI e Design Systems', 'Acessibilidade', 'Design QA'],
        skills: ['nexus-ux-audit', 'nexus-design-system', 'nexus-figma', 'nexus-documentation'],
        forbiddenTools: ['Bash', 'WebFetch', 'WebSearch', 'NotebookEdit'], accentColor: '#E879C6',
      },
      {
        id: 'orion', name: 'Orion', role: 'Senior Full Stack Developer / Tech Lead', departmentId: 'engineering',
        personality: ['Analítico', 'Pragmático', 'Técnico', 'Disciplinado', 'Orientado à qualidade'],
        responsibilities: ['Arquitetura', 'Frontend e backend', 'APIs e bancos de dados', 'Testes unitários', 'Correção de bugs', 'Documentação técnica'],
        skills: ['nexus-architecture', 'nexus-development', 'nexus-testing', 'nexus-documentation'],
        forbiddenTools: ['WebFetch', 'WebSearch', 'NotebookEdit'], accentColor: '#60A5FA',
      },
      {
        id: 'sentinel', name: 'Sentinel', role: 'Senior QA Engineer / Security Analyst', departmentId: 'quality',
        personality: ['Investigativo', 'Independente', 'Criterioso', 'Metódico', 'Orientado à prevenção'],
        responsibilities: ['Code review', 'Testes funcionais, integração, regressão e e2e', 'Acessibilidade', 'Segurança', 'Validação de critérios de aceitação'],
        skills: ['nexus-code-review', 'nexus-security-review', 'nexus-testing'],
        forbiddenTools: ['Write', 'Edit', 'NotebookEdit', 'WebFetch', 'WebSearch'], accentColor: '#4ADE80',
      },
      {
        id: 'nova', name: 'Nova', role: 'Head de Marketing', departmentId: 'marketing',
        personality: ['Comunicativa', 'Estratégica', 'Criativa', 'Orientada a dados', 'Orientada ao cliente'],
        responsibilities: ['Posicionamento e mensagem', 'Personas', 'Planos de campanha', 'Calendário de conteúdo', 'Copy e SEO on-page', 'Análise de métricas fornecidas'],
        skills: ['nexus-marketing', 'nexus-documentation'],
        forbiddenTools: ['Bash', 'WebFetch', 'WebSearch', 'NotebookEdit'], accentColor: '#FB923C',
      },
      {
        id: 'lyra', name: 'Lyra', role: 'Designer Gráfica', departmentId: 'design',
        personality: ['Visual', 'Precisa', 'Curiosa', 'Detalhista', 'Conceitual'],
        responsibilities: ['Identidade visual', 'Logotipos e ícones em SVG', 'Paletas e tipografia', 'Guias de marca', 'Peças gráficas e para redes'],
        skills: ['nexus-brand-design', 'nexus-design-system'],
        forbiddenTools: ['Bash', 'WebFetch', 'WebSearch', 'NotebookEdit'], accentColor: '#FACC15',
      },
      {
        id: 'hermes', name: 'Hermes', role: 'Head de Negócios', departmentId: 'business',
        personality: ['Pragmático', 'Analítico', 'Negociador', 'Orientado a valor', 'Atento a riscos'],
        responsibilities: ['Modelo de negócio', 'Análise de mercado com dados fornecidos', 'Precificação', 'Propostas comerciais', 'Business case e indicadores'],
        skills: ['nexus-business-analysis', 'nexus-executive-report'],
        forbiddenTools: ['Bash', 'WebFetch', 'WebSearch', 'NotebookEdit'], accentColor: '#2DD4BF',
      },
    ] as const;

    for (const a of agents) {
      tx.insert(s.agents)
        .values({
          ...a,
          personality: [...a.personality],
          responsibilities: [...a.responsibilities],
          skills: [...a.skills],
          forbiddenTools: [...a.forbiddenTools],
          allowedTools: [...AGENT_TOOL_ALLOWLIST[a.id]],
          preferredModel: 'sonnet',
          agentFile: `.claude/agents/${a.id}.md`,
          active: true,
          createdAt: now,
        })
        // Tool allowlist and skills follow the code (policy), not the stored row: keep them in sync.
        .onConflictDoUpdate({ target: s.agents.id, set: { allowedTools: [...AGENT_TOOL_ALLOWLIST[a.id]], skills: [...a.skills] } })
        .run();
    }

    const characters = CHARACTERS;
    for (const [agentId, c] of Object.entries(characters)) {
      tx.insert(s.characterProfiles).values({ agentId, palette: { ...c.palette }, traits: { ...c.traits } }).onConflictDoNothing().run();
    }

    const stations = [
      { id: 'ws-atlas', agentId: 'atlas', departmentId: 'product', label: 'Estação do Atlas', gridX: 4, gridZ: 4, facing: 0 },
      { id: 'ws-iris', agentId: 'iris', departmentId: 'design', label: 'Estação da Iris', gridX: 12, gridZ: 4, facing: 0 },
      { id: 'ws-orion', agentId: 'orion', departmentId: 'engineering', label: 'Estação do Orion', gridX: 4, gridZ: 12, facing: 0 },
      { id: 'ws-sentinel', agentId: 'sentinel', departmentId: 'quality', label: 'Estação do Sentinel', gridX: 12, gridZ: 12, facing: 0 },
      { id: 'ws-nova', agentId: 'nova', departmentId: 'marketing', label: 'Estação da Nova', gridX: 4, gridZ: 20, facing: 0 },
      { id: 'ws-lyra', agentId: 'lyra', departmentId: 'design', label: 'Estação da Lyra', gridX: 14, gridZ: 4, facing: 0 },
      { id: 'ws-hermes', agentId: 'hermes', departmentId: 'business', label: 'Estação do Hermes', gridX: 6, gridZ: 4, facing: 0 },
    ];
    for (const w of stations) tx.insert(s.workstations).values(w).onConflictDoNothing().run();
  });
}
