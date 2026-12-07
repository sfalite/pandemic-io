import { defineSim } from "@moddio/sim";
import { createClassicDebris, resolveCircleAgainstDebris, resolvePlayerCivilianCollisions, stepClassicDebris } from "./classic-physics.js";
import { createLegacyEntityVariableDefaults, createLegacyVariableDefaults, createModuEngineRuntime } from "./engine/modu-engine-runtime.js";
import type { ClassicDebrisBody } from "./classic-physics.js";
import { createModuInventory, syncModuInventory, createModuProjectile } from "./engine/modu-game-systems.js";
import type { ModuInventory, ModuProjectile } from "./engine/modu-game-systems.js";
import { getClassicEntityDimensions } from "./engine/modu-actor-runtime.js";
import { createClassicAttributeState, getClassicAttributeMaximum, getClassicNpcAiDirection, readClassicAttribute, syncClassicActorComponents, writeClassicAttribute } from "./engine/modu-actor-runtime.js";
import { CLASSIC_LEGACY_DATA } from "./engine/classic-legacy-data.js";
import { createModuLegacyProjectile } from "./engine/modu-game-systems.js";
import { initializeModuLiveServices, stepModuLiveServices, getModuLiveServiceDiagnostics } from "./engine/modu-live-services.js";
// Inlined original wall-layer mask so the room bundle has no extra module import.
const WALL_ROWS = ["1111111111111111111111111111111111111111111111111111111111111","1000000000000000000000000000000000000000000000100000000000001","1000000000000000000000000000000000000000000001100000000000001","1000000000000000000000000000000000000000000001010000000000001","1000001111111111011000111110111100000000000001000011111100001","1000000000000001010000100000000100000000000001000010000100001","1000000000000001100010100000000100000000000001000010000100001","1000000000000001110110100000000100000000000001000010000100001","1000000001000001010100100000000100000000000001000010000000001","1000000001000111000000100000000100000000000001000010000100001","1000000001111100000000111110000100000000000001000011111100001","1000000000000000000000100010000100000000000001000000000000001","1001111111000011111001100010110100000000000001000000000000001","1001000001111110001000100010100100000000000001000000000000001","1001000000000000001000100010100100000000000001000000000000001","1001000000000010001000101110100100000000000001000000000000001","1001000001000011111000100000111100000000000011000000000000001","1001000011000010000000100000010000000000000001000000000000001","1001111110000010000000000000010000000000000001000000000000001","1001000010000000000000000000010000000000000001000000000000001","1001000010000000000000100000010000000000000001000000000000001","1001000000000000000000100000010000000000000001000000000000001","1001110011001111001111111100010000000000000001000000000000001","1001000010000010000001000100010000000000000011010000000000001","1001000010000010000001000110110000000000000001010000000000001","1001000010000010000001000000000000000000000001100000000000001","1001000010000010000001000000000000000000000000110000000000001","1001111110000010000001000000000000000000000000100000000000001","1000000000000011111111000000000000000000000000100000000000001","1000000000000000000000000000000000000000000000100000000000001","1000000000000000000000000000000000000000000011110000000000001","1000000000000000000000000000000000000000000000000000000000001","1000000000000000000000000000000000000000000000000000000000001","1000000000000000000000000000000000000000000000000000000000001","1000000000000000000000000000000000000000000000000000000000001","1000000000000000000000000000000000000000000011110000111011101","1000000000000000000000000000000000000000000001100000100000101","1000000000000000000000000000000000000000000001100000100000101","1000000000000000000000000011111100000000000000100000101110101","1000000000011001111111000010000100000000000000100000100100101","1000000000010000100001110011000100000000000000100000100100101","1000011101110000100000010001000100000000000000100000100100101","1000010000000000100000010001101100000000000000100000111111101","1000010000000000100000010000001000000000000010100000000000001","1000010000010000111100111110001000000000000001000000000000001","1000010000010000000000000010000000000000000001000000000000001","1000011111110111110011110010000000000000000001000000000000001","1000000010000100100001000010000000000000000001000000000000001","1000000000110000100001000000000000000000000001000000000000001","1000000000100000100001000010000110111011000101000000000000001","1000000010100000100001000010001001000100100011110000000000001","1000000010100000100001000010001100000010100000010000000000001","1000000011111111111111111110000001000000100001010000000000001","1000000000000000000000000000000000110000100001000000000000001","1000000000000000000000000000000000001111000001110000000000001","1000000000000000000000000000000000000000000000010000000000001","1111111111111111111111111111111111111111111111111111111111111"] as const;

// Pandemic.io classic rules rebuilt for the current modd.io deterministic SDK.
// The room simulation is authoritative; the browser only renders its state.
const TILE = 64;
const MAP_COLS = 61;
const MAP_ROWS = 57;
const WORLD_WIDTH = MAP_COLS * TILE;
const WORLD_HEIGHT = MAP_ROWS * TILE;
const POPULATION = 125; // classic maxCivilianCount from the original JSON
const STARTING_INFECTED = 6;
const BRIEFING_FRAMES = 15 * 20; // original start countdown: 15 seconds at 20 Hz
const SPREAD_INTERVAL = 20;
const INFECTION_RADIUS = 100;
const PLAYER_RADIUS = 20;
const CIVILIAN_RADIUS = 20;
const TAU = Math.PI * 2;

const TOOL_SCAN = 0;
const TOOL_VACCINE = 1;
const TOOL_CLEANER = 2;
const TOOL_BLOWER = 3;
const TOOL_BAT = 4;

const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071],
  [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]
];

