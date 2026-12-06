# Modu Engine integration boundary

The official Modu Engine repository is available at https://github.com/moddio/modu-engine. Its `GameMigrator` data model is v2.0-shaped (`settings`, `map`, `entities`, `scripts`, `variables`, `attributes`, and `assets`). The bridge in `client/modu-engine-bridge.ts` exposes that structure and contains a generic converter for a full legacy JSON object. A compact manifest built from the supplied Pandemic.io backup is used by the renderer for entity, sprite and tileset metadata.

## Why this project does not start Modu's separate room server

A published modd.io SDK game has to use its deterministic `sim.ts` as the room's source of truth. The Modu Engine repository also contains its own game/session/server transport architecture. Starting both multiplayer authorities in the restricted modd.io game frame would mean two copies of the world and is not a valid integration.

For that reason, this package uses the modd.io SDK for networking and authoritative gameplay, and a Modu-compatible migration/model bridge for the classic data. This is an intentional compatibility boundary, not a claim that the entire Modu Engine runtime is bundled here. A full Modu renderer/server replacement would need a supported platform integration point from modd.io, not an extra client websocket.

The complete original JSON remains unmodified in `reference/pandemic-io-original.json` so future migration work can map more of its 54 Taro scripts one by one.

## Asset handling

The original map's own tileset URL is distinct from the top-level generic tileset list; the renderer now chooses `data.map.tilesets[0]` as the city atlas. The source inventory in `assets/classic/media-manifest.json` includes the tileset dimensions, map layers, the original soundtrack, three symptom cues and character/prop sprites. `client/classic-media.ts` prefers local relative paths and falls back to those source URLs. The selected original media can be copied into `assets/classic/media/` with `node tools/download-classic-assets.mjs`.

The Braains.io `main.js` / `__moddio/page.js` URLs were examined for general asset-loader and sandbox behavior only. Their minified bundles are not copied; the platform page wrapper is injected by modd.io, while this project keeps its own `client/main.ts` renderer and the SDK's `sim.ts` multiplayer simulation. See `BRAAINSIO_RUNTIME_NOTES.md`.
