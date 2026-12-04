# ADR 0001 — Runtime via Claude Code CLI headless
Contexto: assinatura Pro; política do Agent SDK proíbe oferecer login claude.ai em produtos de terceiros.
Decisão: o servidor local invoca o CLI oficial `claude -p` por tarefa aprovada, sem API key no ambiente.
Consequências: sem streaming de raciocínio, uso do plano indisponível programaticamente; comercialização exigirá adapter com API key do cliente.