interface Vec2 { x: number; y: number }
interface PlayerState {
  id: string;
  name: string;
  unitTypeId: string;
  attributes: Record<string, number>;
  health: number;
  speed: number;
  dead: boolean;
  rotation: number;
  inventory: ModuInventory;
  x: number;
  y: number;
  move: [number, number];
  aim: number;
  tool: number;
  fire: boolean;
  cureTap: boolean;
  lastCureTap: boolean;
  maskTap: boolean;
  lastMaskTap: boolean;
  research: boolean;
  nextFireFrame: number;
  nextResearchFrame: number;
  doses: number;
  cleanerCharges: number;
  blowerCharges: number;
  maskOn: boolean;
  infected: boolean;
  illnessTicks: number;
  scannedUntil: number;
  cures: number;
  scans: number;
}
interface CivilianState {
  id: string;
  unitTypeId: string;
  attributes: Record<string, number>;
  health: number;
  speed: number;
  ownerPlayerId?: string | null;
  aiState?: string;
  aiTargetId?: string | null;
  aiDirectionX?: number;
  aiDirectionY?: number;
  healthZeroEmitted?: boolean;
  rotation: number;
  x: number;
  y: number;
  infected: boolean;
  dead: boolean;
  recovered: boolean;
  immuneUntil: number;
  illnessTicks: number;
  symptomatic: boolean;
  symptom: string;
  scannedUntil: number;
  moveX: number;
  moveY: number;
  nextMoveFrame: number;
  pushX: number;
  pushY: number;
  pushUntil: number;
}
interface LegacyWorldItem { id: string; entityKind: "item"; itemTypeId: string; name: string; x: number; y: number; rotation: number; width: number; height: number; hitboxWidth: number; hitboxHeight: number; ownerPlayerId: string | null; attributes: Record<string, number>; }
interface SterileZone { id: number; x: number; y: number; radius: number; expiresAt: number }
interface Pulse { id: number; kind: string; x: number; y: number; radius: number; expiresAt: number }
interface PandemicState {
  players: Record<string, PlayerState>;
  civilians: Record<string, CivilianState>;
  items: LegacyWorldItem[];
  debris: ClassicDebrisBody[];
  projectiles: ModuProjectile[];
  sterileZones: SterileZone[];
  pulses: Pulse[];
  nextEffectId: number;
  legacyVariables: Record<string, unknown>;
  legacyEntityVariables: Record<string, Record<string, unknown>>;
  legacyPlayerVariables: Record<string, Record<string, unknown>>;
  legacyRandomSeed: number;
  legacyDiagnostics?: Record<string, unknown>;
  round: {
    phase: "briefing" | "active" | "victory" | "overrun";
    difficulty: string;
    infectionRate: number;
    lethality: number;
    elapsedFrames: number;
    cureProgress: number;
    cureDiscovered: boolean;
    infected: number;
    healthy: number;
    recovered: number;
    deaths: number;
    playerInfections: number;
    message: string;
    messageUntil: number;
  };
}

function isWallTile(tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= MAP_COLS || ty >= MAP_ROWS) return true;
  return !!WALL_ROWS[ty] && WALL_ROWS[ty].charAt(tx) === "1";
}

function isBlocked(x: number, y: number, radius: number): boolean {
  if (x < radius || y < radius || x > WORLD_WIDTH - radius || y > WORLD_HEIGHT - radius) return true;
  const r = radius; // original unit collision bodies are 40x40
  return isWallTile(Math.floor((x - r) / TILE), Math.floor((y - r) / TILE)) ||
    isWallTile(Math.floor((x + r) / TILE), Math.floor((y - r) / TILE)) ||
    isWallTile(Math.floor((x - r) / TILE), Math.floor((y + r) / TILE)) ||
    isWallTile(Math.floor((x + r) / TILE), Math.floor((y + r) / TILE));
}

function randomOpenPosition(ctx: any, radius = CIVILIAN_RADIUS): Vec2 {
  for (let attempt = 0; attempt < 180; attempt++) {
    const x = 24 + ctx.int(WORLD_WIDTH - 48);
    const y = 24 + ctx.int(WORLD_HEIGHT - 48);
    if (!isBlocked(x, y, radius)) return { x, y };
  }
  // Safe fallback on a known central street-like area if the random attempts hit buildings.
  return { x: WORLD_WIDTH * 0.5, y: WORLD_HEIGHT * 0.5 };
}

function moveWithMapCollision(x: number, y: number, dx: number, dy: number, radius: number): Vec2 {
  let nx = x + dx;
  let ny = y;
  if (isBlocked(nx, ny, radius)) nx = x;
  ny = y + dy;
  if (isBlocked(nx, ny, radius)) ny = y;
  return { x: nx, y: ny };
}

