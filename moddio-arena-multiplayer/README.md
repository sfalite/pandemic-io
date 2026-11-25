# Pandemic.io — migração para o SDK atual do modd.io

Esta é uma primeira conversão jogável do JSON clássico para o SDK atual, usando a API documentada de `defineSim` e `playInWorker`. O JSON de origem está em `source/pandemic-io-original.json`; o mapa Tiled é extraído em `client/map-data.ts`, com a grade de colisão real embutida em `sim.ts`.

## Rodar

Requer Node.js 22+ e acesso ao npm. Dentro desta pasta:

```bash
npm install
npx moddio dev
npx moddio test
npx moddio play --players 2 --seconds 20
```

Não execute `publish` até validar visualmente e passar `moddio test`.

## O que já foi convertido nesta versão

- Multiplayer SDK com estado determinístico, entrada tipada e simulação a 20 ticks/s.
- Mapa original 61×57 e colisão derivada da camada `walls`; camadas `floor`, `walls`, `trees` e objetos de destroços preservados para renderização.
- 125 civis, escolha determinística do paciente inicial, incubação, sintomas, nuvens de transmissão, transmissão por proximidade, recuperação, imunidade e contagens.
- Contagem regressiva, partida de 300 segundos, mutações, aumento de infectividade/letalidade, progresso de cura e condições de fim.
- Jogadores multiplayer, movimento com colisão, saúde/respawn, máscara, scanner, pílulas, vacina, pesquisa e limpador.
- HUD responsivo e controles por teclado/toque.

## Limites conhecidos — não fingir que está 100% idêntico ainda

- O JSON exportado referencia tilesets e sons por URL, mas não inclui os arquivos binários. Por isso, a primeira renderização usa tiles simplificados coloridos, não os sprites originais. Os GIDs e posições do mapa são preservados em `client/map-data.ts`; as imagens devem ser adicionadas localmente para restaurar a arte original por causa do isolamento/CSP do modd.io.
- Os scripts clássicos de loja/inventário estão desativados nas configurações originais. Esta versão oferece um conjunto inicial limitado de itens para que as mecânicas principais sejam testáveis.
- As probabilidades e comportamentos mais complexos de cada projétil/ramo de ataque ainda precisam de comparação jogo-a-jogo com todas as árvores do JSON. Os itens e o ciclo epidemiológico estão implementados como uma primeira conversão funcional, não como equivalência perfeita de todos os 39 scripts.
- O SDK `moddio test` e a renderização no navegador ainda precisam ser executados no ambiente com dependências instaladas. Este ambiente não tem resolução DNS para baixar pacotes ou assets; portanto, não declaro os testes aprovados.

## Próxima validação

1. `npm install`
2. `npx moddio dev` e abrir dois jogadores para verificar sincronização, mapa e colisão.
3. `npx moddio test` e corrigir erros de tipagem/determinismo que aparecerem.
4. Restaurar tileset/som com arquivos locais antes de publicar.
