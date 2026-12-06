# Modu Engine integration boundary

The official Modu Engine repository is available at https://github.com/moddio/modu-engine. Its `GameMigrator` data model is v2.0-shaped (`settings`, `map`, `entities`, `scripts`, `variables`, `attributes`, and `assets`). The bridge in `client/modu-engine-bridge.ts` exposes that structure and contains a generic converter for a full legacy JSON object. A compact manifest built from the supplied Pandemic.io backup is used by the renderer for entity, sprite and tileset metadata.

## Why this project does not start Modu's separate room server

A published modd.io SDK game has to use its deterministic `sim.ts` as the room's source of truth. The Modu Engine repository also contains its own game/session/server transport architecture. Starting both multiplayer authorities in the restricted modd.io game frame would mean two copies of the world and is not a valid integration.

For that reason, this package uses the modd.io SDK for networking and authoritative gameplay, and a Modu-compatible migration/model bridge for the classic data. This is an intentional compatibility boundary, not a claim that the entire Modu Engine runtime is bundled here. A full Modu renderer/server replacement would need a supported platform integration point from modd.io, not an extra client websocket.

The complete original JSON remains unmodified in `assets/classic/pandemic-io-original.json` so future migration work can map more of its 54 Taro scripts one by one.
