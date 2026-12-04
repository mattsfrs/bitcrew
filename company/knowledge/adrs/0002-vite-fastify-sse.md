# ADR 0002 — Vite + Fastify + SSE em vez de Next.js
Contexto: processos filhos de longa duração, gate sempre ativo, eventos unidirecionais.
Decisão: SPA Vite/React + servidor Fastify em 127.0.0.1 + SSE com Last-Event-ID.
Consequências: dois processos em dev (`npm run dev`); sem SSR (desnecessário localmente).