function distanceSq(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function livingInfected(state: PandemicState): number {
  let total = 0;
  for (const id of Object.keys(state.civilians)) {
    const c = state.civilians[id];
    if (c.infected && !c.dead) total++;
  }
  return total;
}

function setMessage(state: PandemicState, message: string, frame: number, duration = 100): void {
  state.round.message = message;
  state.round.messageUntil = frame + duration;
}

function addPulse(state: PandemicState, kind: string, x: number, y: number, radius: number, frame: number, duration = 22): void {
  state.pulses.push({ id: state.nextEffectId++, kind, x, y, radius, expiresAt: frame + duration });
  if (state.pulses.length > 36) state.pulses.shift();
}

function getAimVector(player: PlayerState): Vec2 {
  const angle = (player.aim / 65535) * TAU;
  return { x: Math.cos(angle), y: Math.sin(angle) };
}

function findAimedCivilian(state: PandemicState, player: PlayerState, range: number): CivilianState | null {
  const aim = getAimVector(player);
  let chosen: CivilianState | null = null;
  let chosenAlong = range + 1;
  for (const id of Object.keys(state.civilians).sort()) {
    const c = state.civilians[id];
    if (c.dead) continue;
    const dx = c.x - player.x;
    const dy = c.y - player.y;
    const along = dx * aim.x + dy * aim.y;
    if (along <= 0 || along > range || along >= chosenAlong) continue;
    const cross = Math.abs(dx * aim.y - dy * aim.x);
    if (cross <= 22 + along * 0.045) {
      chosen = c;
      chosenAlong = along;
    }
  }
  return chosen;
}

function nearestCivilian(state: PandemicState, player: PlayerState, maxRange: number, infectedOnly = false): CivilianState | null {
  let chosen: CivilianState | null = null;
  let best = maxRange * maxRange;
  for (const id of Object.keys(state.civilians).sort()) {
    const c = state.civilians[id];
    if (c.dead || (infectedOnly && !c.infected)) continue;
    const d = distanceSq(player, c);
    if (d <= best) { best = d; chosen = c; }
  }
  return chosen;
}

function cureCivilian(state: PandemicState, c: CivilianState, player: PlayerState, frame: number): void {
  c.infected = false;
  c.recovered = true;
  c.symptomatic = false;
  c.immuneUntil = frame + 1800; // 90 seconds of temporary immunity
  c.illnessTicks = 0;
  player.cures++;
  addPulse(state, "cure", c.x, c.y, 72, frame, 34);
  setMessage(state, `CURED: ${c.id}`, frame, 95);
}

function useSelectedTool(state: PandemicState, player: PlayerState, frame: number): void {
  moduRuntime.emitTrigger("unitUsesItem", { state, playerId: player.id, frame });
  if (player.tool === TOOL_BAT) {
    const target = nearestCivilian(state, player, 92);
    if (target) {
      const dx = target.x - player.x;
      const dy = target.y - player.y;
      const len = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      target.pushX = (dx / len) * 7;
      target.pushY = (dy / len) * 7;
      target.pushUntil = frame + 16;
      addPulse(state, "bat", target.x, target.y, 50, frame, 16);
      setMessage(state, "Baseball Bat: target pushed back", frame, 55);
      moduRuntime.emitTrigger("unitAttacksUnit", { state, playerId: player.id, frame });
    }
    return;
  }

  if (player.tool === TOOL_CLEANER) {
    if (player.cleanerCharges <= 0) { setMessage(state, "Cleaner empty — switch tools", frame, 70); return; }
    const aim = getAimVector(player);
    const x = Math.max(20, Math.min(WORLD_WIDTH - 20, player.x + aim.x * 170));
    const y = Math.max(20, Math.min(WORLD_HEIGHT - 20, player.y + aim.y * 170));
    state.sterileZones.push({ id: state.nextEffectId++, x, y, radius: 155, expiresAt: frame + 300 });
    if (state.sterileZones.length > 8) state.sterileZones.shift();
    player.cleanerCharges--;
    addPulse(state, "clean", x, y, 155, frame, 30);
    setMessage(state, "Sterile zone deployed — spread reduced here", frame, 100);
    syncModuInventory(player.inventory, player.tool, player.doses, player.cleanerCharges, player.blowerCharges);
    return;
  }

  if (player.tool === TOOL_BLOWER) {
    if (player.blowerCharges <= 0) { setMessage(state, "Blower empty — switch tools", frame, 70); return; }
    const aim = getAimVector(player);
    const cx = player.x + aim.x * 150;
    const cy = player.y + aim.y * 150;
    let pushed = 0;
    for (const id of Object.keys(state.civilians).sort()) {
      const c = state.civilians[id];
      if (c.dead || distanceSq({ x: cx, y: cy }, c) > 190 * 190) continue;
      const dx = c.x - cx;
      const dy = c.y - cy;
      const len = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      c.pushX = (dx / len) * 8;
      c.pushY = (dy / len) * 8;
      c.pushUntil = frame + 18;
      pushed++;
    }
    player.blowerCharges--;
    addPulse(state, "air", cx, cy, 190, frame, 24);
    setMessage(state, "Blower: moved " + pushed + " civilians away", frame, 80);
    syncModuInventory(player.inventory, player.tool, player.doses, player.cleanerCharges, player.blowerCharges);
    return;
  }

  const aim = getAimVector(player);
  if (player.tool === TOOL_SCAN) {
    state.projectiles.push(createModuProjectile("projectile-" + state.nextEffectId++, player.id, "scanner", player.x + aim.x * 24, player.y + aim.y * 24, aim.x, aim.y, frame));
    setMessage(state, "Scanner projectile launched", frame, 45);
    return;
  }
  if (player.tool === TOOL_VACCINE) {
    if (player.doses <= 0) { setMessage(state, "No vaccine doses left — press R to research the cure", frame, 100); return; }
    player.doses--;
    syncModuInventory(player.inventory, player.tool, player.doses, player.cleanerCharges, player.blowerCharges);
    state.projectiles.push(createModuProjectile("projectile-" + state.nextEffectId++, player.id, "vaccine", player.x + aim.x * 24, player.y + aim.y * 24, aim.x, aim.y, frame));
    setMessage(state, "Vaccine dart launched", frame, 45);
  }
}

function projectileIntersectsCivilian(projectile: ModuProjectile, civilian: CivilianState): boolean {
  const dx = civilian.x - projectile.x;
  const dy = civilian.y - projectile.y;
  const angle = Math.atan2(projectile.vy, projectile.vx);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const localX = dx * cos + dy * sin;
  const localY = -dx * sin + dy * cos;
  const halfWidth = Math.max(1, Number(projectile.hitboxWidth ?? projectile.width ?? projectile.radius * 2)) / 2;
  const halfHeight = Math.max(1, Number(projectile.hitboxHeight ?? projectile.height ?? projectile.radius * 2)) / 2;
  const closestX = Math.max(-halfWidth, Math.min(halfWidth, localX));
  const closestY = Math.max(-halfHeight, Math.min(halfHeight, localY));
  const x = localX - closestX;
  const y = localY - closestY;
  return x * x + y * y <= CIVILIAN_RADIUS * CIVILIAN_RADIUS;
}

function stepModuProjectiles(state: PandemicState, frame: number): void {
  const remaining: ModuProjectile[] = [];
  const ordered = [...state.projectiles].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  for (const projectile of ordered) {
    projectile.x += projectile.vx;
    projectile.y += projectile.vy;
    projectile.travelled += Math.hypot(projectile.vx, projectile.vy);
    let target: CivilianState | null = null;
    for (const civilianId of Object.keys(state.civilians).sort()) {
      const civilian = state.civilians[civilianId];
      if (civilian.dead) continue;
      const dx = civilian.x - projectile.x;
      const dy = civilian.y - projectile.y;
      if (projectileIntersectsCivilian(projectile, civilian)) { target = civilian; break; }
    }
    const owner = state.players[projectile.ownerPlayerId];
    if (projectile.kind === "legacy") {
      if (target) {
        moduRuntime.emitTrigger("entityTouchesUnit", { state, unitId: target.id, projectileId: projectile.id, playerId: projectile.ownerPlayerId, frame });
        moduRuntime.emitTrigger("unitTouchesProjectile", { state, unitId: target.id, projectileId: projectile.id, playerId: projectile.ownerPlayerId, frame });
        moduRuntime.emitTrigger("projectileAttributeBecomesZero", { state, projectileId: projectile.id, playerId: projectile.ownerPlayerId, frame, attributeId: "health" });
        continue;
      }
      if (frame >= projectile.expiresAt || projectile.travelled >= projectile.maxDistance || isBlocked(projectile.x, projectile.y, Math.max(1, projectile.radius))) {
        moduRuntime.emitTrigger("entityTouchesWall", { state, projectileId: projectile.id, playerId: projectile.ownerPlayerId, frame });
        moduRuntime.emitTrigger("projectileAttributeBecomesZero", { state, projectileId: projectile.id, playerId: projectile.ownerPlayerId, frame, attributeId: "health" });
        continue;
      }
      remaining.push(projectile);
      continue;
    }
    if (target) {
      if (projectile.kind === "scanner") {
        target.scannedUntil = frame + 180;
        if (owner) owner.scans++;
        addPulse(state, target.infected ? "scan-infected" : "scan-clear", target.x, target.y, 68, frame, 28);
        setMessage(state, target.infected ? "POSITIVE: " + target.id + " is infected" : "NEGATIVE: " + target.id, frame, 100);
      } else if (target.infected && !target.dead && owner) {
        cureCivilian(state, target, owner, frame);
      } else {
        target.scannedUntil = frame + 90;
        if (owner) owner.doses = Math.min(12, owner.doses + 1);
        addPulse(state, "scan-clear", target.x, target.y, 54, frame, 22);
        setMessage(state, "Target is not infected — dose preserved", frame, 80);
      }
      if (owner) syncModuInventory(owner.inventory, owner.tool, owner.doses, owner.cleanerCharges, owner.blowerCharges);
      moduRuntime.emitTrigger("unitTouchesProjectile", { state, playerId: projectile.ownerPlayerId, frame });
      continue;
    }
    if (projectile.travelled >= projectile.maxDistance || frame >= projectile.expiresAt || projectile.x < 0 || projectile.y < 0 || projectile.x > WORLD_WIDTH || projectile.y > WORLD_HEIGHT) {
      if (projectile.kind === "scanner") {
        addPulse(state, "scan", projectile.x, projectile.y, 64, frame, 20);
        setMessage(state, "Scanner missed — aim at a civilian", frame, 65);
      } else if (owner) {
        owner.doses = Math.min(12, owner.doses + 1);
        syncModuInventory(owner.inventory, owner.tool, owner.doses, owner.cleanerCharges, owner.blowerCharges);
        setMessage(state, "Vaccine missed — dose returned", frame, 65);
      }
      moduRuntime.emitTrigger("projectileAttributeBecomesZero", { state, playerId: projectile.ownerPlayerId, frame });
      continue;
    }
    remaining.push(projectile);
  }
  state.projectiles = remaining;
}

function updateCounts(state: PandemicState): void {
  let infected = 0;
  let healthy = 0;
  let recovered = 0;
  let deaths = 0;
  for (const id of Object.keys(state.civilians)) {
    const c = state.civilians[id];
    if (c.dead) deaths++;
    else if (c.infected) infected++;
    else if (c.recovered) recovered++;
    else healthy++;
  }
  state.round.infected = infected;
  state.round.healthy = healthy;
  state.round.recovered = recovered;
  state.round.deaths = deaths;
  let playerInfections = 0;
  for (const id of Object.keys(state.players)) if (state.players[id].infected) playerInfections++;
  state.round.playerInfections = playerInfections;
}

function nextLegacyRandom(state: PandemicState): number {
  const current = Number.isFinite(state.legacyRandomSeed) ? state.legacyRandomSeed >>> 0 : 1296389973;
  state.legacyRandomSeed = (Math.imul(current, 1664525) + 1013904223) >>> 0;
  return state.legacyRandomSeed / 0x100000000;
}
function createLegacyUnitFromScript(state: PandemicState, unitTypeId: string, position: { x: number; y: number }, ownerPlayerId: string | null, frame: number): string | null {
  if (unitTypeId === "homie" && ownerPlayerId && state.players[ownerPlayerId]) return ownerPlayerId;
  if (!unitTypeId || !CLASSIC_LEGACY_DATA.unitTypes?.[unitTypeId]) return null;
  const id = "legacy-unit-" + state.nextEffectId++;
  const attributes = createClassicAttributeState(unitTypeId);
  const direction = DIRECTIONS[Math.floor(nextLegacyRandom(state) * DIRECTIONS.length)];
  const x = Math.max(CIVILIAN_RADIUS, Math.min(WORLD_WIDTH - CIVILIAN_RADIUS, Number(position.x) || WORLD_WIDTH / 2));
  const y = Math.max(CIVILIAN_RADIUS, Math.min(WORLD_HEIGHT - CIVILIAN_RADIUS, Number(position.y) || WORLD_HEIGHT / 2));
  state.civilians[id] = { id, unitTypeId, rotation: Math.atan2(direction[1], direction[0]), x, y, attributes, health: Number(attributes.health ?? 100), speed: Number(attributes.speed ?? 0), ownerPlayerId, infected: false, dead: false, recovered: false, immuneUntil: 0, illnessTicks: 0, symptomatic: false, symptom: "cough", scannedUntil: 0, moveX: direction[0], moveY: direction[1], nextMoveFrame: frame + 30, pushX: 0, pushY: 0, pushUntil: 0 };
  state.legacyEntityVariables[id] = createLegacyEntityVariableDefaults(unitTypeId);
  return id;
}
function createLegacyProjectileFromScript(state: PandemicState, projectileTypeId: string, position: { x: number; y: number }, angle: number, frame: number, context: Record<string, unknown>): string | null {
  if (!CLASSIC_LEGACY_DATA.projectileTypes?.[projectileTypeId]) return null;
  const action = context.action && typeof context.action === "object" ? context.action as Record<string, unknown> : {};
  const owner = typeof context.playerId === "string" ? context.playerId : typeof context.unitId === "string" ? context.unitId : "legacy";
  const id = "legacy-projectile-" + state.nextEffectId++;
  state.projectiles.push(createModuLegacyProjectile(id, owner, projectileTypeId, position.x, position.y, angle, frame, Number(action.force) || 0));
  state.legacyEntityVariables[id] = createLegacyEntityVariableDefaults(projectileTypeId, "projectileTypes");
  return id;
}

function createLegacyItemFromScript(state: PandemicState, itemTypeId: string, position: { x: number; y: number }, ownerPlayerId: string | null, frame: number): string | null {
  const definition = CLASSIC_LEGACY_DATA.itemTypes?.[itemTypeId];
  if (!definition) return null;
  const dimensions = getClassicEntityDimensions("itemTypes", itemTypeId, "dropped");
  const attributes = createClassicAttributeState(itemTypeId, "itemTypes");
  const id = "legacy-item-" + state.nextEffectId++;
  state.items.push({ id, entityKind: "item", itemTypeId, name: String(definition.name ?? itemTypeId), x: Math.max(0, Math.min(WORLD_WIDTH, Number(position.x) || WORLD_WIDTH / 2)), y: Math.max(0, Math.min(WORLD_HEIGHT, Number(position.y) || WORLD_HEIGHT / 2)), rotation: 0, width: Math.max(1, dimensions.spriteWidth || 16), height: Math.max(1, dimensions.spriteHeight || 16), hitboxWidth: Math.max(1, dimensions.hitboxWidth || dimensions.spriteWidth || 16), hitboxHeight: Math.max(1, dimensions.hitboxHeight || dimensions.spriteHeight || 16), ownerPlayerId, attributes });
  state.legacyEntityVariables[id] = createLegacyEntityVariableDefaults(itemTypeId, "itemTypes");
  return id;
}
const moduRuntime = createModuEngineRuntime<PandemicState>({
  initialize: ({ state }) => updateCounts(state),
  playerJoins: ({ state }) => updateCounts(state),
  playerLeaves: ({ state }) => updateCounts(state),
  "6N8MViQVRT": ({ state }) => updateCounts(state),
  "pkpfwxzVIi": ({ state }) => {
    resolvePlayerCivilianCollisions(state.players, state.civilians, isBlocked);
    stepClassicDebris(state.debris, WALL_ROWS, TILE, MAP_COLS, MAP_ROWS);
  },
  "HrnmB2O6OO": ({ state, playerId }) => {
    const player = playerId ? state.players[playerId] : undefined;
    if (player) syncModuInventory(player.inventory, player.tool, player.doses, player.cleanerCharges, player.blowerCharges);
  },
  "PjyHxZrDLB": ({ state }) => updateCounts(state),
  "lDotEjSjD3": ({ state }) => updateCounts(state),
  "CUZYqJkkRF": ({ state }) => updateCounts(state),
  "WVBs9bnDrR": ({ state }) => updateCounts(state),
}, {
  createUnit: createLegacyUnitFromScript,
  createItem: createLegacyItemFromScript,
  createProjectile: createLegacyProjectileFromScript,
  setMessage: (state, message, frame, duration) => setMessage(state, message, frame, duration),
  isBlocked: (x, y, radius) => isBlocked(x, y, radius),
  onAttributeZero: (state, id, attributeId, frame) => { const isProjectile = state.projectiles.some(projectile => projectile.id === id); if (isProjectile) moduRuntime.emitTrigger("projectileAttributeBecomesZero", { state, projectileId: id, frame, attributeId }); else moduRuntime.emitTrigger("unitAttributeBecomesZero", { state, unitId: id, frame, attributeId }); },
});

export default defineSim({
  name: "pandemic-io",
  version: "4",
  tickRate: 20,
  maxPlayers: 32,
  input: {
    move: ["i8", "i8"],
    aim: "u16",
    tool: "u8",
    buttons: { flags: ["fire", "cure", "mask", "research"] }
  },
  init(ctx: any): PandemicState {
    const civilians: Record<string, CivilianState> = {};
    for (let i = 0; i < POPULATION; i++) {
      const id = `c${String(i + 1).padStart(3, "0")}`;
      const pos = randomOpenPosition(ctx);
      const infected = i < STARTING_INFECTED;
      const attributes = createClassicAttributeState("e4lOxYfOVw");
      const dir = DIRECTIONS[ctx.int(DIRECTIONS.length)];
      civilians[id] = {
        id, unitTypeId: "e4lOxYfOVw", rotation: Math.atan2(dir[1], dir[0]), x: pos.x, y: pos.y,
        attributes, health: Number(attributes.health ?? 100), speed: Number(attributes.speed ?? 9),
        aiState: "wander", aiTargetId: null, aiDirectionX: dir[0], aiDirectionY: dir[1],
        infected, dead: false, recovered: false, immuneUntil: 0,
        illnessTicks: 0, symptomatic: false,
        symptom: ["cough", "sneeze", "fever", "fatigue"][ctx.int(4)],
        scannedUntil: 0,
        moveX: dir[0], moveY: dir[1], nextMoveFrame: 30 + ctx.int(70),
        pushX: 0, pushY: 0, pushUntil: 0
      };
    }
    const roll = ctx.int(100);
    let difficulty = "NORMAL";
    let infectionRate = 0.045;
    let lethality = 0.055;
    if (roll < 12) { difficulty = "EASY"; infectionRate = 0.025; lethality = 0.025; }
    else if (roll < 32) { difficulty = "NORMAL"; infectionRate = 0.045; lethality = 0.045; }
    else if (roll < 76) { difficulty = "HARD"; infectionRate = 0.0625; lethality = 0.06; }
    else { difficulty = "EXTREME"; infectionRate = 0.07; lethality = 0.065; }

    const initialState: PandemicState = {
      players: {} as Record<string, PlayerState>,
      civilians,
      items: [] as LegacyWorldItem[],
      debris: createClassicDebris(),
      projectiles: [] as ModuProjectile[],
      sterileZones: [] as SterileZone[],
      pulses: [] as Pulse[],
      nextEffectId: 1,
      legacyVariables: createLegacyVariableDefaults(),
      legacyEntityVariables: {},
      legacyPlayerVariables: {},
      legacyRandomSeed: 1296389973,
      legacyDiagnostics: {},
      round: {
        phase: "briefing" as "briefing" | "active" | "victory" | "overrun",
        difficulty,
        infectionRate,
        lethality,
        elapsedFrames: 0,
        cureProgress: 0,
        cureDiscovered: false,
        infected: STARTING_INFECTED,
        healthy: POPULATION - STARTING_INFECTED,
        recovered: 0,
        deaths: 0,
        playerInfections: 0,
        message: "15-second briefing: prepare your tools before the outbreak.",
        messageUntil: BRIEFING_FRAMES
      }
    };
    initializeModuLiveServices(initialState, WALL_ROWS, TILE, MAP_COLS, MAP_ROWS, ctx.frame);
    moduRuntime.emitTrigger("gameStart", { state: initialState, frame: ctx.frame });
    return initialState;
  },
  join(state, id, ctx, info) {
    const pos = randomOpenPosition(ctx, PLAYER_RADIUS);
    const attributes = createClassicAttributeState("homie");
    state.players[id] = {
      id,
      name: info.name || "Responder",
      unitTypeId: "homie", rotation: 0, inventory: createModuInventory(),
      attributes, health: Number(attributes.health ?? 100), speed: Number(attributes.speed ?? 9.5), dead: false,
      x: pos.x, y: pos.y,
      move: [0, 0], aim: 0, tool: TOOL_SCAN,
      fire: false, cureTap: false, lastCureTap: false,
      maskTap: false, lastMaskTap: false, research: false,
      nextFireFrame: ctx.frame + 12, nextResearchFrame: ctx.frame,
      doses: 12, cleanerCharges: 6, blowerCharges: 8,
      maskOn: false, infected: false, illnessTicks: 0,
      scannedUntil: 0, cures: 0, scans: 0
    };
    syncModuInventory(state.players[id].inventory, state.players[id].tool, state.players[id].doses, state.players[id].cleanerCharges, state.players[id].blowerCharges);
    moduRuntime.emitTrigger("playerJoinsGame", { state, playerId: id, frame: ctx.frame });
  },
  leave(state, id) {
    delete state.players[id];
    state.projectiles = state.projectiles.filter(projectile => projectile.ownerPlayerId !== id);
    moduRuntime.emitTrigger("playerLeavesGame", { state, playerId: id, frame: state.round.elapsedFrames });
  },
  onInput(state, id, input) {
    const p = state.players[id];
    if (!p) return;
    p.move = [
      Math.max(-1, Math.min(1, input.move[0] / 127)),
      Math.max(-1, Math.min(1, input.move[1] / 127))
    ];
    p.aim = input.aim;
    p.rotation = (p.aim / 65535) * Math.PI * 2;
    p.tool = Math.max(0, Math.min(4, input.tool));
    syncModuInventory(p.inventory, p.tool, p.doses, p.cleanerCharges, p.blowerCharges);
    p.fire = input.buttons.fire;
    p.cureTap = input.buttons.cure;
    p.maskTap = input.buttons.mask;
    p.research = input.buttons.research;
  },
  step(state, ctx) {
    const frame = ctx.frame;
    state.round.elapsedFrames = frame;
    syncClassicActorComponents(state);
    if (state.round.phase === "briefing" && frame >= BRIEFING_FRAMES) {
      state.round.phase = "active";
      setMessage(state, `OUTBREAK ACTIVE — ${state.round.difficulty} difficulty`, frame, 140);
    }

    // Clean up temporary visual/sterilization effects.
    state.pulses = state.pulses.filter(p => p.expiresAt > frame);
    state.sterileZones = state.sterileZones.filter(z => z.expiresAt > frame);

    for (const id of Object.keys(state.players).sort()) {
      const p = state.players[id];
      const dx = p.move[0];
      const dy = p.move[1];
      const len = Math.sqrt(dx * dx + dy * dy);
      if (p.dead || readClassicAttribute(p, "health", 100) <= 0) { p.dead = true; continue; }
      const speed = Math.max(0, readClassicAttribute(p, "speed", 9.5)) * (4.15 / 9.5);
      const nx = len > 1 ? dx / len : dx;
      const ny = len > 1 ? dy / len : dy;
      const previousX = p.x;
      const previousY = p.y;
      const moved = moveWithMapCollision(p.x, p.y, nx * speed, ny * speed, PLAYER_RADIUS);
      const resolved = resolveCircleAgainstDebris(previousX, previousY, moved.x, moved.y, PLAYER_RADIUS, state.debris);
      p.x = resolved.x;
      p.y = resolved.y;

      if (p.maskTap && !p.lastMaskTap) {
        p.maskOn = !p.maskOn;
        setMessage(state, p.maskOn ? "COVID-19 mask equipped" : "Mask removed", frame, 65);
      }
      if (p.cureTap && !p.lastCureTap) {
        if (p.infected && p.doses > 0) {
          p.infected = false;
          p.illnessTicks = 0;
          p.doses--;
          p.cures++;
          addPulse(state, "cure", p.x, p.y, 66, frame, 30);
          setMessage(state, "You used a vaccine dose on yourself", frame, 95);
        } else {
          const target = nearestCivilian(state, p, 86, true);
          if (target && p.doses > 0) {
            p.doses--;
            cureCivilian(state, target, p, frame);
          } else if (p.infected) {
            setMessage(state, "You are infected but have no vaccine doses", frame, 90);
          } else {
            setMessage(state, "No infected person nearby — aim and fire a vaccine", frame, 80);
          }
        }
      }
      p.lastMaskTap = p.maskTap;
      p.lastCureTap = p.cureTap;

      if (p.research && state.round.phase === "active" && !state.round.cureDiscovered && frame >= p.nextResearchFrame) {
        state.round.cureProgress = Math.min(100, state.round.cureProgress + 0.2);
        p.nextResearchFrame = frame + 1;
      }
      if (p.fire && frame >= p.nextFireFrame && state.round.phase === "active") {
        useSelectedTool(state, p, frame);
        p.nextFireFrame = frame + (p.tool === TOOL_SCAN ? 12 : p.tool === TOOL_BAT ? 18 : 25);
      }
      syncModuInventory(p.inventory, p.tool, p.doses, p.cleanerCharges, p.blowerCharges);
    }

    // Civilians wander and infected civilians drift toward nearby people.
    for (const id of Object.keys(state.civilians).sort()) {
      const c = state.civilians[id];
      if (c.dead) continue;
      if (c.infected && state.round.phase === "active") {
        c.illnessTicks++;
        const maxHealth = getClassicAttributeMaximum(c.unitTypeId, "health");
        writeClassicAttribute(c, "health", Math.max(0, maxHealth * (1 - c.illnessTicks / 700)));
      }
      if (c.infected && c.illnessTicks >= 90) c.symptomatic = true;

      if (c.pushUntil > frame) {
        const pushed = moveWithMapCollision(c.x, c.y, c.pushX, c.pushY, CIVILIAN_RADIUS);
        const resolved = resolveCircleAgainstDebris(c.x, c.y, pushed.x, pushed.y, CIVILIAN_RADIUS, state.debris);
        c.x = resolved.x; c.y = resolved.y;
      } else {
        let chosenX = c.moveX;
        let chosenY = c.moveY;
        const aiDirection = getClassicNpcAiDirection(state, c, frame, state.round.phase, WALL_ROWS, TILE, MAP_COLS, MAP_ROWS);
        if (aiDirection) { chosenX = aiDirection.x; chosenY = aiDirection.y; c.aiDirectionX = chosenX; c.aiDirectionY = chosenY; }
        if (frame >= c.nextMoveFrame) {
          const dir = DIRECTIONS[ctx.int(DIRECTIONS.length)];
          c.moveX = dir[0]; c.moveY = dir[1];
          c.nextMoveFrame = frame + 35 + ctx.int(70);
          if (!c.infected) { chosenX = c.moveX; chosenY = c.moveY; }
        }
        const civSpeed = Math.max(0, readClassicAttribute(c, "speed", 9)) * (c.infected ? (0.8 / 9) : (0.55 / 9));
        c.rotation = Math.atan2(chosenY, chosenX);
        const moved = moveWithMapCollision(c.x, c.y, chosenX * civSpeed, chosenY * civSpeed, CIVILIAN_RADIUS);
        const resolved = resolveCircleAgainstDebris(c.x, c.y, moved.x, moved.y, CIVILIAN_RADIUS, state.debris);
        const didNotMove = resolved.x === c.x && resolved.y === c.y;
        c.x = resolved.x; c.y = resolved.y;
        if (didNotMove && isBlocked(c.x + chosenX * 3, c.y + chosenY * 3, CIVILIAN_RADIUS)) {
          c.moveX = -c.moveX; c.moveY = -c.moveY;
        }
      }

      if (c.infected && c.illnessTicks >= 700) {
        if (ctx.rng() < state.round.lethality) {
          writeClassicAttribute(c, "health", 0);
          moduRuntime.emitTrigger("unitAttributeBecomesZero", { state, unitId: c.id, frame, attributeId: "health" });
          if (c.dead) { c.infected = false; c.symptomatic = false; addPulse(state, "death", c.x, c.y, 38, frame, 28); continue; }
          c.infected = false;
          c.dead = true;
          c.symptomatic = false;
          addPulse(state, "death", c.x, c.y, 38, frame, 28);
        } else {
          c.infected = false;
          c.recovered = true;
          c.symptomatic = false;
          c.immuneUntil = frame + 1500;
          writeClassicAttribute(c, "health", getClassicAttributeMaximum(c.unitTypeId, "health"));
        }
        c.illnessTicks = 0;
      }
      if (!c.infected && c.recovered && c.immuneUntil > 0 && frame >= c.immuneUntil) {
        c.recovered = false;
        c.immuneUntil = 0;
      }
    }

    // Real server-authoritative Modu projectile entities move and collide at fixed tick rate.
    stepModuProjectiles(state, frame);
    // The original frameTick script dispatches to native deterministic physics handlers.
    moduRuntime.emitTrigger("frameTick", { state, frame });

    // The original game pauses the outbreak during a short preparation countdown.
    // Once active, infection spreads in deterministic one-second beats.
    if (state.round.phase === "active" && frame % SPREAD_INTERVAL === 0) {
      // Freeze this tick's infectious sources so a newly infected civilian cannot
      // transmit again until the next one-second beat.
      const infectiousSources = Object.keys(state.civilians).sort().filter(id => state.civilians[id].infected && !state.civilians[id].dead);
      for (const infectedId of infectiousSources) {
        const source = state.civilians[infectedId];
        if (!source || !source.infected || source.dead) continue;
        for (const targetId of Object.keys(state.civilians).sort()) {
          const target = state.civilians[targetId];
          if (target.dead || target.infected || target.recovered || target.id === source.id) continue;
          if (distanceSq(source, target) > INFECTION_RADIUS * INFECTION_RADIUS) continue;
          let rate = state.round.infectionRate;
          for (const zone of state.sterileZones) {
            if (distanceSq(zone, source) < zone.radius * zone.radius || distanceSq(zone, target) < zone.radius * zone.radius) rate *= 0.28;
          }
          if (ctx.rng() < rate) {
            target.infected = true;
            target.symptomatic = false;
            target.illnessTicks = 0;
            target.symptom = ["cough", "sneeze", "fever", "fatigue"][ctx.int(4)];
            setMessage(state, `New infection detected near ${target.id}`, frame, 45);
          }
        }
      }
      for (const playerId of Object.keys(state.players).sort()) {
        const p = state.players[playerId];
        if (p.dead) continue;
        if (p.infected) {
          p.illnessTicks++;
          const maxHealth = getClassicAttributeMaximum(p.unitTypeId, "health");
          writeClassicAttribute(p, "health", Math.max(0, maxHealth * (1 - p.illnessTicks / 700)));
          if (readClassicAttribute(p, "health", 100) <= 0) {
            p.dead = true; p.infected = false;
            moduRuntime.emitTrigger("unitAttributeBecomesZero", { state, unitId: p.id, playerId: p.id, frame, attributeId: "health" });
          }
          continue;
        }
        for (const civId of Object.keys(state.civilians).sort()) {
          const c = state.civilians[civId];
          if (!c.infected || c.dead || distanceSq(p, c) > 54 * 54) continue;
          const exposure = p.maskOn ? 0.002 : 0.012;
          if (ctx.rng() < exposure) {
            p.infected = true;
            p.illnessTicks = 0;
            setMessage(state, "EXPOSED: you have contracted the virus — mask up or find a vaccine", frame, 160);
            break;
          }
        }
      }
    }

    if (state.round.phase === "active" && state.round.cureProgress >= 100 && !state.round.cureDiscovered) {
      state.round.cureDiscovered = true;
      for (const id of Object.keys(state.civilians)) {
        const c = state.civilians[id];
        if (c.infected && !c.dead) {
          c.infected = false;
          c.recovered = true;
          c.symptomatic = false;
          c.immuneUntil = frame + 3600;
          c.illnessTicks = 0;
        }
      }
      for (const id of Object.keys(state.players)) state.players[id].infected = false;
      state.round.phase = "victory";
      setMessage(state, "THE CURE IS READY — the outbreak has been contained!", frame, 100000);
      addPulse(state, "cure", WORLD_WIDTH / 2, WORLD_HEIGHT / 2, 500, frame, 90);
    }

    updateCounts(state);
    if (frame % 20 === 0) moduRuntime.emitTrigger("secondTick", { state, frame });
    stepModuLiveServices(state, frame, WALL_ROWS, TILE, MAP_COLS, MAP_ROWS);
    if (frame % 20 === 0) state.legacyDiagnostics = {
      ...moduRuntime.getInterpreterDiagnostics(state),
      ...getModuLiveServiceDiagnostics(state)
    };
    if (state.round.phase === "active" && state.round.infected === 0 && state.round.recovered > 0) {
      state.round.phase = "victory";
      setMessage(state, "OUTBREAK CONTAINED — no infected civilians remain", frame, 100000);
    }
    if (state.round.phase === "active" && state.round.infected === 0 && state.round.recovered === 0 && state.round.deaths >= POPULATION) {
      state.round.phase = "overrun";
      setMessage(state, "CITY LOST — the entire civilian population was lost", frame, 100000);
    }
    const living = state.round.infected + state.round.healthy + state.round.recovered;
    if (state.round.phase === "active" && living > 0 && state.round.infected / living >= 0.85) {
      state.round.phase = "overrun";
      setMessage(state, "CITY OVERRUN — the infection spread too far", frame, 100000);
    }
  },
  render(state) {
    // Keep a compact output shape for the renderer instead of copying unused fields.
    return {
      players: state.players,
      civilians: state.civilians,
      items: state.items,
      debris: state.debris,
      projectiles: state.projectiles,
      sterileZones: state.sterileZones,
      pulses: state.pulses,
      round: state.round,
      legacyDiagnostics: state.legacyDiagnostics
    };
  }
});
