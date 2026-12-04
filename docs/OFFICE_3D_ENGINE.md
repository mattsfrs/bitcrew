# Motor do Escritório 3D

> Descreve somente o que existe em `apps/web/src/office/`. Fase 3 (vertical slice) aprovada pelo CEO; Fase 4 (escritório completo) construída, **aguardando revisão artística do CEO**.

## Arquivos
| Arquivo | Papel |
|---|---|
| `voxel.ts` | Primitiva `box()` em voxels (16 voxels = 1 tile = 1 m); `buildVoxels()` funde caixas em **2 geometrias** (sólida Lambert + emissiva Basic) com cor por vértice, sombreamento por face e AO na base. |
| `models.ts` | Biblioteca voxel original: pisos (tábuas, ladrilhos, carpete), mesas, cadeiras, estantes, rack, plantas, quadros (kanban, moodboard), cavalete, pufes, arquivos, mesa de dispositivos, mesa executiva, sofá, mesa de reunião, TV, bancada de copa, geladeira, bebedouro, banquetas, vaso sanitário, pia com espelho, balcão de recepção, totem NEXUS, bancos, postes, arbustos. |
| `layout.ts` | **Planta do prédio** (30×18 tiles): salas, paredes com portas/janelas/aberturas, posicionamento dos móveis, jardim, luzes pontuais, malha de navegação, assentos e pontos de passeio. Fonte única de verdade para render e navegação. |
| `Room.tsx` (`Office`) | Renderiza base, pisos (1 geometria), paredes (cheia ou recortada), mobília **mesclada por sala**, decoração de parede (só quando a parede está cheia), jardim (oculto do lado da câmera) e nomes das salas. |
| `Lights.tsx` | Presets Manhã/Tarde/Noite, sol direcional com sombra cobrindo o prédio, 6 luzes pontuais. |
| `CameraRig.tsx` | Câmera ortográfica isométrica (azimute 45° + 90°·k, elevação atan(1/√2)), amortecimento, foco, pan limitado ao prédio. |
| `OfficeScene.tsx` | Canvas, controles (roda, arrastar, Q/E, +/−, 0), "Ir para" sala, modos de parede, nomes das salas, luz, qualidade, FPS, painel de prévia. |
| `Character.tsx`, `characterModel.ts`, `behaviour.ts`, `nav.ts` | Personagens articulados, animações procedurais, intenção visual a partir do status real, A* com reservas. |

## Planta
| Ala norte (z 0–8) | Corredor (z 8–10) | Ala sul (z 10–18) |
|---|---|---|
| Produto (Atlas) · Design (Iris) · Engenharia (Orion) · Qualidade (Sentinel) | bebedouro, plantas, passadeira | Sala do CEO · Reuniões · Copa · Banheiros · Lounge · Recepção (entrada principal) |

## Cutaway
- **Recorte** (padrão): paredes externas do fundo em altura total (com janelas e decoração); paredes internas e externas voltadas para a câmera viram muretas.
- **Altas**: paredes internas também em altura total (decoração das paredes internas aparece).
- **Baixas**: todas as paredes como muretas.
Funciona nas 4 rotações (testado).

## Personagens e comportamento
Cada funcionário tem mesa própria (`WORKSTATIONS`), um assento exclusivo na sala de reuniões e pontos de passeio (sala própria + copa, bebedouro, lounge). O que o personagem faz vem **só do status operacional real**: trabalhando → mesa (digitar/ler); “Em reunião” → sala de reuniões; aguardando aprovação/bloqueado → em pé com ícone; concluído → comemora; offline → ausente; disponível → passeio decorativo (não indica atividade de IA). Ao ficar online, o personagem entra pela recepção.

## Pixel art e desempenho
Resolução interna reduzida (`dpr = 1/pixel`) + `image-rendering: pixelated`, sem antialias nem tone mapping. Mobília estática mesclada por sala; ~40 draw calls de cenário.

| Preset | Pixel | Sombras |
|---|---|---|
| Baixa | 4× | desligadas |
| Média (padrão) | 3× | 1024 |
| Alta | 2× | 2048 |
| Ultra | 1,5× | 2048 |

**FPS medido (2026-12-03):** 60 FPS em Média e Alta numa **Intel HD 620** (GPU integrada desta máquina), com o painel do navegador visível porém pequeno (~500 px de largura). **Ainda não medido na GeForce 940MX nem em tela cheia** — use "Medir FPS" no escritório.

## Honestidade dos dados
Balões mostram a última mensagem de evento real. A prévia de animações é local, rotulada ("PRÉVIA VISUAL LOCAL — NÃO É ATIVIDADE REAL" e "[Prévia]"), não grava nada e não chama IA. Telas, TV e quadros mostram arte estática, nunca dados.

## Testes
`apps/web/test/nav.test.ts` (6) e `apps/web/test/layout.test.ts` (5): todas as mesas, assentos de reunião e pontos de passeio alcançáveis a partir da entrada; móveis dentro das salas; regras de cutaway.

## Limitações
Salas e posições estão em código (ainda não no banco). Sem outline de profundidade. Sem colisão entre personagens (cada um tem assento reservado, mas podem se cruzar no corredor).
