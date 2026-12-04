# Direção de Arte (rascunho para validação no vertical slice)

- **Estilo**: diorama voxel refinado em câmera ortográfica isométrica; pixel art 3D (render em resolução interna ~1/3, upscale nearest, outline de profundidade discreto — **outline ainda não implementado**). Não fotorrealista, não low-poly liso.
- **Escala**: 1 tile = 1 m = 16 voxels. Personagem ≈ 33 voxels (implementado) de altura (cabeça grande, proporção chibi ~1:2.5) para leitura a distância.
- **Paleta do mundo**: madeira quente (#B07A4A/#8A5A34), piso claro (#E8DCC4), concreto (#9AA3AD), verdes de planta (#5E9E4F/#3F7A3A), luz âmbar (#FFD59A). Cada departamento com material de piso próprio (implementado: Produto carpete azul-ardósia; Design madeira clara; Engenharia tábua de madeira do vertical slice aprovado — o piso técnico grafite planejado não foi usado; QA vinílico verde-sálvia; CEO tábua escura + tapete; Copa ladrilho xadrez; Banheiros azulejo claro; Lounge carpete bege; Recepção pedra clara).
- **Personagens**: Atlas (castanho, blazer azul/violeta) · Iris (cabelo curto rosa-violeta, jaqueta estampada, brincos) · Orion (moletom azul-grafite, óculos, headphone) · Sentinel (camisa verde-escura, colete grafite, crachá).
- **Luz**: hemisférica suave + direcional quente com sombra (Alta+), emissivos em monitores e luminárias; AO baked por vértice no voxel (barato na GPU).
- **UI 2D**: dark (#101419) nítida fora do canvas; fonte pixel só para marca e placas do escritório.
- **Proibido**: cubos genéricos sem silhueta, gradientes pesados, bloom excessivo, assets de terceiros sem licença.
- **Aguardando**: imagem de referência CodeTown (D4) para composição da interface.
