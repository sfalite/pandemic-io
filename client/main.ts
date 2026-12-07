import { playInWorker, canvas2d, controls, mergeSelf } from "@moddio/client/browser";
import { CLASSIC_MAP } from "./classic-map.js";
import { WALL_ROWS } from "./collision-grid.js";
import { CLASSIC_MEDIA } from "./classic-media.js";
import { CLASSIC_ENTITY_DATA } from "../classic-entity-data.js";
import { MODU_RUNTIME_MANIFEST } from "./modu-engine-bridge.js";

type Player = {
  id: string; name: string; unitTypeId: string; attributes?: Record<string, number>; health?: number; speed?: number; dead?: boolean; rotation: number; inventory: { capacity: number; selectedSlot: number; items: Array<{ id: string; itemTypeId: string; name: string; slot: number; quantity: number; selected: boolean }> }; x: number; y: number; move: [number, number]; aim: number; tool: number;
  fire: boolean; doses: number; cleanerCharges: number; blowerCharges: number; maskOn: boolean;
  infected: boolean; scans: number; cures: number;
};
type Civilian = {
  id: string; unitTypeId: string; attributes?: Record<string, number>; health?: number; speed?: number; aiState?: string; aiTargetId?: string | null; rotation: number; x: number; y: number; infected: boolean; dead: boolean; recovered: boolean;
  symptomatic: boolean; symptom: string; scannedUntil: number; illnessTicks: number;
};
type Pulse = { id: number; kind: string; x: number; y: number; radius: number; expiresAt: number };
type ModuProjectile = { id: string; entityKind: "projectile"; projectileTypeId: string; kind: "scanner" | "vaccine" | "legacy"; ownerPlayerId: string; x: number; y: number; vx: number; vy: number; radius: number; width?: number; height?: number; hitboxWidth?: number; hitboxHeight?: number; maxDistance: number; travelled: number; expiresAt: number };
type Debris = { id: string; gid: number; x: number; y: number; vx: number; vy: number; width: number; height: number; rotation: number; angularVelocity: number; density: number; friction: number; restitution: number; linearDamping: number; angularDamping: number };
type SterileZone = { id: number; x: number; y: number; radius: number; expiresAt: number };
type Round = {
  phase: "briefing" | "active" | "victory" | "overrun"; difficulty: string; infectionRate: number; lethality: number;
  elapsedFrames: number; cureProgress: number; cureDiscovered: boolean; infected: number; healthy: number;
  recovered: number; deaths: number; playerInfections: number; message: string; messageUntil: number;
};
type GameState = { players: Record<string, Player>; civilians: Record<string, Civilian>; items: WorldItem[]; debris: Debris[]; projectiles: ModuProjectile[]; pulses: Pulse[]; sterileZones: SterileZone[]; round: Round };
type WorldItem = { id: string; entityKind: "item"; itemTypeId: string; name: string; x: number; y: number; rotation: number; width: number; height: number; hitboxWidth: number; hitboxHeight: number; ownerPlayerId: string | null; attributes: Record<string, number> };
type Layer = { name: string; type: string; visible?: boolean; opacity?: number; data?: readonly number[]; objects?: Array<Record<string, number | string | boolean>>; width?: number; height?: number };

const TILE = CLASSIC_MAP.tileWidth;
const MAP_COLS = CLASSIC_MAP.width;
const MAP_ROWS = CLASSIC_MAP.height;
const WORLD_WIDTH = MAP_COLS * TILE;
const WORLD_HEIGHT = MAP_ROWS * TILE;
const TOOLS = ["Scanner", "Vaccine", "Cleaner", "Blower", "Baseball Bat"];
const PLAYER_SKIN_URL = "../assets/classic/media/player.png";
const CIVILIAN_SKIN_URL = "../assets/classic/media/civilian.png";
const MODU_SPRITES = Object.fromEntries(MODU_RUNTIME_MANIFEST.assets.images.map(asset => [asset.key, asset.url]));
const TILESET_DATA = CLASSIC_MAP.tilesets[0];

function requiredElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Pandemic.io is missing required element: ${selector}`);
  return element;
}

const canvas = requiredElement<HTMLCanvasElement>("#game-canvas");

// Temporary, visible proof that the Modu runtime is wired into this client build.
const moduRuntimePanel = document.createElement("aside");
moduRuntimePanel.id = "modu-runtime-proof-r3";
Object.assign(moduRuntimePanel.style, { position: "fixed", right: "12px", bottom: "68px", zIndex: "99999", maxWidth: "min(390px, calc(100vw - 24px))", maxHeight: "34vh", overflow: "auto", padding: "10px 12px", border: "1px solid #58e6a0", borderRadius: "10px", background: "rgba(6,18,15,.95)", color: "#e8fff0", font: "12px/1.45 ui-monospace, Consolas, monospace", boxShadow: "0 8px 28px rgba(0,0,0,.35)", pointerEvents: "none", whiteSpace: "pre-wrap" });
moduRuntimePanel.textContent = "MODU MODULAR R3\nWaiting for simulation diagnostics…";
document.body.appendChild(moduRuntimePanel);
function updateModuRuntimeProof(value: unknown): void {
  const state = value as any;
  const diag = state && typeof state === "object" ? state.legacyDiagnostics : undefined;
  if (!diag || diag.moduRuntimeBuildId !== "MODU-MODULAR-R3-2026-12-07") {
    moduRuntimePanel.style.borderColor = "#e9b35a";
    moduRuntimePanel.textContent = "CLIENT R3 LOADED\nSIM R3 NOT ACTIVE\nWaiting for matching diagnostics from sim.ts. If this remains, the published simulation is stale or the Security Check/build did not finish.";
    return;
  }
  const metrics = diag.liveModuleMetrics && typeof diag.liveModuleMetrics === "object" ? diag.liveModuleMetrics : {};
  const modules = Array.isArray(diag.activeModuModules) ? diag.activeModuModules : [];
  const inactive = Array.isArray(diag.availableButNotStarted) ? diag.availableButNotStarted : [];
  moduRuntimePanel.style.borderColor = diag.moduRuntimeStatus === "active" ? "#58e6a0" : "#e9b35a";
  moduRuntimePanel.textContent = "MODU MODULAR R3: " + String(diag.moduRuntimeStatus || "unknown").toUpperCase() +
    "\nBuild: MODU-MODULAR-R3-2026-12-07" +
    "\nModels — players " + (Number(metrics.playerModels) || 0) + ", NPCs " + (Number(metrics.unitModels) || 0) +
    "\nItems " + (Number(metrics.itemModels) || 0) + ", projectiles " + (Number(metrics.projectileModels) || 0) + ", props " + (Number(metrics.propModels) || 0) +
    "\nRegistry — unit types " + (Number(metrics.unitTypes) || 0) + ", item types " + (Number(metrics.itemTypes) || 0) +
    "\nInputs buffered " + (Number(metrics.inputBuffers) || 0) + ", input samples " + (Number(metrics.inputSamples) || 0) +
    "\nSnapshot entities " + (Number(metrics.snapshotEntities) || 0) + ", delta fields " + (Number(metrics.deltaFields) || 0) + ", nearby entities " + (Number(metrics.interestVisibleEntities) || 0) +
    "\nCombat events: damage " + (Number(metrics.damageEvents) || 0) + ", deaths " + (Number(metrics.deathEvents) || 0) +
    "\nProtocol round-trips " + (Number(metrics.protocolRoundTrips) || 0) + ", errors " + (Number(metrics.modelErrors) || 0) +
    "\nActive module adapters: " + modules.length + "\nKept but not started for compatibility: " + inactive.length;
}const status = requiredElement<HTMLDivElement>("#status");
const statusDot = requiredElement<HTMLDivElement>("#status-dot");
const playerCount = requiredElement<HTMLSpanElement>("#player-count");
const phaseLabel = requiredElement<HTMLDivElement>("#phase-label");
const difficultyEl = requiredElement<HTMLSpanElement>("#difficulty");
const infectedCount = requiredElement<HTMLSpanElement>("#infected-count");
const healthyCount = requiredElement<HTMLSpanElement>("#healthy-count");
const recoveredCount = requiredElement<HTMLSpanElement>("#recovered-count");
const deathCount = requiredElement<HTMLSpanElement>("#death-count");
const playerStatus = requiredElement<HTMLSpanElement>("#player-status");
const curePercent = requiredElement<HTMLSpanElement>("#cure-percent");
const cureBar = requiredElement<HTMLDivElement>("#cure-bar");
const objective = requiredElement<HTMLDivElement>("#objective");
const doseCount = requiredElement<HTMLSpanElement>("#dose-count");
const cleanerCount = requiredElement<HTMLSpanElement>("#cleaner-count");
const blowerCount = requiredElement<HTMLSpanElement>("#blower-count");
const maskStatus = requiredElement<HTMLSpanElement>("#mask-status");
const toast = requiredElement<HTMLDivElement>("#toast");
const connectionError = requiredElement<HTMLDivElement>("#connection-error");
const musicToggle = requiredElement<HTMLButtonElement>("#music-toggle");

const view = canvas2d(canvas);
const keys = controls(canvas, { buttons: [
  { key: "e", label: "Cure" }, { key: "q", label: "Tool" },
  { key: "m", label: "Mask" }, { key: "r", label: "Research" }
] });

function loadImage(url: string, fallbackUrl?: string): HTMLImageElement {
  const img = new Image();
  img.decoding = "async";
  let fallbackApplied = false;
  img.onerror = () => {
    if (fallbackUrl && !fallbackApplied && img.src !== fallbackUrl) {
      fallbackApplied = true;
      img.src = fallbackUrl;
    }
  };
  if (url) img.src = url;
  return img;
}
const tilesImage = loadImage("../assets/classic/media/tilesheet.png");
const playerImage = loadImage(PLAYER_SKIN_URL, MODU_SPRITES.player);
const civilianImage = loadImage(CIVILIAN_SKIN_URL, MODU_SPRITES.civilian);

// Local, same-origin audio files avoid the modd.io Content Security Policy blocking external media.
// The online original URLs remain in the archived manifest only; these bundled WAV files are local substitutes.
// Music starts only after a click because browsers generally block autoplay with sound.
const backgroundMusic = new Audio(CLASSIC_MEDIA.music.background);
backgroundMusic.loop = true;
backgroundMusic.volume = 0.32;
backgroundMusic.preload = "none";
let musicEnabled = false;
let audioUnlocked = false;
const soundPools = new Map<keyof typeof CLASSIC_MEDIA.sounds, HTMLAudioElement[]>();
const lastCivilianAudioState = new Map<string, string>();
let lastObservedPhase = "";
let lastSymptomSoundAt = 0;
let lastDeathSoundAt = 0;

function unlockAudio(): void { audioUnlocked = true; }
canvas.addEventListener("pointerdown", unlockAudio, { once: true });
window.addEventListener("keydown", unlockAudio, { once: true });
musicToggle.addEventListener("click", async () => {
  unlockAudio();
  if (musicEnabled) {
    backgroundMusic.pause();
    backgroundMusic.currentTime = 0;
    musicEnabled = false;
    musicToggle.textContent = "♫ MUSIC OFF";
    musicToggle.setAttribute("aria-pressed", "false");
    return;
  }
  try {
    await backgroundMusic.play();
    musicEnabled = true;
    musicToggle.textContent = "♫ MUSIC ON";
    musicToggle.setAttribute("aria-pressed", "true");
  } catch {
    // If the original MP3 has not been fetched yet, fall back to the bundled local loop.
    try {
      backgroundMusic.src = CLASSIC_MEDIA.music.fallback;
      backgroundMusic.load();
      await backgroundMusic.play();
      musicEnabled = true;
      musicToggle.textContent = "♫ MUSIC ON";
      musicToggle.setAttribute("aria-pressed", "true");
    } catch {
      musicEnabled = false;
      musicToggle.textContent = "♫ TRY AGAIN";
      musicToggle.setAttribute("aria-pressed", "false");
    }
  }
});

function playClassicSound(key: keyof typeof CLASSIC_MEDIA.sounds): void {
  if (!audioUnlocked) return;
  const source = CLASSIC_MEDIA.sounds[key];
  if (!source) return;
  let pool = soundPools.get(key);
  if (!pool) {
    pool = [];
    soundPools.set(key, pool);
  }
  let audio = pool.find(item => item.paused || item.ended);
  if (!audio && pool.length < 3) {
    audio = new Audio(source);
    audio.preload = "none";
    audio.volume = 0.58;
    audio.addEventListener("error", () => {
      if (audio && audio.dataset.fallbackApplied !== "true") {
        const fallback = CLASSIC_MEDIA.fallbacks[key];
        if (fallback && fallback !== audio.src) {
          audio.dataset.fallbackApplied = "true";
          audio.src = fallback;
          audio.load();
          if (audioUnlocked) void audio.play().catch(() => {});
        }
      }
    });
    pool.push(audio);
  }
  if (!audio) return;
  audio.currentTime = 0;
  void audio.play().catch(() => { /* The browser may still block audio until another user gesture. */ });
}

function updateClassicAudioEvents(state: GameState, localPlayer?: Player): void {
  if (lastObservedPhase === "briefing" && state.round.phase === "active") playClassicSound("explosion");
  lastObservedPhase = state.round.phase;
  if (!localPlayer) return;
  const now = performance.now();
  for (const id of Object.keys(state.civilians).sort()) {
    const civilian = state.civilians[id];
    const current = civilian.dead ? "dead" : civilian.infected && civilian.symptomatic
      ? `symptomatic:${civilian.symptom}` : civilian.infected ? "infected" : civilian.recovered ? "recovered" : "healthy";
    const previous = lastCivilianAudioState.get(id);
    lastCivilianAudioState.set(id, current);
    if (!previous || previous === current) continue;
    const nearby = Math.hypot(civilian.x - localPlayer.x, civilian.y - localPlayer.y) <= 520;
    if (!nearby) continue;
    if (current === "dead" && previous !== "dead" && now - lastDeathSoundAt > 1600) {
      lastDeathSoundAt = now;
      playClassicSound("scream");
    } else if (current.startsWith("symptomatic:") && !previous.startsWith("symptomatic:") && now - lastSymptomSoundAt > 2200) {
      lastSymptomSoundAt = now;
      const symptom = civilian.symptom.toLowerCase();
      if (symptom === "sneeze") playClassicSound("sneeze");
      else if (symptom === "vomit") playClassicSound("vomit");
      else if (symptom === "diarrhea" || symptom === "diarreia") playClassicSound("poo");
      else playClassicSound("cough");
    }
  }
}

let latestPlayer: Player | null = null;
let cameraX = WORLD_WIDTH / 2;
let cameraY = WORLD_HEIGHT / 2;
let cameraScale = 1;
let selectedTool = 0;
let lastToast = "";
let lastToastUntil = 0;
let lastMessageShown = "";
let lastMessageUntil = 0;
let mouseWorldX = cameraX;
let mouseWorldY = cameraY;
let lastUiPhase = "";

function held(key: string): boolean {
  const control = keys as unknown as { keys?: Set<string> | string[]; heldKeys?: Set<string> | string[] };
  const current = control.keys ?? control.heldKeys;
  if (current instanceof Set) return current.has(key);
  if (Array.isArray(current)) return current.includes(key);
  return false;
}
function setText(el: HTMLElement, value: string): void {
  if (el.textContent !== value) el.textContent = value;
}
function showToast(message: string, until = 0): void {
  lastToast = message;
  lastToastUntil = until;
  setText(toast, message);
  toast.classList.add("visible");
}
function selectTool(index: number): void {
  selectedTool = Math.max(0, Math.min(TOOLS.length - 1, index));
  document.querySelectorAll<HTMLButtonElement>("button.tool").forEach(button => {
    button.classList.toggle("selected", Number(button.dataset.tool) === selectedTool);
  });
}
document.querySelectorAll<HTMLButtonElement>("button.tool").forEach(button => {
  button.addEventListener("click", () => selectTool(Number(button.dataset.tool)));
});

function getCameraScale(): number {
  return Math.max(0.54, Math.min(1.0, view.width / 1150));
}
function clampCamera(): void {
  cameraScale = getCameraScale();
  const visibleWidth = view.width / cameraScale;
  const visibleHeight = view.height / cameraScale;
  cameraX = visibleWidth >= WORLD_WIDTH ? WORLD_WIDTH / 2 : Math.max(visibleWidth / 2, Math.min(WORLD_WIDTH - visibleWidth / 2, cameraX));
  cameraY = visibleHeight >= WORLD_HEIGHT ? WORLD_HEIGHT / 2 : Math.max(visibleHeight / 2, Math.min(WORLD_HEIGHT - visibleHeight / 2, cameraY));
}
function wallAt(tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= MAP_COLS || ty >= MAP_ROWS) return true;
  return WALL_ROWS[ty].charAt(tx) === "1";
}
function fallbackTile(ctx: CanvasRenderingContext2D, layerName: string, gid: number, x: number, y: number): void {
  if (layerName === "floor") {
    const colors = ["#405347", "#46594a", "#3e5145", "#4b5b4d", "#394b40", "#4a5548"];
    ctx.fillStyle = colors[Math.abs(gid) % colors.length];
    ctx.fillRect(x, y, TILE, TILE);
    ctx.strokeStyle = "#ffffff08";
    ctx.strokeRect(x + .5, y + .5, TILE - 1, TILE - 1);
    if (gid % 9 === 0) {
      ctx.fillStyle = "#71806b22";
      ctx.fillRect(x + 9, y + 13, 5, 3);
      ctx.fillRect(x + 37, y + 46, 8, 2);
    }
    return;
  }
  if (layerName === "walls") {
    ctx.fillStyle = "#151c1a";
    ctx.fillRect(x + 2, y + 4, TILE - 4, TILE - 4);
    ctx.fillStyle = gid % 4 === 0 ? "#686c62" : "#797b70";
    ctx.fillRect(x + 1, y + 1, TILE - 3, TILE - 5);
    ctx.fillStyle = "#a5a392";
    ctx.fillRect(x + 4, y + 4, TILE - 12, 5);
    ctx.fillStyle = "#424b43";
    ctx.fillRect(x + 5, y + 15, TILE - 15, TILE - 23);
    return;
  }
  if (layerName === "trees") {
    ctx.fillStyle = "#0c1b12aa";
    ctx.beginPath(); ctx.ellipse(x + 34, y + 40, 20, 17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#285b3c";
    ctx.beginPath(); ctx.ellipse(x + 30, y + 28, 22, 20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#3b754b";
    ctx.beginPath(); ctx.ellipse(x + 24, y + 23, 13, 11, -.3, 0, Math.PI * 2); ctx.fill();
  }
}
function drawTile(ctx: CanvasRenderingContext2D, layerName: string, rawGid: number, x: number, y: number, width: number = TILE, height: number = TILE): void {
  const gid = rawGid & 0x1fffffff;
  if (!gid) return;
  const index = gid - TILESET_DATA.firstGid;
  const canDrawAtlas = tilesImage.complete && tilesImage.naturalWidth > 0 && index >= 0 && index < TILESET_DATA.tileCount;
  if (!canDrawAtlas) {
    fallbackTile(ctx, layerName, gid, x, y);
    return;
  }
  const sx = (index % TILESET_DATA.columns) * TILESET_DATA.tileWidth;
  const sy = Math.floor(index / TILESET_DATA.columns) * TILESET_DATA.tileHeight;
  const flipH = (rawGid & 0x80000000) !== 0;
  const flipV = (rawGid & 0x40000000) !== 0;
  const flipD = (rawGid & 0x20000000) !== 0;
  if (!flipH && !flipV && !flipD) {
    ctx.drawImage(tilesImage, sx, sy, TILESET_DATA.tileWidth, TILESET_DATA.tileHeight, x, y, width, height);
    return;
  }
  ctx.save();
  ctx.translate(x + width / 2, y + height / 2);
  if (flipD) ctx.rotate(Math.PI / 2);
  ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
  ctx.drawImage(tilesImage, sx, sy, TILESET_DATA.tileWidth, TILESET_DATA.tileHeight, -width / 2, -height / 2, width, height);
  ctx.restore();
}
function visibleTileBounds(): { left: number; top: number; right: number; bottom: number } {
  return {
    left: Math.max(0, Math.floor((cameraX - view.width / (2 * cameraScale)) / TILE) - 1),
    top: Math.max(0, Math.floor((cameraY - view.height / (2 * cameraScale)) / TILE) - 1),
    right: Math.min(MAP_COLS - 1, Math.ceil((cameraX + view.width / (2 * cameraScale)) / TILE) + 1),
    bottom: Math.min(MAP_ROWS - 1, Math.ceil((cameraY + view.height / (2 * cameraScale)) / TILE) + 1)
  };
}
function drawTileLayer(ctx: CanvasRenderingContext2D, layer: Layer, bounds: ReturnType<typeof visibleTileBounds>): void {
  if (!layer.visible || layer.type !== "tilelayer" || !layer.data) return;
  const opacity = layer.opacity ?? 1;
  const left = bounds.left, right = bounds.right, top = bounds.top, bottom = bounds.bottom;
  ctx.save(); ctx.globalAlpha *= opacity;
  for (let ty = top; ty <= bottom; ty++) {
    const rowStart = ty * MAP_COLS;
    for (let tx = left; tx <= right; tx++) {
      const gid = layer.data[rowStart + tx] ?? 0;
      if (gid !== 0) { ctx.imageSmoothingEnabled = false; drawTile(ctx, layer.name, gid, tx * TILE, ty * TILE, TILE + 0.65, TILE + 0.65); }
      else if (layer.name === "floor") {
        ctx.fillStyle = "#35463a";
        ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
      }
    }
  }
  ctx.restore();
}
function drawObjectLayer(ctx: CanvasRenderingContext2D, layer: Layer, bounds: ReturnType<typeof visibleTileBounds>): void {
  if (!layer.visible || layer.type !== "objectgroup" || !layer.objects) return;
  const minX = bounds.left * TILE - 160, maxX = (bounds.right + 1) * TILE + 160;
  const minY = bounds.top * TILE - 160, maxY = (bounds.bottom + 1) * TILE + 160;
  for (const obj of layer.objects) {
    const x = Number(obj.x ?? 0), y = Number(obj.y ?? 0), w = Number(obj.width ?? TILE), h = Number(obj.height ?? TILE);
    if (x > maxX || x + w < minX || y > maxY || y + h < minY) continue;
    if (typeof obj.gid === "number") drawTile(ctx, layer.name, obj.gid, x, y - h, w, h);
    else {
      ctx.fillStyle = "#3b4037"; ctx.fillRect(x, y - h, w, h);
    }
  }
}
function drawDynamicDebris(ctx: CanvasRenderingContext2D, debris: Debris[]): void {
  for (const body of debris) {
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.rotation * Math.PI / 180);
    drawTile(ctx, "debris", body.gid, -body.width / 2, -body.height / 2, body.width, body.height);
    ctx.restore();
  }
}

function drawCity(ctx: CanvasRenderingContext2D, debris?: Debris[]): void {
  ctx.fillStyle = "#253329";
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  const bounds = visibleTileBounds();
  const layers = CLASSIC_MAP.layers as unknown as Layer[];
  for (const layer of layers) {
    if (layer.name === "trees") continue;
    if (layer.name === "debris" && debris && debris.length > 0) {
      drawDynamicDebris(ctx, debris);
      continue;
    }
    if (layer.type === "tilelayer") drawTileLayer(ctx, layer, bounds);
    else if (layer.type === "objectgroup") drawObjectLayer(ctx, layer, bounds);
  }
}
function drawCharacter(ctx: CanvasRenderingContext2D, x: number, y: number, img: HTMLImageElement, size: number, fallbackColor: string, isDead = false, spriteWidth = size, spriteHeight = size * 1.12, rotation = 0): void {
  if (isDead) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-.18);
    ctx.fillStyle = "#141916"; ctx.fillRect(-size * .52, -size * .17, size * 1.05, size * .36);
    ctx.fillStyle = "#626a61"; ctx.fillRect(-size * .43, -size * .12, size * .84, size * .24);
    ctx.restore(); return;
  }
  ctx.fillStyle = "#07100baa";
  ctx.beginPath(); ctx.ellipse(x + 2, y + size * .18, size * .43, size * .26, 0, 0, Math.PI * 2); ctx.fill();
  if (img.complete && img.naturalWidth > 0) {
    ctx.save();
    const spriteTop = y - spriteHeight * 0.62;
    ctx.translate(x, spriteTop + spriteHeight / 2);
    ctx.rotate(rotation);
    ctx.drawImage(img, -spriteWidth / 2, -spriteHeight / 2, spriteWidth, spriteHeight);
    ctx.restore();
  } else {
    ctx.fillStyle = fallbackColor;
    ctx.beginPath(); ctx.arc(x, y - size * .24, size * .22, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(x - size * .24, y - size * .05, size * .48, size * .53);
    ctx.strokeStyle = "#111913"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - size * .12, y + size * .42); ctx.lineTo(x - size * .2, y + size * .64);
    ctx.moveTo(x + size * .12, y + size * .42); ctx.lineTo(x + size * .2, y + size * .64); ctx.stroke();
  }
}
function drawHealthBar(ctx: CanvasRenderingContext2D, x: number, y: number, health: number, maxHealth: number): void {
  const width = 30, height = 4;
  const ratio = Math.max(0, Math.min(1, health / Math.max(1, maxHealth)));
  ctx.fillStyle = "#111b16dd"; ctx.fillRect(x - width / 2 - 1, y - 1, width + 2, height + 2);
  ctx.fillStyle = "#df6268"; ctx.fillRect(x - width / 2, y, width, height);
  ctx.fillStyle = ratio > 0.5 ? "#61e09a" : ratio > 0.25 ? "#f4c866" : "#ff747d";
  ctx.fillRect(x - width / 2, y, width * ratio, height);
}
function drawWorldEntities(ctx: CanvasRenderingContext2D, state: GameState): void {
  const frame = state.round.elapsedFrames;
  // Placeholder geometry follows each legacy item’s original dropped-body dimensions/hitbox.
  for (const item of state.items) {
    const width = Math.max(2, Number(item.width || item.hitboxWidth || 16));
    const height = Math.max(2, Number(item.height || item.hitboxHeight || 16));
    ctx.save(); ctx.translate(item.x, item.y); ctx.rotate(Number(item.rotation || 0));
    ctx.fillStyle = "#e8d9a7"; ctx.strokeStyle = "#fff0c6"; ctx.lineWidth = 1.5;
    ctx.fillRect(-width / 2, -height / 2, width, height); ctx.strokeRect(-width / 2, -height / 2, width, height);
    ctx.strokeStyle = "#8f7a46aa"; ctx.setLineDash([3, 3]); ctx.strokeRect(-item.hitboxWidth / 2, -item.hitboxHeight / 2, item.hitboxWidth, item.hitboxHeight); ctx.setLineDash([]);
    ctx.restore();
  }
  for (const zone of state.sterileZones) {
    ctx.fillStyle = "#70e6b20c"; ctx.strokeStyle = "#78e9b777"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.setLineDash([7, 7]); ctx.beginPath(); ctx.arc(zone.x, zone.y, zone.radius * .72, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const id of Object.keys(state.civilians).sort()) {
    const c = state.civilians[id];
    const knowsInfection = c.infected && (c.symptomatic || c.scannedUntil > frame);
    const baseColor = c.recovered ? "#55bd8f" : knowsInfection ? "#f05d69" : "#75b6dc";
    if (c.infected && c.symptomatic) {
      ctx.fillStyle = "#f05b6322"; ctx.beginPath(); ctx.arc(c.x, c.y, 35, 0, Math.PI * 2); ctx.fill();
    }
    if (c.dead) drawCharacter(ctx, c.x, c.y, civilianImage, 30, "#676d68", true);
    else {
      drawCharacter(ctx, c.x, c.y, civilianImage, 31, baseColor, false, CLASSIC_ENTITY_DATA.entities.civilian.dimensions.width, CLASSIC_ENTITY_DATA.entities.civilian.dimensions.height);
      const health = Number(c.attributes?.health ?? c.health ?? 100);
      if (health < 99.5) drawHealthBar(ctx, c.x, c.y - 34, health, 100);
    }
    if (knowsInfection) {
      ctx.strokeStyle = c.symptomatic ? "#ff747e" : "#ffc76b";
      ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(c.x, c.y - 2, 22, 0, Math.PI * 2); ctx.stroke();
      if (c.symptomatic) {
        ctx.fillStyle = "#f05d69"; ctx.beginPath(); ctx.arc(c.x + 16, c.y - 20, 4, 0, Math.PI * 2); ctx.fill();
      }
    } else if (c.scannedUntil > frame) {
      ctx.strokeStyle = "#8beac1"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(c.x, c.y - 2, 22, 0, Math.PI * 2); ctx.stroke();
    }
    if (c.scannedUntil > frame) {
      ctx.font = "10px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      ctx.fillStyle = "#101814"; ctx.fillText(c.id, c.x + 1, c.y - 26 + 1);
      ctx.fillStyle = knowsInfection ? "#ff9aa2" : "#d9ffec"; ctx.fillText(c.id, c.x, c.y - 26);
    }
  }
  for (const id of Object.keys(state.players).sort()) {
    const p = state.players[id];
    const isMe = id === latestPlayer?.id;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation + Math.PI / 2);
    drawCharacter(ctx, 0, CLASSIC_ENTITY_DATA.entities.player.dimensions.height * 0.12, playerImage, 38, isMe ? "#54d9a0" : "#b3a3e8", p.dead === true, CLASSIC_ENTITY_DATA.entities.player.dimensions.width, CLASSIC_ENTITY_DATA.entities.player.dimensions.height);
    ctx.restore();
    const aim = p.aim / 65535 * Math.PI * 2;
    const playerHealth = Number(p.attributes?.health ?? p.health ?? 100);
    if (playerHealth < 99.5) drawHealthBar(ctx, p.x, p.y - 39, playerHealth, 100);
    ctx.strokeStyle = isMe ? "#effff7b4" : "#dfd4ff77"; ctx.lineWidth = isMe ? 2.2 : 1.4;
    ctx.beginPath(); ctx.moveTo(p.x + Math.cos(aim) * 18, p.y + Math.sin(aim) * 18); ctx.lineTo(p.x + Math.cos(aim) * 40, p.y + Math.sin(aim) * 40); ctx.stroke();
    ctx.font = "bold 11px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
    ctx.fillStyle = "#101814"; ctx.fillText(p.name || "Responder", p.x + 1, p.y - 29 + 1);
    ctx.fillStyle = isMe ? "#edfff5" : "#eee7ff"; ctx.fillText(p.name || "Responder", p.x, p.y - 29);
    if (isMe && p.maskOn) {
      ctx.strokeStyle = "#8beac1"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y - 11, 7, .15, Math.PI - .15); ctx.stroke();
    }
  }
  for (const projectile of state.projectiles) {
    const width = Math.max(2, Number(projectile.width ?? projectile.radius * 2));
    const height = Math.max(2, Number(projectile.height ?? projectile.radius * 2));
    ctx.save(); ctx.translate(projectile.x, projectile.y); ctx.rotate(Math.atan2(projectile.vy, projectile.vx));
    ctx.fillStyle = projectile.kind === "vaccine" ? "#e8ffad" : projectile.kind === "legacy" ? "#c7d0c9aa" : "#8ef8df";
    ctx.strokeStyle = projectile.kind === "vaccine" ? "#ffffe0" : "#dafef7"; ctx.lineWidth = 1.5;
    ctx.fillRect(-width / 2, -height / 2, width, height); ctx.strokeRect(-width / 2, -height / 2, width, height); ctx.restore();
    if (projectile.kind !== "legacy") { ctx.globalAlpha = 0.48; ctx.beginPath(); ctx.moveTo(projectile.x - projectile.vx * 0.65, projectile.y - projectile.vy * 0.65); ctx.lineTo(projectile.x, projectile.y); ctx.stroke(); ctx.globalAlpha = 1; }
  }
  for (const pulse of state.pulses) {
    const left = Math.max(0, Math.min(1, (pulse.expiresAt - frame) / 34));
    const color = pulse.kind.includes("infected") || pulse.kind === "death" ? "#ff6876" : pulse.kind === "cure" ? "#74f2b1" : pulse.kind === "clean" ? "#7fe7d0" : pulse.kind === "air" ? "#a5dcff" : pulse.kind === "bat" ? "#ffe09a" : "#f5f2bb";
    ctx.globalAlpha = .2 + left * .6;
    ctx.strokeStyle = color; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(pulse.x, pulse.y, pulse.radius * (1.12 - left * .12), 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
}
function drawTreesOverlay(ctx: CanvasRenderingContext2D): void {
  const treeLayer = (CLASSIC_MAP.layers as unknown as Layer[]).find(layer => layer.name === "trees");
  if (!treeLayer) return;
  drawTileLayer(ctx, treeLayer, visibleTileBounds());
}
function drawMinimap(ctx: CanvasRenderingContext2D, state: GameState): void {
  if (view.width < 700) return; // keep the SDK touch buttons clear on narrow screens
  const miniW = view.width < 520 ? 96 : 132;
  const miniH = miniW * MAP_ROWS / MAP_COLS;
  const miniX = view.width - miniW - 14;
  const miniY = view.height - miniH - 65;
  ctx.save();
  ctx.fillStyle = "#0b1511ed"; ctx.fillRect(miniX - 5, miniY - 5, miniW + 10, miniH + 10);
  ctx.strokeStyle = "#c9f4dd44"; ctx.lineWidth = 1; ctx.strokeRect(miniX - 5, miniY - 5, miniW + 10, miniH + 10);
  const tw = miniW / MAP_COLS, th = miniH / MAP_ROWS;
  ctx.fillStyle = "#32483a"; ctx.fillRect(miniX, miniY, miniW, miniH);
  ctx.fillStyle = "#657168";
  for (let y = 0; y < MAP_ROWS; y++) for (let x = 0; x < MAP_COLS; x++) if (wallAt(x, y)) ctx.fillRect(miniX + x * tw, miniY + y * th, Math.max(.9, tw), Math.max(.9, th));
  for (const id of Object.keys(state.civilians)) {
    const c = state.civilians[id]; if (c.dead) continue;
    ctx.fillStyle = c.infected ? "#ff6976" : c.recovered ? "#65e6ad" : "#b6d8c2";
    ctx.fillRect(miniX + (c.x / WORLD_WIDTH) * miniW - .6, miniY + (c.y / WORLD_HEIGHT) * miniH - .6, 1.3, 1.3);
  }
  for (const id of Object.keys(state.players)) {
    const p = state.players[id]; ctx.fillStyle = id === latestPlayer?.id ? "#ffffff" : "#c2a8ff";
    ctx.beginPath(); ctx.arc(miniX + p.x / WORLD_WIDTH * miniW, miniY + p.y / WORLD_HEIGHT * miniH, id === latestPlayer?.id ? 3 : 2, 0, Math.PI * 2); ctx.fill();
  }
  if (latestPlayer) {
    const visibleW = view.width / cameraScale / WORLD_WIDTH * miniW;
    const visibleH = view.height / cameraScale / WORLD_HEIGHT * miniH;
    ctx.strokeStyle = "#effff8bb"; ctx.lineWidth = 1;
    ctx.strokeRect(miniX + cameraX / WORLD_WIDTH * miniW - visibleW / 2, miniY + cameraY / WORLD_HEIGHT * miniH - visibleH / 2, visibleW, visibleH);
  }
  ctx.restore();
}
function updateHud(state: GameState, me?: Player): void {
  const round = state.round;
  setText(playerCount, String(Object.keys(state.players).length));
  setText(difficultyEl, round.difficulty);
  setText(infectedCount, String(round.infected));
  setText(healthyCount, String(round.healthy));
  setText(recoveredCount, String(round.recovered));
  setText(deathCount, String(round.deaths));
  const percent = Math.max(0, Math.min(100, Math.round(round.cureProgress)));
  setText(curePercent, `${percent}%`);
  cureBar.style.width = `${percent}%`;
  if (me) {
    setText(playerStatus, me.infected ? "INFECTED" : me.maskOn ? "MASKED" : "HEALTHY");
    playerStatus.classList.toggle("red-text", me.infected);
    playerStatus.classList.toggle("green-text", !me.infected || me.maskOn);
    setText(doseCount, String(me.doses));
    setText(cleanerCount, String(me.cleanerCharges));
    setText(blowerCount, String(me.blowerCharges));
    maskStatus.classList.toggle("on", me.maskOn);
    setText(maskStatus, me.maskOn ? "MASK ON · M" : "MASK OFF · M");
  }
  let label = "PREPARING OUTBREAK";
  let objectiveText = "Prepare your kit. The outbreak begins in 15 seconds.";
  if (round.phase === "briefing") {
    const seconds = Math.max(0, Math.ceil((300 - round.elapsedFrames) / 20));
    label = `OUTBREAK IN ${seconds}s`;
    objectiveText = `Briefing: ${seconds}s until infection begins. Scan civilians, toggle your mask and choose your response tool.`;
  } else if (round.phase === "active") {
    label = "OUTBREAK ACTIVE";
    objectiveText = round.cureDiscovered ? "The cure is ready." : "Scan civilians, vaccinate confirmed cases, clean contaminated areas and hold R to research a universal cure.";
  } else if (round.phase === "victory") {
    label = "OUTBREAK CONTAINED";
    objectiveText = "The cure was completed or the remaining infected civilians were contained. You saved the city.";
  } else if (round.phase === "overrun") {
    label = "CITY OVERRUN";
    objectiveText = "The infection overtook the city. The original population remains on the map; try again in a new room.";
  }
  setText(phaseLabel, label);
  setText(objective, objectiveText);
  if (lastUiPhase !== round.phase) {
    lastUiPhase = round.phase;
    if (round.phase === "active") showToast(`OUTBREAK ACTIVE · ${round.difficulty}`, round.elapsedFrames + 120);
    if (round.phase === "victory") showToast("THE CURE IS READY — OUTBREAK CONTAINED", round.elapsedFrames + 100000);
    if (round.phase === "overrun") showToast("CITY OVERRUN — THE INFECTION SPREAD TOO FAR", round.elapsedFrames + 100000);
  }
  if (round.message && round.message !== lastMessageShown && round.messageUntil >= round.elapsedFrames) {
    lastMessageShown = round.message; lastMessageUntil = round.messageUntil;
    showToast(round.message, round.messageUntil);
  }
  if (lastToastUntil > 0 && round.elapsedFrames > lastToastUntil && round.phase !== "victory" && round.phase !== "overrun") toast.classList.remove("visible");
}

function isUsableGameState(value: unknown): value is GameState {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<GameState>;
  const round = state.round as Partial<Round> | undefined;
  if (!state.players || typeof state.players !== "object" ||
      !state.civilians || typeof state.civilians !== "object" || !Array.isArray(state.items) ||
      !Array.isArray(state.debris) || !Array.isArray(state.projectiles) ||
      !Array.isArray(state.pulses) || !Array.isArray(state.sterileZones) ||
      !round || typeof round !== "object") return false;
  return (round.phase === "briefing" || round.phase === "active" || round.phase === "victory" || round.phase === "overrun") &&
    typeof round.difficulty === "string" &&
    typeof round.infectionRate === "number" && typeof round.lethality === "number" &&
    typeof round.elapsedFrames === "number" && typeof round.cureProgress === "number" &&
    typeof round.cureDiscovered === "boolean" &&
    typeof round.infected === "number" && typeof round.healthy === "number" &&
    typeof round.recovered === "number" && typeof round.deaths === "number" &&
    typeof round.playerInfections === "number" && typeof round.message === "string" &&
    typeof round.messageUntil === "number";
}

async function startGame(): Promise<void> {
  try {
    const game = await playInWorker({
      input: () => {
        if (keys.pressed("1")) selectTool(0);
        if (keys.pressed("2")) selectTool(1);
        if (keys.pressed("3")) selectTool(2);
        if (keys.pressed("4")) selectTool(3);
        if (keys.pressed("5")) selectTool(4);
        if (keys.pressed("q")) selectTool((selectedTool + 1) % TOOLS.length);
        const move = keys.move();
        if (latestPlayer) {
          const worldMouseX = (keys.mouse.x - view.width / 2) / cameraScale + cameraX;
          const worldMouseY = (keys.mouse.y - view.height / 2) / cameraScale + cameraY;
          mouseWorldX = worldMouseX; mouseWorldY = worldMouseY;
          const angle = Math.atan2(worldMouseY - latestPlayer.y, worldMouseX - latestPlayer.x);
          const normalized = ((angle / (Math.PI * 2)) + 1) % 1;
          return {
            move: [Math.round(move[0] * 127), Math.round(move[1] * 127)],
            aim: Math.max(0, Math.min(65535, Math.round(normalized * 65535))),
            tool: selectedTool,
            buttons: {
              fire: keys.mouse.down,
              cure: keys.pressed("e"),
              mask: keys.pressed("m"),
              research: held("r")
            }
          };
        }
        return {
          move: [Math.round(move[0] * 127), Math.round(move[1] * 127)], aim: 0, tool: selectedTool,
          buttons: { fire: keys.mouse.down, cure: keys.pressed("e"), mask: keys.pressed("m"), research: held("r") }
        };
      }
    });

    setText(status, "Connected · WASD to move · scan and contain the outbreak");
    statusDot.classList.add("live");

    game.onFrame(({ state, self }) => {
      // The SDK can emit an empty/null render state while the worker is joining the room.
      // Validate it before calling mergeSelf or reading players/round, otherwise the same
      // transient frame throws repeatedly and the game's security check reports many errors.
      const current = state as unknown;
      updateModuRuntimeProof(current);
      if (!isUsableGameState(current)) {
        latestPlayer = null;
        statusDot.classList.remove("live");
        const waitCtx = view.begin(CLASSIC_MAP.background) as CanvasRenderingContext2D;
        waitCtx.fillStyle = "#e7f3e9";
        waitCtx.font = "600 14px system-ui, sans-serif";
        waitCtx.textAlign = "center";
        waitCtx.fillText("Connecting to Pandemic.io simulation…", view.width / 2, view.height / 2);
        setText(status, "Waiting for the first synchronized game state…");
        return;
      }
      statusDot.classList.add("live");
      setText(status, "Connected · WASD to move · scan and contain the outbreak");
      let currentState: GameState = current;
      if (self) {
        try {
          const merged = mergeSelf(current, self, "players", game.player) as unknown;
          if (isUsableGameState(merged)) currentState = merged;
        } catch (error) {
          // A null/partial prediction snapshot should not stop the confirmed room state rendering.
          console.debug("Skipping incomplete self-prediction snapshot", error);
        }
      }
      const me = currentState.players[game.player];
      latestPlayer = me ?? null;
      updateClassicAudioEvents(currentState, me);
      if (me) {
        cameraX = me.x;
        cameraY = me.y;
        clampCamera();
      }

      const ctx = view.begin(CLASSIC_MAP.background) as CanvasRenderingContext2D;
      ctx.imageSmoothingEnabled = false;
      const width = view.width;
      const height = view.height;
      ctx.save();
      ctx.translate(width / 2 - cameraX * cameraScale, height / 2 - cameraY * cameraScale);
      ctx.scale(cameraScale, cameraScale);
      drawCity(ctx, currentState.debris);
      drawWorldEntities(ctx, currentState);
      // The original map's tree layer sits above units, just like the legacy z-order.
      drawTreesOverlay(ctx);
      // Aim line is deliberately faint; it helps on touchscreens without cluttering the city.
      if (me) {
        ctx.strokeStyle = "#eafff522"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(me.x, me.y); ctx.lineTo(mouseWorldX, mouseWorldY); ctx.stroke();
      }
      ctx.restore();
      drawMinimap(ctx, currentState);
      updateHud(currentState, me);
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    setText(status, "Unable to connect to the modd.io room");
    statusDot.classList.remove("live");
    connectionError.hidden = false;
    setText(connectionError, `Pandemic.io could not start its multiplayer simulation.\n\n${message}\n\nCheck that the files are imported as a modd.io SDK project and run the SDK test before publishing.`);
    console.error("Pandemic.io startup failed", error);
  }
}

// The renderer uses the preserved classic map data and local same-origin media bundled with the game.
startGame();
