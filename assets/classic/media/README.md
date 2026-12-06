# Classic media folder

The game now prefers files in this folder and falls back to the public source URLs from the original JSON.

To make the package self-contained before publishing, run from the project root:

```bash
node tools/download-classic-assets.mjs
```

The script uses only Node's built-in `fetch` and writes the selected original map tilesheet, character/prop sprites, background music, and symptom sound cues here. It has no third-party dependencies. The files are not pre-populated in this ZIP because the file-transfer environment used for this build could inspect the public sources but could not retrieve their binary bytes directly.
