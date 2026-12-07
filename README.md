# Pandemic.io — Classic Revival (modd.io SDK)

A revival build of the classic **Pandemic.io** based on the original JSON backup supplied for this project. The current `main` branch was a movement-only arena prototype; this version replaces that prototype with the classic city map, a deterministic outbreak simulation, responders, and containment tools.

## What is restored in this build

- The original **61 × 57** Tiled map and all five original layers: `floor`, `floor2`, `debris`, `walls`, and `trees`.
- The original **44 debris objects**, tile IDs, tileset metadata, unit/item/projectile catalog and all **54 legacy script definitions** kept in the backup JSON.
- Classic-style opening briefing (15 seconds), **125 civilians**, and **4 initial infected**.
- Infection spread, symptoms/scanning, recoveries/deaths, temporary immunity, mask protection and a research-to-cure objective.
- Five response tools inspired by the original item catalog: Scanner, Vaccine, Cleaner, Blower, and Baseball Bat.
- Map-aware movement, synced players and civilians, a minimap on wider screens, and SDK touch controls.
- A Modu-compatible data bridge (`client/modu-engine-bridge.ts`) that maps the classic JSON-style structures to the Modu Engine v2.0 data model while letting modd.io's simulation remain authoritative.
- A music toggle and proximity-triggered audio cues using local, self-hosted WAV files.
- A complete URL manifest (`assets/classic/media-manifest.json`) covering original audio, tilesheets, sprites and other linked media.

The old game data is preserved unchanged at `assets/classic/pandemic-io-original.json`; the runtime rebuild focuses on the central infection/containment loop instead of pretending every old Taro action block can run unchanged in the new SDK.

## Controls

| Control | Action |
|---|---|
| W, A, S, D / arrow keys | Move |
| Mouse | Aim |
| Left mouse button | Use selected tool |
| 1–5 | Select tool |
| Q | Cycle tool |
| E | Quick cure a nearby infected civilian, or yourself if infected |
| M | Toggle mask |
| Hold R | Research the universal cure |

The game is playable with touch controls supplied by `@moddio/client/browser` as well.

## Original assets without Node.js

The game archive contains local fallback images/audio so it can load without requesting cross-site media. To replace those fallbacks with the original public assets referenced by the classic JSON, open `tools/download-original-assets.html` in Edge or Chrome and click **Download original assets ZIP**. This runs entirely in your browser; Node.js and external JavaScript libraries are not required.

When `pandemic-original-assets.zip` finishes downloading, extract it into the root of this `pandemic-io-revival` folder and allow the files to merge/overwrite. It includes the original map atlas, character/prop/medical/illness artwork, shared map tilesets, background music, and symptom sounds. The helper records any source that could not be fetched in `assets/classic/original-assets-report.json`.

Only local same-origin paths are used by the game at runtime, so the modd.io CSP does not need to allow `cache.modd.io` or another external host. Node.js is only needed if you choose to run the SDK locally with `npm run dev`, `npm run test`, or `npm run play`; you can instead import the project and test on modd.io.

## Importing manually

1. Download and extract this ZIP.
2. Import the files and folders into your `sfalite/pandemic-io` repository, replacing the old arena prototype files where paths match.
3. Make sure `assets/classic/pandemic-io-original.json` and the new `client/` files are included; do not copy only `sim.ts`.
4. Run the SDK test before publishing the release.

No files were committed to your GitHub repository as part of this work.

## Compatibility notes

- `sim.ts` uses `@moddio/sim` and is the only multiplayer authority. The renderer never changes synced gameplay state.
- The supplied classic JSON and URL manifest are preserved for reference. The runtime never requests those external URLs; use the browser-only asset helper to package available original files locally.
- The migration bridge preserves the legacy structure and exposes a Modu-shaped manifest for assets/entity metadata. The classic script action trees are archived intact, but all 54 old Taro scripts are **not** automatically executable by the new SDK. The infection and cure loop is implemented directly in the deterministic sim.
- This project has not been published and has not changed the GitHub repository automatically.


## CSP and startup-state fixes

- All image/audio resources used by the client point to local same-origin files. No `cache.modd.io` or other external media URL is assigned to an `Image` or `Audio` object.
- `game.onFrame` validates the synchronized state before reading `players`, `civilians`, `round`, or calling `mergeSelf`, so initial null/partial frames show a connection message instead of throwing on every frame.
- The bundled PNG/WAV files are fallbacks until you run the browser-only helper. The resulting asset ZIP preserves the original downloaded file bytes for sources that return successfully.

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
