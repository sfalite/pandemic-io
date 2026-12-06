# Classic source and runtime media

`pandemic-io-original.json` is the preserved source export. `media-manifest.json` keeps the original asset URLs as archival metadata and maps the assets used by the current client to local paths.

The game client must not load media from `cache.modd.io`/other hosts: the modd.io Content Security Policy permits same-origin media, not arbitrary external asset hosts. The local tile atlas, player/civilian sprites, ambient WAV loop, and WAV effects in `media/` are rebuilt fallback assets, not exact copies of the remote originals.
