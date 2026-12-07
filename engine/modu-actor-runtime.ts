import { AttributeManager } from "./modu-vendor/engine/core/game/Attribute.js";
import { AIComponent } from "./modu-vendor/engine/core/game/AI.js";
import { Entity } from "./modu-vendor/engine/core/ecs/Entity.js";
import { Vec2 } from "./modu-vendor/engine/core/math/Vec2.js";
import { TileMap } from "./modu-vendor/engine/core/map/TileMap.js";
import { Pathfinding } from "./modu-vendor/engine/core/map/Pathfinding.js";
import { CLASSIC_LEGACY_DATA } from "./classic-legacy-data.js";

export type ClassicEntityCategory = "unitTypes" | "itemTypes" | "projectileTypes" | "playerTypes";
export interface ClassicEntityDimensions {
  spriteWidth: number;
  spriteHeight: number;
  hitboxWidth: number;
  hitboxHeight: number;
  bodyType: string;
}

type ActorLike = {
  id: string;
  unitTypeId: string;
  entityKind?: string;
  projectileTypeId?: string;
  itemTypeId?: string;
  x: number;
  y: number;
  rotation?: number;
  infected?: boolean;
  dead?: boolean;
  recovered?: boolean;
  illnessTicks?: number;
  moveX?: number;
  moveY?: number;
  nextMoveFrame?: number;
  aiState?: string;
  aiTargetId?: string | null;
  aiDirectionX?: number;
  aiDirectionY?: number;
  attributes?: Record<string, number>;
  health?: number;
  speed?: number;
  [key: string]: any;
};

type LegacyGameState = {
  players: Record<string, ActorLike>;
  civilians: Record<string, ActorLike>;
  legacyVariables?: Record<string, unknown>;
  legacyEntityVariables?: Record<string, Record<string, unknown>>;
  legacyPlayerVariables?: Record<string, Record<string, unknown>>;
  [key: string]: any;
};

type ActorRuntime = {
  entity: Entity;
  attributes: AttributeManager;
  ai: AIComponent;
  typeId: string;
  nextPathFrame: number;
  route: Vec2[];
  routeIndex: number;
  targetId: string | null;
};

type RuntimeForState = { actors: Map<string, ActorRuntime>; tileMap: TileMap | null };
const runtimes = new WeakMap<object, RuntimeForState>();

function record(value: unknown): Record<string, any> {
  return value && typeof value === "object" ? value as Record<string, any> : {};
}
function finiteNumber(value: unknown, fallback = 0): number {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : fallback;
}
function getType(category: ClassicEntityCategory, typeId: string): Record<string, any> {
  return record(record(CLASSIC_LEGACY_DATA)[category]?.[typeId]);
}
function getAttributeCategory(actorOrType: ActorLike | string, explicit?: ClassicEntityCategory): ClassicEntityCategory {
  if (explicit) return explicit;
  if (typeof actorOrType === "string") return "unitTypes";
  if (actorOrType.projectileTypeId || actorOrType.entityKind === "projectile") return "projectileTypes";
  if (actorOrType.itemTypeId || actorOrType.entityKind === "item") return "itemTypes";
  if (actorOrType.playerTypeId || actorOrType.entityKind === "player-type") return "playerTypes";
  return "unitTypes";
}
function getAttributeDefinitions(typeId: string, category: ClassicEntityCategory = "unitTypes"): Record<string, any> {
  return record(getType(category, typeId).attributes);
}
function normaliseAttributeName(key: string, definition: Record<string, any>): string {
  return String(definition.name ?? key).trim().toLowerCase();
}
function getNumericDefault(definition: Record<string, any>): number | null {
  const value = definition.value ?? definition.default;
  return value === undefined || value === null || !Number.isFinite(Number(value)) ? null : Number(value);
}
function getNumericLimit(definition: Record<string, any>, key: "min" | "max", fallback: number): number {
  const value = definition[key];
  return value === undefined || value === null || !Number.isFinite(Number(value)) ? fallback : Number(value);
}

