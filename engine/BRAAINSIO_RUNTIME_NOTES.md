# Notes from the supplied Braains.io JavaScript URLs

These notes describe the loader/platform structure only; neither minified file is copied into this project.

## `main.js`

- The response is a large, bundled, minified runtime rather than a portable source project.
- Its asset loader builds a URL from a page/version asset base for relative names, caches `Image` objects in a `Map`, and reuses those images when rendering.
- The runtime requests its simulation and worker runtime relative to the current game page, then creates the worker runtime from the fetched code. This keeps the game version's runtime files together rather than pointing at another game's absolute origin.
- The bundle includes synchronization/render timing components such as world state, prediction, interpolation/playout and desync tracking. It is not useful to paste the entire bundle into Pandemic.io: the supported modd.io SDK already supplies its own simulation/network layer.

## `__moddio/page.js`

- This is platform page/bootstrap code for the sandboxed game frame, not the game's renderer or a library the game should import.
- It performs the `moddio:ready` / `moddio:ticket` handshake with the parent page, monitors sandbox/security-policy events, and applies platform protections around browser capabilities.
- It also handles browser-side image CORS defaults for images hosted by the current game origin. That is why this project prefers assets uploaded under its own `assets/` folder and sets CORS mode before attempting an optional source-URL fallback.
- Do not copy this file into the repository; modd.io provides its own page wrapper when the game is run.

## Result for Pandemic.io

The game uses `sim.ts` as the single source of truth for multiplayer, and the client loads the actual Pandemic.io map tilesheet, player/civilian sprites, background music and symptom cues from `client/classic-media.ts`. Local files take precedence; the public URLs are a fallback. `assets/classic/media-manifest.json` and `tools/download-classic-assets.mjs` contain the selected media inventory for a self-contained build.
