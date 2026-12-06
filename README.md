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
- Background music from the original export with a music toggle, plus proximity-triggered cough/sneeze/death cues using original sound URLs.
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

## Assets and running without Node.js on your PC

You do **not** need Node.js just to import this project or use the original-media references. The browser loads the classic public music, sound, sprite and tilesheet URLs directly. Click **MUSIC OFF** in the game's header to enable or disable the background track; browsers require this click before starting music.

The full list of asset URLs and their original JSON locations is in `assets/classic/media-manifest.json`. No local media-download command is included or required.

Node.js is only needed if you choose to run the modd.io SDK locally with `npm run dev`, `npm run test`, or `npm run play`. If you import the files through your GitHub/modd.io workflow, you can skip those local commands and test the game on the platform.

## Importing manually

1. Download and extract this ZIP.
2. Import the files and folders into your `sfalite/pandemic-io` repository, replacing the old arena prototype files where paths match.
3. Make sure `assets/classic/pandemic-io-original.json` and the new `client/` files are included; do not copy only `sim.ts`.
4. Run the SDK test before publishing the release.

No files were committed to your GitHub repository as part of this work.

## Compatibility notes

- `sim.ts` uses `@moddio/sim` and is the only multiplayer authority. The renderer never changes synced gameplay state.
- The classic music, sound, tile and sprite assets are referenced by their public HTTPS URLs as recorded in the original JSON. If the platform blocks a host or a source asset is removed, its original media may not play or render; tiles and characters have procedural fallbacks.
- The migration bridge preserves the legacy structure and exposes a Modu-shaped manifest for assets/entity metadata. The classic script action trees are archived intact, but all 54 old Taro scripts are **not** automatically executable by the new SDK. The infection and cure loop is implemented directly in the deterministic sim.
- This project has not been published and has not changed the GitHub repository automatically.
