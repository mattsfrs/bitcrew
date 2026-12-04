# Arquitetura — Bitcrew (status: servidor + UI base **implementados**; engine 3D e hooks **planejados**)

> Desvio do plano: o runtime vive em `apps/server/src/runtime/` (não em `packages/runtime`) até haver um segundo consumidor.

## Visão geral
Monorepo npm workspaces, 100% local, sem cloud.

```
apps/
  server/   Node 24 + Fastify + better-sqlite3 + Drizzle + Zod   (127.0.0.1:4317)
  web/      Vite + React + TypeScript + Tailwind + shadcn/ui + Zustand
            └─ office/  React Three Fiber + Drei + three (engine 3D)
packages/
  shared/   tipos, schemas Zod, catálogo de eventos, máquina de estados
  runtime/  Agent Runtime Adapter (claude-cli | external-monitor | simulation | api[desabilitado])
scripts/    poc-runtime.mjs, hooks/nexus-hook.mjs
data/       nexus.db (SQLite), backups/
```

## Camadas do servidor
| Módulo | Responsabilidade |
|---|---|
| Company & Shift | Estados da empresa, jornada (≤4 h/dia persistidas), relógio determinístico |
| Approval Engine | Aprovações vinculadas a (tarefa, agente, projeto, escopo-hash, jornada); histórico auditável; agentes não têm rota para aprovar |
| Execution Gate | Função pura `canExecute(ctx)` chamada imediatamente antes de cada spawn; qualquer falha bloqueia |
| Execution Queue | Fila persistente FIFO por prioridade, concorrência ≤ 2 |
| Process Manager | `spawn` sem shell, timeout, cancelamento por árvore (`taskkill /T /F` no Windows), registro de PID |
| Runtime Adapter | Monta flags a partir do escopo aprovado; parse de stream-json; normaliza eventos |
| Hook Receiver | `POST /hooks/:event` só de 127.0.0.1 com token local efêmero por execução; PreToolUse revalida escopo |
| Event Bus | Eventos com id, ts, tipo, origem, agente, projeto, tarefa, sessão, payload sanitizado, correlation id; persistência antes do broadcast |
| SSE | `GET /events/stream` com `Last-Event-ID` (reconexão + deduplicação) |
| Audit | Append-only de toda decisão do CEO e ação sensível |

## Fluxo de execução
```
CEO aprova → approvals(row) → queue.enqueue → gate.canExecute() ─✗→ blocked + evento
                                                   └✓→ processManager.spawn(claude -p --agent X …)
stream-json/hook → adapter.normalize → eventBus.publish → SQLite → SSE → store (Zustand) → visual state machine → personagem 3D
```

## Engine 3D (apps/web/office)
Scene Manager · OrthographicCamera isométrica (45°/35.264°, rotação 90°) · Pixel pass (render em resolução interna + upscale nearest; UI HTML fora do canvas permanece nítida) · Asset Library voxel procedural (InstancedMesh, atlas de paleta 1 textura) · Navigation Grid 2D sobre o piso + A* · Interaction points / reservas · Character rig voxel (partes articuladas, animações procedurais por keyframes) · Visual State Machine (estado operacional → comportamento) **separada** de movimento decorativo · Cutaway de paredes por orientação da câmera · Presets gráficos Baixa/Média/Alta/Ultra · `frameloop="demand"` quando ocioso e pausa com `document.hidden`.

## Decisões (ADRs a registrar em company/knowledge/adrs)
1. CLI headless em vez do Agent SDK (política de login de terceiros).
2. Vite + Fastify em vez de Next.js (processos de longa duração + SSE).
3. SSE em vez de WebSocket.
4. Assets voxel procedurais originais (licença limpa, controle artístico, leve para GPU modesta).
