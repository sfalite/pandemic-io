# Importar a atualização Modu v5

1. Extraia o ZIP.
2. Importe/substitua os arquivos mantendo exatamente os caminhos.
3. Faça commit no GitHub, publique novamente no modd.io e rode o teste do SDK antes de considerar a atualização finalizada.

O pacote inclui os módulos oficiais pedidos em `engine/modu-vendor/engine/core/`, os adaptadores `engine/modu-actor-runtime.ts`, `engine/modu-engine-runtime.ts`, `engine/modu-game-systems.ts`, os arquivos da simulação/renderização e os relatórios.

O interpretador antigo é parcial, não universal: ele executa os tipos de ação/função implementados; os tipos restantes são contados pelos diagnósticos `getInterpreterDiagnostics`. As verificações desta página são estáticas, não equivalem a executar o jogo dentro do modd.io.
