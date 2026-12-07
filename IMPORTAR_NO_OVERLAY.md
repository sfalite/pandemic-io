# Importar a integração Modu v3

1. Extraia este ZIP.
2. Importe/substitua os arquivos mantendo exatamente estes caminhos: `sim.ts`, `classic-physics.ts`, `client/main.ts`, `client/modu-engine-bridge.ts`, `client/classic-script-registry.ts`, `engine/classic-legacy-data.ts`, `engine/modu-engine-runtime.ts`, `engine/MODU_ENGINE_INTEGRATION.md` e `README.md`.
3. Commit no GitHub. Abra o modd.io, envie/publica a versão atualizada e execute `moddio test` (o teste do SDK) antes de confirmar o deploy.

## O que muda
- Os 54 scripts originais e suas árvores de ações/condições ficam disponíveis ao modelo Modu.
- Os scripts nativos mapeados são acionados pelos triggers originais (início, entrada/saída, frameTick e secondTick).
- O jogador tem colisão orientada com os NPCs e o sprite é rotacionado segundo a mira.

## Limite
Nem todo bloco Taro antigo tem uma implementação nativa. O registro marca os ports existentes e mantém os demais blocos preservados para migração futura. A rede/simulação autoritativa continua sendo a do modd.io; este pacote não substitui o servidor multiplayer do modd.io pela rede independente da Modu Engine.
