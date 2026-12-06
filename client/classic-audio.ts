import { CLASSIC_MEDIA } from "./classic-media.js";

type SoundId = "cough" | "sneeze" | "vomit";
type AudioTrack = {
  element: HTMLAudioElement;
  sources: string[];
  sourceIndex: number;
  wantsPlay: boolean;
};

function makeTrack(sources: string[], volume: number, loop = false): AudioTrack | null {
  const valid = sources.filter(Boolean);
  if (!valid.length) return null;
  const element = new Audio();
  element.crossOrigin = "anonymous";
  element.preload = "none";
  element.volume = Math.max(0, Math.min(1, volume));
  element.loop = loop;
  const track: AudioTrack = { element, sources: valid, sourceIndex: 0, wantsPlay: false };
  const loadCurrent = () => {
    element.src = track.sources[track.sourceIndex];
    element.load();
  };
  element.addEventListener("error", () => {
    if (track.sourceIndex + 1 >= track.sources.length) return;
    track.sourceIndex++;
    loadCurrent();
    if (track.wantsPlay) void element.play().catch(() => undefined);
  });
  loadCurrent();
  return track;
}

function playTrack(track: AudioTrack | null): void {
  if (!track) return;
  track.wantsPlay = true;
  void track.element.play().catch(() => {
    if (track.sourceIndex + 1 < track.sources.length) {
      track.sourceIndex++;
      track.element.src = track.sources[track.sourceIndex];
      track.element.load();
      void track.element.play().catch(() => undefined);
    }
  });
}

export function createClassicAudio() {
  let enabled = false;
  let music: AudioTrack | null = null;
  const effects: Record<SoundId, AudioTrack | null> = { cough: null, sneeze: null, vomit: null };
  let nextEffectAt = 0;

  function ensureTracks(): void {
    if (!music) {
      music = makeTrack([CLASSIC_MEDIA.music.localPath, CLASSIC_MEDIA.music.sourceUrl], CLASSIC_MEDIA.music.volume, true);
    }
    if (!effects.cough) {
      effects.cough = makeTrack([CLASSIC_MEDIA.sounds.cough.localPath, CLASSIC_MEDIA.sounds.cough.sourceUrl], CLASSIC_MEDIA.sounds.cough.volume);
    }
    if (!effects.sneeze) {
      effects.sneeze = makeTrack([CLASSIC_MEDIA.sounds.sneeze.localPath, CLASSIC_MEDIA.sounds.sneeze.sourceUrl], CLASSIC_MEDIA.sounds.sneeze.volume);
    }
    if (!effects.vomit) {
      effects.vomit = makeTrack([CLASSIC_MEDIA.sounds.vomit.localPath, CLASSIC_MEDIA.sounds.vomit.sourceUrl], CLASSIC_MEDIA.sounds.vomit.volume);
    }
  }

  function setEnabled(value: boolean): boolean {
    enabled = value;
    ensureTracks();
    if (enabled) {
      playTrack(music);
    } else if (music) {
      music.wantsPlay = false;
      music.element.pause();
    }
    return enabled;
  }

  function playSymptom(symptom: string): void {
    if (!enabled) return;
    const now = performance.now();
    if (now < nextEffectAt) return;
    let track: AudioTrack | null = null;
    if (symptom === "cough") track = effects.cough;
    else if (symptom === "sneeze") track = effects.sneeze;
    else if (symptom === "vomit") track = effects.vomit;
    if (!track) return;
    nextEffectAt = now + 1800;
    // A symptom effect is one-shot, so rewind it before replaying.
    try { track.element.currentTime = 0; } catch {}
    playTrack(track);
  }

  return {
    get enabled() { return enabled; },
    setEnabled,
    playSymptom,
  };
}
