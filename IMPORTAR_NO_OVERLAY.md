# Importar a atualização Modu v4

1. Extraia este ZIP.
2. Importe/substitua os arquivos preservando exatamente os caminhos.
3. Faça commit no GitHub, publique novamente no modd.io e rode o teste do SDK antes de considerar a atualização finalizada.

Arquivos: `sim.ts`, `classic-physics.ts`, `client/main.ts`, `client/modu-engine-bridge.ts`, `client/classic-script-registry.ts`, `engine/modu-engine-runtime.ts`, `engine/modu-game-systems.ts`, `engine/classic-legacy-data.ts`, `engine/MODU_ENGINE_INTEGRATION.md`, `README.md` e `MIGRACAO_SCRIPTS.md`.

O que muda: renderização dos tiles sem emendas, remoção dos círculos de jogador, solver OBB/SAT, hitbox girada, inventário ativo e projéteis de Scanner/Vaccine sincronizados. O relatório distingue as rotinas portadas dos scripts que continuam apenas preservados.