/** Load the original body's sprite and collider dimensions without scaling 2D pixel data. */
export function getClassicEntityDimensions(
  category: ClassicEntityCategory,
  typeId: string,
  bodyState = "default",
): ClassicEntityDimensions {
  const type = getType(category, typeId);
  const bodies = record(type.bodies);
  const selectedBody = record(bodies[bodyState] ?? bodies.default ?? bodies.dropped ?? bodies.selected ?? type.body ?? {});
  const physicsBody = record(type.body ?? {});
  const fixture = Array.isArray(selectedBody.fixtures) ? record(selectedBody.fixtures[0]) : {};
  const fixtureSize = record(fixture.size);
  const spriteWidth = Math.max(0, finiteNumber(selectedBody.width, finiteNumber(physicsBody.width, finiteNumber(selectedBody.size && record(selectedBody.size).width, 0))));
  const spriteHeight = Math.max(0, finiteNumber(selectedBody.height, finiteNumber(physicsBody.height, finiteNumber(selectedBody.size && record(selectedBody.size).height, 0))));
  const hitboxWidth = Math.max(0, finiteNumber(physicsBody.width, finiteNumber(fixtureSize.width, finiteNumber(selectedBody.width, spriteWidth))));
  const hitboxHeight = Math.max(0, finiteNumber(physicsBody.height, finiteNumber(fixtureSize.height, finiteNumber(selectedBody.height, spriteHeight))));
  return {
    spriteWidth,
    spriteHeight,
    hitboxWidth,
    hitboxHeight,
    bodyType: String(selectedBody.type ?? physicsBody.type ?? "none"),
  };
}

/** Build a plain serializable snapshot from the actual Attribute.ts definitions. */
export function createClassicAttributeState(typeId: string, category: ClassicEntityCategory = "unitTypes"): Record<string, number> {
  const result: Record<string, number> = {};
  for (const [key, value] of Object.entries(getAttributeDefinitions(typeId, category))) {
    const definition = record(value);
    const numeric = getNumericDefault(definition);
    if (numeric === null) continue;
    result[normaliseAttributeName(key, definition)] = numeric;
  }
  return result;
}

export function getClassicAttributeMaximum(typeId: string, attributeName: string, category: ClassicEntityCategory = "unitTypes"): number {
  const definitions = getAttributeDefinitions(typeId, category);
  const entry = Object.entries(definitions).find(([key, value]) =>
    normaliseAttributeName(key, record(value)) === attributeName.trim().toLowerCase());
  return entry ? getNumericLimit(record(entry[1]), "max", getNumericDefault(record(entry[1])) ?? 100) : 100;
}

export function readClassicAttribute(actor: ActorLike, name: string, fallback = 0): number {
  const fromBag = actor.attributes?.[name];
  const value = fromBag === undefined ? actor[name] : fromBag;
  return Math.max(0, finiteNumber(value, fallback));
}

export function writeClassicAttribute(actor: ActorLike, name: string, value: number): void {
  const category = getAttributeCategory(actor);
  const typeId = category === "projectileTypes" ? String(actor.projectileTypeId ?? actor.unitTypeId ?? "")
    : category === "itemTypes" ? String(actor.itemTypeId ?? actor.unitTypeId ?? "")
    : String(actor.unitTypeId ?? "");
  if (!actor.attributes || typeof actor.attributes !== "object") actor.attributes = createClassicAttributeState(typeId, category);
  const definitions = getAttributeDefinitions(typeId, category);
  const found = Object.entries(definitions).find(([key, definition]) => normaliseAttributeName(key, record(definition)) === name.trim().toLowerCase());
  let next = Number.isFinite(value) ? value : 0;
  if (found) {
    const definition = record(found[1]);
    next = Math.max(getNumericLimit(definition, "min", 0), Math.min(getNumericLimit(definition, "max", next), next));
  }
  actor.attributes[name.trim().toLowerCase()] = next;
  actor[name.trim().toLowerCase()] = next;
  if (category === "unitTypes") {
    const runtime = ensureActorRuntime(actor, actor.unitTypeId);
    runtime.attributes.set(name.trim().toLowerCase(), next);
  }
}

