# Extracted classic content inventory

The original JSON backup is preserved unchanged at `reference/pandemic-io-original.json`.

- Map: 61 × 57 tiles, 64 × 64 pixels per tile, 5 original layers and 44 debris objects.
- Map tilesheet: 1728 × 1280 pixels, 27 columns and 540 tiles. The renderer uses `data.map.tilesets[0]`, which is the city map atlas; the generic top-level tileset list in the backup is a separate list.
- Original definitions detected: 54 scripts, 8 unit types, 10 item types, 8 projectile types, 56 variables and 5 attribute definitions.
- Soundtrack and symptom cues are indexed in `media-manifest.json`. The client uses the original background track plus cough/sneeze/vomit cues when enabled by the player. The `images` array in the old JSON also contains sound-like URLs, so it is not treated as a list of PNG/JPEG images by the new runtime.
- `legacy-script-index.json` lists each original script ID, name, triggers, and the number of top-level actions/conditions. Exact legacy action trees remain available in `pandemic-io-original.json`.
- The selected media are loaded from local project paths first. When local files have not yet been downloaded, the runtime tries the source URLs; depending on platform content-security and CORS rules those remote fallbacks may not load.
