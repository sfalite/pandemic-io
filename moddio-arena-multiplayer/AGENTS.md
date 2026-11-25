# Agent instructions — Pandemic.io SDK migration

- This is a migration of `source/pandemic-io-original.json`, not a new unrelated arena game.
- Read `tools/CONVERSION_NOTES.md` and `README.md` before changing behavior.
- Keep game rules in `sim.ts`; it must remain deterministic and serializable.
- In the sim, use `ctx.rng()`, `ctx.int()` and `ctx.frame`; do not use `Math.random`, `Date`, timers, network APIs or mutable module-level state.
- Iterate records in sorted key order when order can affect outcomes.
- Keep rendering and UI in `client/`; do not let the client decide infection, healing, death, cure progress or victory.
- Keep map GIDs in `client/map-data.ts` tied to the source Tiled export. Do not silently replace the map or collision grid.
- After every change, run `npx moddio test`; use `npx moddio play --players 2 --seconds 20` to smoke-test the browser view.
- The current build is a first playable migration, not an exact parity port of all legacy script branches. When implementing missing branches, inspect the original JSON tree and record fidelity gaps in README.
- Do not publish until the SDK tests pass and the original tileset/sound files are bundled locally.
