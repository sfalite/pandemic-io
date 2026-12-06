// Original asset locations are filled by tools/download-original-assets.html.
// Fallback WAV files remain bundled so the game still has sound if an original source is unavailable.
export const CLASSIC_MEDIA = {
  music: {
    background: "../pandemic-original-assets/assets/classic/media/pandemic-ambient-loop.mp3",
    fallback: "../assets/classic/media/pandemic-ambient-loop.wav"
  },
  sounds: {
    cough: "../pandemic-original-assets/assets/classic/media/cough.mp3",
    scream: "../pandemic-original-assets/assets/classic/media/scream.mp3",
    poo: "../pandemic-original-assets/assets/classic/media/poo.mp3",
    sneeze: "../pandemic-original-assets/assets/classic/media/sneeze.mp3",
    vomit: "../pandemic-original-assets/assets/classic/media/vomit.mp3",
    explosion: "../assets/classic/media/explosion.wav"
  },
  fallbacks: {
    cough: "../assets/classic/media/cough.wav",
    scream: "../assets/classic/media/scream.wav",
    poo: "../assets/classic/media/cough.wav",
    sneeze: "../assets/classic/media/sneeze.wav",
    vomit: "../assets/classic/media/cough.wav",
    explosion: "../assets/classic/media/explosion.wav"
  }
} as const;
