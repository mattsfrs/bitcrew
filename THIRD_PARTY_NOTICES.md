# Avisos de terceiros

A Bitcrew usa as bibliotecas e fontes abaixo em tempo de execução. Cada uma continua sob a própria licença; o texto completo de cada licença acompanha o pacote em `node_modules/<pacote>/LICENSE` após `npm install`. Ferramentas usadas só no desenvolvimento (Vite, TypeScript, Vitest, Playwright, Tailwind etc.) não são distribuídas no app.

## Servidor (`apps/server`)

| Pacote | Versão | Licença |
|---|---|---|
| fastify | 5.12.8 | MIT |
| @fastify/cors | 11.4.3 | MIT |
| better-sqlite3 | 13.2.0 | MIT |
| drizzle-orm | 0.45.4 | Apache-2.0 |
| nanoid | 6.0.2 | MIT |
| zod | 4.6.7 | MIT |

## Interface (`apps/web`)

| Pacote | Versão | Licença |
|---|---|---|
| react, react-dom | 19.3.1 | MIT |
| three | 0.187.0 | MIT |
| @react-three/fiber | 9.8.2 | MIT |
| @react-three/drei | 10.7.9 | MIT |
| @radix-ui/react-dialog, -dropdown-menu, -tabs, -tooltip | 1.x–2.x | MIT |
| zustand | 5.1.0 | MIT |
| clsx | 2.1.1 | MIT |
| tailwind-merge | 3.7.3 | MIT |
| lucide-react | 1.87.0 | ISC |

## Fontes

| Fonte | Pacote | Licença |
|---|---|---|
| Inter | @fontsource/inter 5.3.0 | SIL Open Font License 1.1 |
| JetBrains Mono | @fontsource/jetbrains-mono 5.3.0 | SIL Open Font License 1.1 |
| Pixelify Sans | @fontsource/pixelify-sans 5.3.0 | SIL Open Font License 1.1 |

## Arte

Personagens, móveis e cenário do escritório são gerados por código neste repositório (voxels/pixel art originais); não há imagens de terceiros.

## Claude Code

A Bitcrew não inclui nem redistribui o Claude Code. Ela chama o CLI oficial `claude` já instalado e autenticado pelo próprio usuário, sob os termos da Anthropic.
