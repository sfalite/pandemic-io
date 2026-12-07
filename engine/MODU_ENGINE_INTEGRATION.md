# Modu Engine integration boundary

The official Modu Engine repository is available at https://github.com/moddio/modu-engine. Its `GameMigrator` data model is v2.0-shaped (`settings`, `map`, `entities`, `scripts`, `variables`, `attributes`, and `assets`). The bridge in `client/modu-engine-bridge.ts` exposes that structure and contains a generic converter for a full legacy JSON object. A compact manifest built from the supplied Pandemic.io backup is used by the renderer for entity, sprite and tileset metadata.

## Why this project does not start Modu's separate room server

A published modd.io SDK game has to use its deterministic `sim.ts` as the room's source of truth. The Modu Engine repository also contains its own game/session/server transport architecture. Starting both multiplayer authorities in the restricted modd.io game frame would mean two copies of the world and is not a valid integration.

For that reason, this package uses the modd.io SDK for networking and authoritative gameplay, and a Modu-compatible migration/model bridge for the classic data. This is an intentional compatibility boundary, not a claim that the entire Modu Engine runtime is bundled here. A full Modu renderer/server replacement would need a supported platform integration point from modd.io, not an extra client websocket.

The complete original JSON remains unmodified in `assets/classic/pandemic-io-original.json` so future migration work can map more of its 54 Taro scripts one by one.

## Active Modu-compatible integration (generated v3)

- `engine/classic-legacy-data.ts` contains the useful original JSON data tables and all 54 legacy script trees, while the large Tiled map stays in the existing map module.
- `engine/modu-engine-runtime.ts` indexes the original script triggers in stable order and dispatches supported native gameplay ports. The active `gameStart`, `playerJoinsGame`, `playerLeavesGame`, `frameTick`, and `secondTick` hooks now pass through this runtime.
- The player–civilian contact solver treats the mouse-aimed player body as an oriented rectangle and resolves overlap with living NPCs without moving actors through wall tiles. The renderer rotates the player's sprite from the same aim value.
- The original action trees are preserved in the Modu manifest. Not every legacy UI, admin, chat, or Taro action block has a native port; unsupported blocks remain explicitly marked instead of being falsely reported as executed.

The modd.io SDK remains the room authority and renderer host. The independent Modu Engine server/network/renderer is not started in the same room because that would create competing simulation authorities.

## Integração Modu v4: entidades, projéteis e física

- `engine/modu-game-systems.ts` fornece modelos ativos para Unit, Player, Item, Projectile e Inventory. O inventário acompanha as cinco ferramentas e sincroniza quantidades com o estado autoritativo.
- Scanner e Vaccine passam a gerar projéteis sincronizados na simulação: eles avançam em ticks fixos, colidem com civis vivos e aplicam a leitura/cura no impacto; uma vacina perdida ou usada num civil não infectado devolve a dose.
- A física dos detritos usa Separating Axis Theorem (OBB/SAT), correção ponderada por massa, restituição, fricção e rotação. O sprite e a hitbox retangular do jogador usam a direção da mira sincronizada.
- A renderização desativa suavização e sobrepõe levemente os tiles vizinhos para eliminar emendas de 1 px em zooms fracionários. Foram removidos o círculo de contorno e a aura circular do jogador.
- O manifesto Modu inclui tabelas originais de Unit/Item/Projectile/Player/BodyType e scripts globais e aninhados. A rede autoritativa continua sendo a do modd.io; scripts Taro de UI/admin/chat sem equivalente nativo seguem identificados como pendentes.

## Integração Modu v5: atributos, IA, hitboxes e scripts antigos

- `engine/modu-vendor/engine/core/` traz os módulos TypeScript oficiais solicitados, incluindo CoordinateUtils, Engine, GameDenormalizer, GameLoader/GameMigrator, GameMode, LocalGameSession, Clock, transporte em memória, protocolo, compressão, snapshots, sincronização temporal, EventEmitter, mapas, Pathfinding, geometria e os `index.ts` originais. Os arquivos mantêm as estruturas de pasta para preservar imports relativos.
- `engine/modu-actor-runtime.ts` usa os `AttributeManager`, `AIComponent`, `Entity`, `Vec2`, `TileMap` e `Pathfinding` reais. A simulação de `@moddio/sim` continua sendo a única autoridade do mundo e da rede. `Engine`/`LocalGameSession`/transportes Modu ficam disponíveis como módulos, mas não iniciam uma segunda sala ao lado da do modd.io.
- Os atributos `health` e `speed` são carregados do JSON clássico. A velocidade efetiva do player e dos NPCs é calculada por `speed`; a saúde dos NPCs infectados decai no atributo `health`, e NPCs que chegam a zero disparam o bloco global de morte original.
- Os tamanhos/hitboxes de units, items e projectiles são lidos dos `body`/`bodies` clássicos em pixels. Player/Civilian mantêm hitbox física 40×40 e sprite 54×50; Scanner Projectile usa retângulo de 64×8; a colisão de projétil usa caixa rotacionada contra o círculo de unidade.
- `engine/modu-engine-runtime.ts` agora interpreta um subconjunto seguro de blocos globais e aninhados: condições, variáveis, atributos, chamadas de script, loops limitados, spawn/destruição de unidades/projéteis, itens, movimento e mensagens. Blocos de interface, admin, APIs de browser e funções desconhecidas não são fingidos: aparecem nos diagnósticos de ações/funções não suportadas.
