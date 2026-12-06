# Pandemic.io — Classic Revival (modd.io SDK)

A revival build of the classic **Pandemic.io** based on the original JSON backup supplied for this project. The current `main` branch was a movement-only arena prototype; this version replaces that prototype with the classic city map, a deterministic outbreak simulation, responders, and containment tools.

## What is restored in this build

- The original **61 × 57** Tiled map and all five original layers: `floor`, `floor2`, `debris`, `walls`, and `trees`.
- The original **44 debris objects**, tile IDs, tileset metadata, unit/item/projectile catalog and all **54 legacy script definitions** kept in the backup JSON.
- Classic-style opening briefing (15 seconds), **125 civilians**, and **4 initial infected**.
- Infection spread, symptoms/scanning, recoveries/deaths, temporary immunity, mask protection and a research-to-cure objective.
- Five response tools inspired by the original item catalog: Scanner, Vaccine, Cleaner, Blower, and a Care Beacon that temporarily reduces spread around the player.
- Map-aware movement, synced players and civilians, a minimap on wider screens, and SDK touch controls.
- A Modu-compatible data bridge (`client/modu-engine-bridge.ts`) that maps the classic JSON-style structures to the Modu Engine v2.0 data model while letting modd.io's simulation remain authoritative.

The old game data is preserved unchanged at `reference/pandemic-io-original.json` (outside `assets/`, so it is not served as a public runtime asset); the runtime rebuild focuses on the central infection/containment loop instead of pretending every old Taro action block can run unchanged in the new SDK.

## More original media and asset extraction

The package now extracts the original map tilesheet metadata, character/prop sprite references, background music, and symptom sound cues. In the game, use **ORIGINAL AUDIO** in the right panel to enable/disable the soundtrack and symptom sounds; audio begins only after a click because browsers require a user gesture.

The exact source inventory is in `assets/classic/media-manifest.json`, and `assets/classic/legacy-script-index.json` lists all 54 legacy scripts with their triggers and action/condition counts. The full original JSON remains unchanged under `reference/` rather than the public runtime `assets/` directory.

To copy selected media into local files before publishing (recommended if the sandbox blocks cross-origin assets), run from the project root:

```bash
node tools/download-classic-assets.mjs
```

The downloader uses only built-in Node.js APIs. The source files could be inspected during this build, but the binary files themselves could not be bundled directly into this ZIP, so the folder includes the downloader and a local-first runtime fallback rather than pretending the original media bytes are already embedded. More notes about the supplied Braains.io JavaScript files are in `engine/BRAAINSIO_RUNTIME_NOTES.md`.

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

## Run and test

Requires the modern modd.io SDK tooling and Node.js version supported by the current modd.io docs.

```bash
npm install
npm run dev
```

Open two player tabs to test synchronized movement, infection and tools. Before publishing:

```bash
npm run test
npm run play
```

If the JavaScriptCore/SpiderMonkey engines are not installed for deterministic testing yet, run the SDK's `npx moddio engines` command once and then repeat `npm run test`.

## Importing manually

1. Download and extract this ZIP.
2. Import the files and folders into your `sfalite/pandemic-io` repository, replacing the old arena prototype files where paths match.
3. Make sure `reference/pandemic-io-original.json` and the new `client/` files are included; do not copy only `sim.ts`.
4. Run the SDK test before publishing the release.

No files were committed to your GitHub repository as part of this work.

## Compatibility notes

- `sim.ts` uses `@moddio/sim` and is the only multiplayer authority. The renderer never changes synced gameplay state.
- The renderer prefers local media files in `assets/classic/media/`, then tries the source URLs from the original JSON. If the sandbox blocks those hosts, map/character drawings fall back to procedural art; to include the original binary media in the published build, run `node tools/download-classic-assets.mjs` first. This ZIP has the manifest and downloader, but not the binary image/audio files themselves.
- The migration bridge preserves the legacy structure and exposes a Modu-shaped manifest for assets/entity metadata. The classic script action trees are archived intact, but all 54 old Taro scripts are **not** automatically executable by the new SDK. The infection and cure loop is implemented directly in the deterministic sim.
- This project has not been published and has not changed the GitHub repository automatically.