function ensureRuntimeForState(state: LegacyGameState): RuntimeForState {
  let runtime = runtimes.get(state as object);
  if (!runtime) {
    runtime = { actors: new Map(), tileMap: null };
    runtimes.set(state as object, runtime);
  }
  return runtime;
}

function ensureActorRuntime(actor: ActorLike, typeId = actor.unitTypeId, stateRuntime?: RuntimeForState): ActorRuntime {
  const runtimeForState = stateRuntime;
  let runtime = runtimeForState?.actors.get(actor.id);
  if (runtime && runtime.typeId === typeId) return runtime;

  const entity = new Entity(`legacy-actor-${actor.id}`);
  const attributes = new AttributeManager();
  const definitions = getAttributeDefinitions(typeId);
  for (const [key, rawDefinition] of Object.entries(definitions)) {
    const definition = record(rawDefinition);
    const name = normaliseAttributeName(key, definition);
    const fallback = getNumericDefault(definition);
    if (fallback === null) continue;
    attributes.define({
      name,
      value: fallback,
      min: getNumericLimit(definition, "min", 0),
      max: getNumericLimit(definition, "max", fallback),
      regeneration: finiteNumber(definition.regenerateSpeed, 0),
    });
  }
  if (attributes.get("health") === undefined) attributes.define({ name: "health", value: 100, min: 0, max: 100, regeneration: 0 });
  if (attributes.get("speed") === undefined) attributes.define({ name: "speed", value: 1, min: 0, max: 100, regeneration: 0 });
  entity.addComponent(attributes);

  const aiDefinition = record(getType("unitTypes", typeId).ai);
  const ai = new AIComponent({
    sightRange: finiteNumber(aiDefinition.sensorRadius, 200),
    attackRange: finiteNumber(aiDefinition.maxAttackRange, 30),
    maxIdleTime: 3000,
  });
  entity.addComponent(ai);
  runtime = { entity, attributes, ai, typeId, nextPathFrame: 0, route: [], routeIndex: 0, targetId: null };
  runtimeForState?.actors.set(actor.id, runtime);
  return runtime;
}

function syncActorAttributes(actor: ActorLike, runtime: ActorRuntime): void {
  if (!actor.attributes || typeof actor.attributes !== "object") actor.attributes = createClassicAttributeState(actor.unitTypeId);
  const source = actor.attributes;
  for (const [key, rawDefinition] of Object.entries(getAttributeDefinitions(actor.unitTypeId))) {
    const name = normaliseAttributeName(key, record(rawDefinition));
    const value = source[name];
    if (value !== undefined && runtime.attributes.get(name) !== undefined && Number.isFinite(Number(value))) {
      runtime.attributes.set(name, Number(value));
    }
  }
  for (const name of ["health", "speed"]) {
    const value = runtime.attributes.get(name);
    if (value !== undefined) {
      actor.attributes[name] = value;
      actor[name] = value;
    }
  }
}

function buildTileMap(wallRows: readonly string[], tileSize: number, cols: number, rows: number): TileMap {
  const map = new TileMap(cols, rows, tileSize, tileSize);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      map.setTile(x, y, { type: 0, walkable: wallRows[y]?.charAt(x) !== "1" });
    }
  }
  return map;
}

/** Ensure AttributeManager/AIComponent instances stay outside the JSON state but mirror back their values. */
export function syncClassicActorComponents(state: LegacyGameState): void {
  const runtime = ensureRuntimeForState(state);
  const live = new Set<string>();
  for (const [id, actor] of Object.entries(state.players ?? {})) {
    live.add(id);
    if (!actor.attributes) actor.attributes = createClassicAttributeState(actor.unitTypeId);
    const actorRuntime = ensureActorRuntime(actor, actor.unitTypeId, runtime);
    syncActorAttributes(actor, actorRuntime);
  }
  for (const [id, actor] of Object.entries(state.civilians ?? {})) {
    live.add(id);
    if (!actor.attributes) actor.attributes = createClassicAttributeState(actor.unitTypeId);
    const actorRuntime = ensureActorRuntime(actor, actor.unitTypeId, runtime);
    syncActorAttributes(actor, actorRuntime);
    actorRuntime.ai.update(50);
    actor.aiState = actorRuntime.ai.state;
  }
  for (const id of [...runtime.actors.keys()]) if (!live.has(id)) runtime.actors.delete(id);
}

/**
 * AI.ts + Pathfinding.ts adapter for the current authoritative modd.io tick.
 * It computes a cached path when the target changes or about once per second, not every frame.
 */
export function getClassicNpcAiDirection(
  state: LegacyGameState,
  civilian: ActorLike,
  frame: number,
  phase: string,
  wallRows: readonly string[],
  tileSize: number,
  mapCols: number,
  mapRows: number,
): { x: number; y: number } | null {
  const stateRuntime = ensureRuntimeForState(state);
  if (!stateRuntime.tileMap) stateRuntime.tileMap = buildTileMap(wallRows, tileSize, mapCols, mapRows);
  const runtime = ensureActorRuntime(civilian, civilian.unitTypeId, stateRuntime);
  if (!civilian.infected || phase !== "active" || civilian.dead) {
    runtime.ai.setState("wander");
    runtime.ai.targetEntityId = null as any;
    runtime.targetId = null;
    runtime.route = [];
    civilian.aiState = runtime.ai.state;
    civilian.aiTargetId = null;
    return null;
  }

  const targetStillValid = runtime.targetId
    ? state.civilians[runtime.targetId] && !state.civilians[runtime.targetId].dead && !state.civilians[runtime.targetId].infected
    : false;
  if (frame >= runtime.nextPathFrame || (runtime.targetId !== null && !targetStillValid)) {
    let target: ActorLike | null = null;
    let best = runtime.ai.sightRange * runtime.ai.sightRange;
    for (const id of Object.keys(state.civilians).sort()) {
      const other = state.civilians[id];
      if (other.id === civilian.id || other.dead || other.infected) continue;
      const dx = other.x - civilian.x;
      const dy = other.y - civilian.y;
      const d = dx * dx + dy * dy;
      if (d < best) { best = d; target = other; }
    }
    runtime.nextPathFrame = frame + 20;
    runtime.targetId = target?.id ?? null;
    runtime.route = [];
    runtime.routeIndex = 0;
    if (target && stateRuntime.tileMap) {
      runtime.ai.target = new Vec2(target.x, target.y);
      runtime.ai.targetEntityId = target.id;
      runtime.ai.setState("chase");
      const route = Pathfinding.findPath(stateRuntime.tileMap, new Vec2(civilian.x, civilian.y), new Vec2(target.x, target.y));
      runtime.route = route ?? [];
      runtime.routeIndex = runtime.route.length > 1 ? 1 : 0;
    } else {
      runtime.ai.target = null;
      runtime.ai.targetEntityId = null;
      runtime.ai.setState("wander");
    }
  }

  civilian.aiState = runtime.ai.state;
  civilian.aiTargetId = runtime.targetId;
  if (runtime.ai.state !== "chase" || !runtime.targetId) return null;
  const target = state.civilians[runtime.targetId];
  if (!target || target.dead || target.infected) return null;
  if (runtime.route.length > 0) {
    while (runtime.routeIndex < runtime.route.length - 1) {
      const waypoint = runtime.route[runtime.routeIndex];
      if (Math.hypot(waypoint.x - civilian.x, waypoint.y - civilian.y) > 10) break;
      runtime.routeIndex++;
    }
    const waypoint = runtime.route[Math.min(runtime.routeIndex, runtime.route.length - 1)];
    const dx = waypoint.x - civilian.x;
    const dy = waypoint.y - civilian.y;
    const length = Math.hypot(dx, dy);
    if (length > 0.001) return { x: dx / length, y: dy / length };
  }
  const dx = target.x - civilian.x;
  const dy = target.y - civilian.y;
  const length = Math.hypot(dx, dy);
  return length > 0.001 ? { x: dx / length, y: dy / length } : { x: 0, y: 0 };
}
