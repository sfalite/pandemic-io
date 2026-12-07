import { CLASSIC_LEGACY_DATA } from "./classic-legacy-data.js";
import { TriggerManager } from "./modu-vendor/engine/core/scripting/TriggerManager.js";
import { ConditionEvaluator } from "./modu-vendor/engine/core/scripting/ConditionEvaluator.js";
import { VariableStore } from "./modu-vendor/engine/core/scripting/VariableStore.js";
import { EventEmitter } from "./modu-vendor/engine/core/events/EventEmitter.js";
import { createClassicAttributeState, getClassicAttributeMaximum, getClassicEntityDimensions, readClassicAttribute, writeClassicAttribute } from "./modu-actor-runtime.js";

export interface ModuRuntimeContext<T> {
  state: T;
  frame: number;
  playerId?: string;
  unitId?: string;
  itemId?: string;
  projectileId?: string;
  scriptId?: string;
  trigger?: string;
  [key: string]: unknown;
}
type LegacyTrigger = string | { type?: string };
type LegacyScript = {
  id?: string; name?: string; key?: string; order?: number; triggers?: LegacyTrigger[];
  actions?: unknown[]; conditions?: unknown[]; scope?: string; parentTypeId?: string;
  originalScriptId?: string; parentCategory?: string;
};
type NativeHandler<T> = (context: ModuRuntimeContext<T>) => void;
type Flow = "break" | "continue" | "return" | undefined;
type ScriptRecord = { id: string; script: LegacyScript; scope: string; parentTypeId?: string; parentCategory?: string; originalId: string };
type Actor = Record<string, any>;
type RuntimeState = Record<string, any>;

export interface ModuRuntimeAdapters<T> {
  /** Use the room's existing deterministic state to spawn compatible entities. */
  createUnit?: (state: T, unitTypeId: string, position: { x: number; y: number }, ownerPlayerId: string | null, frame: number) => string | null;
  createProjectile?: (state: T, projectileTypeId: string, position: { x: number; y: number }, angle: number, frame: number, context: Record<string, unknown>) => string | null;
  createItem?: (state: T, itemTypeId: string, position: { x: number; y: number }, ownerPlayerId: string | null, frame: number) => string | null;
  setMessage?: (state: T, message: string, frame: number, duration: number) => void;
  isBlocked?: (x: number, y: number, radius: number) => boolean;
  onAttributeZero?: (state: T, entityId: string, attributeId: string, frame: number) => void;
}

const MAX_ACTION_DEPTH = 24;
const MAX_LOOP_ITERATIONS = 200;
const MAX_SCRIPT_DEPTH = 32;
const MAX_SCRIPTS_PER_TRIGGER = 300;
const MAX_SCHEDULED_ACTIONS = 80;
const globals = CLASSIC_LEGACY_DATA.scripts as Record<string, LegacyScript>;

const variableStoreCache = new WeakMap<object, VariableStore>();
function variableStoreFor(state: RuntimeState): VariableStore {
  const key = state as object;
  let store = variableStoreCache.get(key);
  if (store) return store;
  store = new VariableStore();
  const globalValues: Record<string, { value: unknown; type: string }> = {};
  for (const [name, value] of Object.entries(asRecord(state.legacyVariables))) globalValues[name] = { value, type: typeof value };
  store.loadGlobals(globalValues);
  for (const [entityId, values] of Object.entries(asRecord(state.legacyEntityVariables)))
    for (const [name, value] of Object.entries(asRecord(values))) store.setEntityVar(entityId, name, value, typeof value);
  for (const [playerId, values] of Object.entries(asRecord(state.legacyPlayerVariables)))
    for (const [name, value] of Object.entries(asRecord(values))) store.setPlayerVar(playerId, name, value, typeof value);
  variableStoreCache.set(key, store);
  return store;
}
const officialConditionEvaluator = new ConditionEvaluator();

function compareStable(a: string, b: string): number { return a < b ? -1 : a > b ? 1 : 0; }
function triggerName(trigger: LegacyTrigger): string { return typeof trigger === "string" ? trigger : String(trigger?.type ?? "unknown"); }
function asRecord(value: unknown): Record<string, any> { return value && typeof value === "object" ? value as Record<string, any> : {}; }
function asArray(value: unknown): any[] { return Array.isArray(value) ? value : []; }
function finite(value: unknown, fallback = 0): number { const n = typeof value === "number" ? value : Number(value); return Number.isFinite(n) ? n : fallback; }
function entityVariableKey(value: any): string {
  if (!value || typeof value !== "object") return String(value ?? "");
  return String(value.key ?? value.defaultKey ?? value.text ?? value.name ?? value.variableName ?? "");
}
function normaliseField(name: string): string {
  const aliases: Record<string, string> = {
    "infected?": "infected", "symptomatic?": "symptomatic", "human?": "human",
    "cleanable?": "cleanable", "isDebris?": "isDebris", "wall?": "wall",
    "symptomType": "symptom", "health ": "health",
  };
  const trimmed = name.trim();
  return aliases[trimmed] ?? trimmed;
}
function makeScriptRecords(): { records: ScriptRecord[]; byId: Map<string, ScriptRecord[]>; byTrigger: Map<string, ScriptRecord[]> } {
  const records: ScriptRecord[] = [];
  for (const [id, script] of Object.entries(globals)) records.push({ id, script: { ...script, id, scope: "global" }, scope: "global", originalId: id });
  const groups: Array<[string, Record<string, any>]> = [
    ["unit", asRecord(CLASSIC_LEGACY_DATA.unitTypes)], ["item", asRecord(CLASSIC_LEGACY_DATA.itemTypes)],
    ["projectile", asRecord(CLASSIC_LEGACY_DATA.projectileTypes)], ["player", asRecord(CLASSIC_LEGACY_DATA.playerTypes)],
  ];
  for (const [scope, types] of groups) {
    for (const [typeId, typeDef] of Object.entries(types)) {
      for (const [scriptId, script] of Object.entries(asRecord(typeDef.scripts))) {
        const id = `${scope}:${typeId}:${scriptId}`;
        records.push({
          id, originalId: scriptId, scope,
          parentTypeId: typeId,
          parentCategory: scope === "unit" ? "unitTypes" : scope === "item" ? "itemTypes" : scope === "projectile" ? "projectileTypes" : "playerTypes",
          script: { ...asRecord(script), id, scope, parentTypeId: typeId },
        });
      }
    }
  }
  records.sort((a, b) => {
    const ao = finite(a.script.order);
    const bo = finite(b.script.order);
    return ao === bo ? compareStable(a.id, b.id) : ao - bo;
  });
  const byId = new Map<string, ScriptRecord[]>();
  const byTrigger = new Map<string, ScriptRecord[]>();
  for (const entry of records) {
    for (const id of [entry.id, entry.originalId]) {
      const list = byId.get(id) ?? [];
      list.push(entry);
      byId.set(id, list);
    }
    for (const trigger of entry.script.triggers ?? []) {
      const name = triggerName(trigger);
      const list = byTrigger.get(name) ?? [];
      list.push(entry);
      byTrigger.set(name, list);
    }
  }
  return { records, byId, byTrigger };
}

export function createLegacyEntityVariableDefaults(typeId: string, category: "unitTypes" | "itemTypes" | "projectileTypes" | "playerTypes" = "unitTypes"): Record<string, unknown> {
  const types = asRecord((CLASSIC_LEGACY_DATA as any)[category]);
  const variables = asRecord(asRecord(types[typeId]).variables);
  const result: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(variables)) {
    const definition = asRecord(raw);
    result[key] = definition.default ?? definition.value ?? null;
  }
  return result;
}

export function createLegacyVariableDefaults(): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(asRecord(CLASSIC_LEGACY_DATA.variables))) {
    const value = asRecord(raw);
    result[key] = value.value ?? value.default ?? raw ?? null;
  }
  return result;
}

function deterministicRandom(state: RuntimeState): number {
  const before = Number.isFinite(Number(state.legacyRandomSeed)) ? Number(state.legacyRandomSeed) >>> 0 : 0x4d4f4455;
  const after = (Math.imul(before, 1664525) + 1013904223) >>> 0;
  state.legacyRandomSeed = after;
  return after / 0x100000000;
}
function actorMaps(state: RuntimeState): { players: Record<string, Actor>; civilians: Record<string, Actor>; items: any[]; projectiles: any[] } {
  if (!state.legacyVariables || typeof state.legacyVariables !== "object") state.legacyVariables = createLegacyVariableDefaults();
  if (!state.legacyEntityVariables || typeof state.legacyEntityVariables !== "object") state.legacyEntityVariables = {};
  if (!state.legacyPlayerVariables || typeof state.legacyPlayerVariables !== "object") state.legacyPlayerVariables = {};
  if (!Array.isArray(state.items)) state.items = [];
  return { players: asRecord(state.players), civilians: asRecord(state.civilians), items: asArray(state.items), projectiles: asArray(state.projectiles) };
}
function getActor(state: RuntimeState, id: unknown): Actor | undefined {
  const key = typeof id === "string" ? id : id && typeof id === "object" ? String((id as any).id ?? "") : "";
  if (!key) return undefined;
  const maps = actorMaps(state);
  const actor = maps.players[key] ?? maps.civilians[key];
  if (actor) return actor;
  const worldItem = maps.items.find(item => item.id === key);
  if (worldItem) return worldItem as Actor;
  const item = Object.values(maps.players).flatMap(p => asArray(p.inventory?.items)).find((candidate: any) => candidate.id === key);
  if (item) return item as Actor;
  return maps.projectiles.find(projectile => projectile.id === key) as Actor | undefined;
}
function getActorId(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) return value;
  if (value && typeof value === "object" && typeof (value as any).id === "string") return (value as any).id;
  return null;
}
function entityTypeId(state: RuntimeState, id: unknown): string {
  const key = getActorId(id);
  if (!key) return "";
  const maps = actorMaps(state);
  const actor = maps.players[key] ?? maps.civilians[key];
  if (actor) return String(actor.unitTypeId ?? "");
  const worldItem = maps.items.find(item => String(item.id) === key);
  if (worldItem) return String(worldItem.itemTypeId ?? "");
  const projectile = maps.projectiles.find(p => String(p.id) === key);
  if (projectile) return String(projectile.projectileTypeId ?? "");
  for (const player of Object.values(maps.players)) {
    const item = asArray(player.inventory?.items).find((candidate: any) => String(candidate.id) === key);
    if (item) return String(item.itemTypeId ?? "");
  }
  return "";
}
function makeVariableReference(node: any, state: RuntimeState): Record<string, unknown> {
  const variable = node.variable ?? node;
  return { __legacyEntityVariable: entityVariableKey(variable), entityId: getActorId(evalValue(node.entity, state, { state, frame: 0 } as any)) };
}
function readEntityVariable(state: RuntimeState, id: string, name: string): unknown {
  const key = normaliseField(name);
  const actor = getActor(state, id);
  // Native, changing fields are authoritative; default values in the legacy variable bag must not mask them.
  if (actor) {
    if (key === "human") return actor.human ?? (id in asRecord(state.players));
    if (key === "infected" || key === "symptomatic" || key === "recovered" || key === "dead") return actor[key];
    if (key === "symptom") return actor.symptom ?? actor.symptomType;
    if (key === "health" || key === "speed") return readClassicAttribute(actor, key, finite(actor[key]));
  }
  const cached = variableStoreFor(state).getEntityVar(id, name);
  if (cached !== undefined) return cached;
  const vars = asRecord(asRecord(state.legacyEntityVariables)[id]);
  if (Object.prototype.hasOwnProperty.call(vars, name)) return vars[name];
  if (Object.prototype.hasOwnProperty.call(vars, key)) return vars[key];
  return actor ? actor[key] : undefined;
}
function writeEntityVariable(state: RuntimeState, id: string, name: string, value: unknown): void {
  const maps = actorMaps(state);
  if (!asRecord(state.legacyEntityVariables)[id]) state.legacyEntityVariables[id] = {};
  state.legacyEntityVariables[id][name] = value;
  variableStoreFor(state).setEntityVar(id, name, value);
  const actor = getActor(state, id);
  if (!actor) return;
  const field = normaliseField(name);
  if (field === "health" || field === "speed") writeClassicAttribute(actor, field, finite(value));
  else if (field === "infected" || field === "symptomatic" || field === "recovered" || field === "dead" || field === "symptom") actor[field] = value;
  else actor[field] = value;
  void maps;
}
function attributeNameFromId(id: string): string {
  const defs = asRecord(CLASSIC_LEGACY_DATA.attributeTypes);
  const def = asRecord(defs[id]);
  return String(def.name ?? id).trim().toLowerCase();
}
function readAttribute(state: RuntimeState, id: unknown, nameOrId: unknown): number {
  const actor = getActor(state, id);
  const rawName = String(nameOrId ?? "health");
  const name = rawName === "health" || rawName === "speed" ? rawName : attributeNameFromId(rawName);
  if (!actor) return 0;
  return readClassicAttribute(actor, name, finite(actor[name]));
}
function writeAttribute(state: RuntimeState, id: unknown, nameOrId: unknown, value: unknown, setMessage?: ModuRuntimeAdapters<any>["setMessage"], frame = 0, onAttributeZero?: ModuRuntimeAdapters<any>["onAttributeZero"]): void {
  const actorId = getActorId(id);
  const actor = getActor(state, actorId);
  if (!actor || !actorId) return;
  const rawName = String(nameOrId ?? "health");
  const name = rawName === "health" || rawName === "speed" ? rawName : attributeNameFromId(rawName);
  const before = readClassicAttribute(actor, name, finite(actor[name]));
  writeClassicAttribute(actor, name, finite(value));
  const after = readClassicAttribute(actor, name, finite(actor[name]));
  if (name === "health" && before > 0 && after <= 0) {
    actor.healthZeroFrame = frame;
    actor.dead = actor.dead ?? false;
    if (setMessage && !actor.dead) setMessage(state, `${actor.name ?? actor.id ?? "Unit"} health reached zero`, frame, 50);
    if (onAttributeZero) onAttributeZero(state as any, actorId, name, frame);
  }
}
function findPosition(node: any, state: RuntimeState, context: ModuRuntimeContext<any>): { x: number; y: number } {
  const value = evalValue(node, state, context);
  if (value && typeof value === "object") return { x: finite((value as any).x), y: finite((value as any).y) };
  return { x: 0, y: 0 };
}
function mapActors(state: RuntimeState): Array<{ id: string; actor: Actor; kind: string }> {
  const maps = actorMaps(state);
  const result: Array<{ id: string; actor: Actor; kind: string }> = [];
  for (const [id, actor] of Object.entries(maps.players)) result.push({ id, actor, kind: "player" });
  for (const [id, actor] of Object.entries(maps.civilians)) result.push({ id, actor, kind: "unit" });
  return result.sort((a, b) => compareStable(a.id, b.id));
}
function entityBoundsFor(state: RuntimeState, id: string): { x: number; y: number; width: number; height: number } | null {
  const actor = getActor(state, id);
  if (!actor) return null;
  const key = entityTypeId(state, id);
  const isProjectile = actor.projectileTypeId !== undefined;
  const isItem = actor.itemTypeId !== undefined;
  const shape = getClassicEntityDimensions(isProjectile ? "projectileTypes" : isItem ? "itemTypes" : "unitTypes", key, isItem ? "dropped" : "default");
  const width = Math.max(1, shape.hitboxWidth || shape.spriteWidth || 40);
  const height = Math.max(1, shape.hitboxHeight || shape.spriteHeight || 40);
  return { x: finite(actor.x) - width / 2, y: finite(actor.y) - height / 2, width, height };
}
function regionEntityIds(state: RuntimeState, regionNode: any, context: ModuRuntimeContext<any>): string[] {
  const region = evalValue(regionNode, state, context) ?? { x: 0, y: 0, width: 61 * 64, height: 57 * 64 };
  const rx = finite(region.x), ry = finite(region.y), rw = Math.max(0, finite(region.width)), rh = Math.max(0, finite(region.height));
  const right = rx + rw, bottom = ry + rh;
  const ids = new Set<string>();
  for (const entry of mapActors(state)) {
    const bounds = entityBoundsFor(state, entry.id);
    if (bounds && bounds.x <= right && bounds.x + bounds.width >= rx && bounds.y <= bottom && bounds.y + bounds.height >= ry) ids.add(entry.id);
  }
  for (const item of actorMaps(state).items) {
    const bounds = entityBoundsFor(state, String(item.id));
    if (bounds && bounds.x <= right && bounds.x + bounds.width >= rx && bounds.y <= bottom && bounds.y + bounds.height >= ry) ids.add(String(item.id));
  }
  for (const projectile of actorMaps(state).projectiles) {
    const bounds = entityBoundsFor(state, String(projectile.id));
    if (bounds && bounds.x <= right && bounds.x + bounds.width >= rx && bounds.y <= bottom && bounds.y + bounds.height >= ry) ids.add(String(projectile.id));
  }
  for (const player of Object.values(actorMaps(state).players)) for (const item of asArray(player.inventory?.items)) {
    if (item && typeof item.id === "string") {
      const itemId = item.id;
      // Inventory items have no world coordinate until dropped, so they are excluded from a world region.
      void itemId;
    }
  }
  return [...ids].sort();
}
function resolveGroup(groupNode: any, state: RuntimeState, context: ModuRuntimeContext<any>): string[] {
  if (groupNode && typeof groupNode === "object" && groupNode.function === "entitiesInRegion") return regionEntityIds(state, groupNode.region, context);
  const groupValue = evalValue(groupNode, state, context);
  if (Array.isArray(groupValue)) return groupValue.map(getActorId).filter((x): x is string => !!x);
  const maps = actorMaps(state);
  if (typeof groupValue === "string") {
    if (groupValue === "humanPlayers" || groupValue === "allPlayers") return Object.keys(maps.players).sort();
    if (groupValue === "allUnits" || groupValue === "allEntities") return mapActors(state).map(x => x.id);
    if (groupValue === "allProjectiles") return maps.projectiles.map(p => String(p.id));
  }
  if (groupNode && typeof groupNode === "object" && groupNode.function) {
    const f = String(groupNode.function);
    if (f === "humanPlayers" || f === "allPlayers") return Object.keys(maps.players).sort();
    if (f === "allUnits") return mapActors(state).map(x => x.id);
    if (f === "allUnitsOwnedByPlayer") { const playerId = getActorId(evalValue(groupNode.player, state, context)); return Object.keys(maps.civilians).filter(id => playerId && maps.civilians[id].ownerPlayerId === playerId).sort(); }
    if (f === "allEntities") return [...mapActors(state).map(x => x.id), ...maps.items.map(item => String(item.id)), ...maps.projectiles.map(p => String(p.id))].sort();
    if (f === "allItems") return [...maps.items.map(item => String(item.id)), ...Object.values(maps.players).flatMap(p => asArray(p.inventory?.items).map(item => String(item.id)))].sort();
    if (f === "allProjectiles") return maps.projectiles.map(p => String(p.id)).sort();
    if (f === "entitiesInRegion") return regionEntityIds(state, groupNode.region, context);
  }
  return [];
}
function compareValues(operator: string, left: any, right: any): boolean {
  if (operator === "AND") return Array.isArray(left) ? left.every(Boolean) : Boolean(left && right);
  if (operator === "OR") return Boolean(left || right);
  if (operator === "==") return left === undefined ? right === undefined || right === false : (left == right);
  if (operator === "!=") return left != right;
  if (operator === "<") return finite(left) < finite(right);
  if (operator === ">") return finite(left) > finite(right);
  if (operator === "<=") return finite(left) <= finite(right);
  if (operator === ">=") return finite(left) >= finite(right);
  return false;
}

function evalValue(node: any, state: RuntimeState, context: ModuRuntimeContext<any>): any {
  if (node === null || node === undefined || typeof node !== "object") return node;
  if (Array.isArray(node)) {
    if (node[0] && typeof node[0] === "object" && typeof node[0].operator === "string") return evalCondition(node, state, context);
    return node.map(item => evalValue(item, state, context));
  }
  if (typeof node.function !== "string") {
    if (typeof node.text === "string" && Object.keys(node).every(key => ["text", "dataType", "key", "defaultKey", "entity"].includes(key))) return node.text;
    return node;
  }
  const f = node.function;
  const maps = actorMaps(state);
  const currentActorId = getActorId((context as any).thisEntity ?? (context as any).selectedUnit ?? context.unitId ?? (context as any).triggeringUnitId ?? (context as any).selectedPlayer ?? context.playerId);
  const currentPlayerId = getActorId((context as any).selectedPlayer ?? context.playerId ?? (context as any).triggeringPlayerId);
  const resolve = (value: any) => evalValue(value, state, context);
  switch (f) {
    case "getVariable": return variableStoreFor(state).getGlobal(String(node.variableName ?? node.name ?? ""));
    case "getPlayerVariable":
    case "getValueOfPlayerVariable": {
      const playerId = getActorId(resolve(node.player ?? currentPlayerId));
      return playerId ? variableStoreFor(state).getPlayerVar(playerId, String(node.variableName ?? entityVariableKey(node.variable) ?? "")) : undefined;
    }
    case "getEntityVariable": return { __legacyEntityVariable: entityVariableKey(node.variable), entityId: getActorId(resolve(node.entity ?? currentActorId)) };
    case "getValueOfEntityVariable": {
      const ref = resolve(node.variable);
      const id = getActorId(resolve(node.entity ?? (ref as any)?.entityId ?? currentActorId));
      const name = String((ref as any)?.__legacyEntityVariable ?? entityVariableKey(node.variable));
      return id ? readEntityVariable(state, id, name) : undefined;
    }
    case "getEntityAttribute": return readAttribute(state, resolve(node.entity ?? currentActorId), resolve(node.attribute ?? "health"));
    case "getPlayerAttribute": return readAttribute(state, resolve(node.entity ?? node.player ?? currentPlayerId), resolve(node.attribute ?? "health"));
    case "entityAttributeMax": { const entityId = getActorId(resolve(node.entity ?? currentActorId)); const actor = entityId ? getActor(state, entityId) : undefined; const category = actor?.projectileTypeId ? "projectileTypes" : actor?.itemTypeId ? "itemTypes" : "unitTypes"; return getClassicAttributeMaximum(entityTypeId(state, entityId), attributeNameFromId(String(resolve(node.attribute ?? "health"))), category); }
    case "getTriggeringUnit": return getActorId(context.unitId ?? (context as any).triggeringUnitId ?? context.playerId ?? currentActorId);
    case "getTriggeringPlayer": return getActorId(context.playerId ?? (context as any).triggeringPlayerId ?? currentPlayerId);
    case "getTriggeringItem": return getActorId(context.itemId ?? (context as any).triggeringItemId);
    case "getTriggeringProjectile": return getActorId(context.projectileId ?? (context as any).triggeringProjectileId);
    case "thisEntity": return getActorId((context as any).thisEntity ?? currentActorId);
    case "selectedUnit": return getActorId((context as any).selectedUnit ?? currentActorId);
    case "selectedPlayer": return getActorId((context as any).selectedPlayer ?? currentPlayerId);
    case "getSelectedEntity": return getActorId((context as any).selectedEntity ?? currentActorId);
    case "getPlayerSelectedUnit": return getActorId(resolve(node.player ?? currentPlayerId));
    case "getOwner": return getActorId(resolve(node.entity)) && (getActor(state, resolve(node.entity)) as any)?.ownerPlayerId || getActorId(resolve(node.entity));
    case "getPlayerUsername": return getActor(state, resolve(node.player ?? currentPlayerId))?.name ?? "";
    case "getEntityType": return entityTypeId(state, resolve(node.entity ?? currentActorId));
    case "getUnitTypeOfUnit": return entityTypeId(state, resolve(node.entity ?? node.unit ?? currentActorId));
    case "getItemTypeOfItem": return String(resolve(node.item ?? context.itemId) ?? "");
    case "getProjectileTypeOfProjectile": return String(maps.projectiles.find(p => p.id === getActorId(resolve(node.projectile ?? context.projectileId)))?.projectileTypeId ?? "");
    case "getEntityPosition": { const a = getActor(state, resolve(node.entity ?? currentActorId)); const p = maps.projectiles.find(x => x.id === getActorId(resolve(node.entity ?? node.projectile ?? context.projectileId))); return a ? { x: finite(a.x), y: finite(a.y) } : p ? { x: finite(p.x), y: finite(p.y) } : { x: 0, y: 0 }; }
    case "getPositionX": return finite(resolve(node.position ?? node.value)?.x, finite(resolve(node.x)));
    case "getPositionY": return finite(resolve(node.position ?? node.value)?.y, finite(resolve(node.y)));
    case "xyCoordinate": return { x: finite(node.x), y: finite(node.y) };
    case "getEntityVelocityX": return finite(getActor(state, resolve(node.entity ?? currentActorId))?.velocityX);
    case "getEntityVelocityY": return finite(getActor(state, resolve(node.entity ?? currentActorId))?.velocityY);
    case "getNumberOfUnitsOfUnitType": { const typeId = String(resolve(node.unitType) ?? ""); return mapActors(state).filter(x => x.actor.unitTypeId === typeId && !x.actor.dead).length; }
    case "getPlayerCount": return Object.keys(maps.players).length;
    case "getEntity": return getActorId(resolve(node.entity ?? node.id));
    case "getRandomNumberBetween": { const min = finite(resolve(node.min)); const max = finite(resolve(node.max)); return Math.floor(min + deterministicRandom(state) * (max - min + 1)); }
    case "getMin": return Math.min(finite(resolve(node.num1 ?? node.value1)), finite(resolve(node.num2 ?? node.value2)));
    case "getMax": return Math.max(finite(resolve(node.num1 ?? node.value1)), finite(resolve(node.num2 ?? node.value2)));
    case "mathFloor": return Math.floor(finite(resolve(node.value ?? node.number)));
    case "squareRoot": return Math.sqrt(Math.max(0, finite(resolve(node.number ?? node.value))));
    case "calculate": return calculate(node, state, context);
    case "concat": return String(resolve(node.textA ?? node.text1 ?? "")) + String(resolve(node.textB ?? node.text2 ?? ""));
    case "toLowerCase": return String(resolve(node.string ?? node.value ?? "")).toLowerCase();
    case "toUpperCase": return String(resolve(node.string ?? node.value ?? "")).toUpperCase();
    case "toFixed": return finite(resolve(node.value)).toFixed(Math.max(0, Math.min(12, Math.trunc(finite(resolve(node.precision))))));
    case "getLengthOfString": return String(resolve(node.string ?? node.value ?? "")).length;
    case "subString": return String(resolve(node.sourceString ?? node.string ?? "")).includes(String(resolve(node.patternString ?? "")));
    case "substringOf": return String(resolve(node.string ?? node.sourceString ?? "")).includes(String(resolve(node.substring ?? node.patternString ?? "")));
    case "replaceValuesInString": return String(resolve(node.sourceString ?? "")).split(String(resolve(node.oldValue ?? ""))).join(String(resolve(node.newValue ?? "")));
    case "getStringArrayLength": { const v = resolve(node.array ?? node.value); return Array.isArray(v) ? v.length : String(v ?? "").length; }
    case "getStringArrayElement": { const v = resolve(node.array ?? node.value); return Array.isArray(v) ? v[Math.trunc(finite(resolve(node.index)))] : String(v ?? "").split(",")[Math.trunc(finite(resolve(node.index)))]; }
    case "emptyObject": return {};
    case "undefinedValue": return undefined;
    case "allPlayers": case "humanPlayers": return Object.keys(maps.players).sort();
    case "allUnits": return mapActors(state).map(x => x.id);
    case "allProjectiles": return maps.projectiles.map(p => String(p.id)).sort();
    case "entitiesInRegion": return regionEntityIds(state, node.region, context);
    case "getSourceUnitOfProjectile": { const projectile = maps.projectiles.find(p => String(p.id) === getActorId(resolve(node.entity ?? node.projectile ?? context.projectileId))); return projectile?.ownerPlayerId && getActor(state, projectile.ownerPlayerId) ? projectile.ownerPlayerId : null; }
    case "allItems": return mapActors(state).flatMap(x => asArray(x.actor.inventory?.items).map(item => String(item.id)));
    case "getItemCurrentlyHeldByUnit": { const actor = getActor(state, resolve(node.unit ?? currentActorId)); const index = Math.trunc(finite(actor?.tool ?? actor?.inventory?.selectedSlot)); return asArray(actor?.inventory?.items).find(item => item.slot === index)?.id ?? null; }
    case "getItemAtSlot": { const actor = getActor(state, resolve(node.unit ?? currentActorId)); return asArray(actor?.inventory?.items).find(item => item.slot === Math.trunc(finite(resolve(node.slot))))?.id ?? null; }
    case "getItemQuantity": { for (const actor of Object.values(maps.players)) { const item = asArray(actor.inventory?.items).find(it => it.id === resolve(node.item) || it.itemTypeId === resolve(node.item)); if (item) return item.quantity; } return 0; }
    case "entityFacingAngle": case "unitsFacingAngle": return finite(getActor(state, resolve(node.unit ?? node.entity ?? currentActorId))?.rotation);
    case "toRadians": return finite(resolve(node.degrees ?? node.value)) * Math.PI / 180;
    case "dynamicRegion": return { x: finite(resolve(node.x)), y: finite(resolve(node.y)), width: finite(resolve(node.width)), height: finite(resolve(node.height)) };
    case "getEntireMapRegion": return { x: 0, y: 0, width: 61 * 64, height: 57 * 64 };
    case "getRandomPositionInRegion": { const region = resolve(node.region) ?? { x: 0, y: 0, width: 61 * 64, height: 57 * 64 }; return { x: finite(region.x) + deterministicRandom(state) * Math.max(0, finite(region.width)), y: finite(region.y) + deterministicRandom(state) * Math.max(0, finite(region.height)) }; }
    case "getPositionInFrontOfPosition": { const p = resolve(node.position) ?? { x: 0, y: 0 }; const angle = finite(resolve(node.angle)); const range = finite(resolve(node.distance), 32); return { x: finite(p.x) + Math.cos(angle) * range, y: finite(p.y) + Math.sin(angle) * range }; }
    case "playerIsControlledByHuman": return !!getActor(state, resolve(node.player ?? currentPlayerId));
    case "isPlayerLoggedIn": return false;
    case "roleExistsForPlayer": return false;
    case "getLastChatMessageSentByPlayer": return String(asRecord(state.legacyPlayerVariables)[String(resolve(node.player ?? currentPlayerId))]?.lastChatMessage ?? "");
    case "getLastCreatedUnit": return state.legacyVariables.__lastCreatedUnit ?? null;
    case "getLastCreatedItem": return state.legacyVariables.__lastCreatedItem ?? null;
    case "getLastCreatedProjectile": return state.legacyVariables.__lastCreatedProjectile ?? null;
    case "getLastAttackedUnit": return (context as any).lastAttackedUnit ?? null;
    case "getLastAttackingUnit": return (context as any).lastAttackingUnit ?? null;
    case "getLastCastingUnit": return (context as any).lastCastingUnit ?? null;
    case "getLastPlayerSelectingDialogueOption": return currentPlayerId;
    case "entityBounds": return entityBoundsFor(state, getActorId(resolve(node.entity ?? currentActorId)) ?? "") ?? { x: 0, y: 0, width: 0, height: 0 };
    case "getCameraWidth": return 1150;
    case "getCameraHeight": return 680;
    case "getEntityTypeOfEntity": return entityTypeId(state, resolve(node.entity));
    case "getAttributeTypeOfAttribute": return attributeNameFromId(String(resolve(node.entity) ?? "health"));
    case "getTriggeringAttribute": return (context as any).attributeId ?? null;
    case "getItemType": return String(resolve(node.item) ?? "");
    case "objectToString": return JSON.stringify(resolve(node.object) ?? {});
    case "insertStringArrayElement": { const array = resolve(node.array); const list = Array.isArray(array) ? [...array] : String(array ?? "").split(","); const index = Math.max(0, Math.min(list.length, Math.trunc(finite(resolve(node.index))))); list.splice(index, 0, String(resolve(node.value) ?? "")); return list; }
    default:
      state.__legacyDiagnosticFunctions = asRecord(state.__legacyDiagnosticFunctions);
      state.__legacyDiagnosticFunctions[f] = finite(state.__legacyDiagnosticFunctions[f]) + 1;
      return undefined;
  }
}

function calculate(node: any, state: RuntimeState, context: ModuRuntimeContext<any>): number {
  const items = asArray(node.items);
  if (!items.length) return finite(evalValue(node.value, state, context));
  const operator = String(asRecord(items[0]).operator ?? "");
  const values = items.slice(1).map(item => finite(evalValue(item, state, context)));
  if (!values.length) return 0;
  let result = values[0];
  for (const value of values.slice(1)) {
    if (operator === "+") result += value;
    else if (operator === "-") result -= value;
    else if (operator === "*") result *= value;
    else if (operator === "/") result = value === 0 ? 0 : result / value;
    else if (operator === "%") result = value === 0 ? 0 : result % value;
    else if (operator === "^") result = Math.pow(result, value);
    else if (operator === "min") result = Math.min(result, value);
    else if (operator === "max") result = Math.max(result, value);
  }
  return Number.isFinite(result) ? result : 0;
}
function evalCondition(condition: any, state: RuntimeState, context: ModuRuntimeContext<any>): boolean {
  const resolve = (value: any) => evalValue(value, state, context);
  if (Array.isArray(condition)) {
    const spec = asRecord(condition[0]);
    const operator = String(spec.operator ?? "");
    if (!operator) return condition.length > 1 ? !!resolve(condition[1]) : false;
    if (condition.length <= 2 && condition[2] === undefined) return !!resolve(condition[1]);
    // Preserve the original Taro list semantics for compound conditions; use the official evaluator for comparisons.
    if (operator === "AND") return asArray(condition[1]).every(c => evalCondition(c, state, context));
    if (operator === "OR") return asArray(condition[1]).some(c => evalCondition(c, state, context));
  }
  return officialConditionEvaluator.evaluate(condition, resolve);
}

export function createModuEngineRuntime<T>(nativeHandlers: Record<string, NativeHandler<T>>, adapters: ModuRuntimeAdapters<T> = {}) {
  const { records, byId } = makeScriptRecords();
  const recordsByRuntimeId = new Map(records.map(entry => [entry.id, entry]));
  const officialTriggerManager = new TriggerManager();
  const indexedScripts: Record<string, any> = {};
  for (const entry of records) indexedScripts[entry.id] = {
    ...entry.script,
    name: String(entry.script.name ?? entry.id),
    triggers: asArray(entry.script.triggers).map(triggerName),
    actions: asArray(entry.script.actions),
    parent: entry.parentTypeId,
    parentCategory: entry.parentCategory,
  };
  officialTriggerManager.load(indexedScripts);
  const scheduled = new WeakMap<object, Array<{ dueFrame: number; actions: any[]; context: Record<string, unknown> }>>();
  const internal = new WeakMap<object, { actionsExecuted: number; scriptsExecuted: number; triggersFired: number; loopLimitHits: number; unsupportedActions: Record<string, number>; unsupportedFunctions: Record<string, number> }>();
  const diagnostics = (state: T) => {
    let item = internal.get(state as object);
    if (!item) {
      item = { actionsExecuted: 0, scriptsExecuted: 0, triggersFired: 0, loopLimitHits: 0, unsupportedActions: {}, unsupportedFunctions: {} };
      internal.set(state as object, item);
    }
    const stateAny = state as RuntimeState;
    const reportedFunctions = asRecord(stateAny.__legacyDiagnosticFunctions);
    item.unsupportedFunctions = { ...reportedFunctions };
    return item;
  };
  const runtimeEvents = new EventEmitter();
  runtimeEvents.on("trigger", (...args: unknown[]) => {
    const event = args[0] as { state?: T } | undefined;
    if (event?.state) diagnostics(event.state).triggersFired++;
  });
  function contextualActorId(context: Record<string, any>): string | null {
    return getActorId(context.unitId ?? context.triggeringUnitId ?? context.playerId ?? context.thisEntity ?? context.selectedUnit);
  }
  function actorMatchesType(state: RuntimeState, id: string, typeId: string): boolean { return entityTypeId(state, id) === typeId; }
  function executeScript(entry: ScriptRecord, context: ModuRuntimeContext<T>, depth = 0): boolean {
    const state = context.state as RuntimeState;
    if (depth > MAX_SCRIPT_DEPTH) { diagnostics(context.state).loopLimitHits++; return false; }
    const script = entry.script;
    if (Array.isArray(script.conditions) && script.conditions.length && !evalCondition(script.conditions, state, context as any)) return false;
    diagnostics(context.state).scriptsExecuted++;
    const id = entry.originalId;
    const handler = nativeHandlers[id];
    if (handler) {
      try { handler({ ...context, scriptId: entry.id, trigger: context.trigger }); }
      catch (error) { setDiagnosticMessage(state, `Native script ${entry.id} failed: ${String(error)}`, context.frame); }
    }
    executeActions(asArray(script.actions), context, depth + 1);
    return true;
  }
  function setDiagnosticMessage(state: RuntimeState, message: string, frame: number): void {
    if (adapters.setMessage) adapters.setMessage(state as T, message.slice(0, 180), frame, 60);
    else if (state.round) { state.round.message = message.slice(0, 180); state.round.messageUntil = frame + 60; }
  }
  function runScriptById(id: string, context: ModuRuntimeContext<T>, depth = 0): boolean {
    const candidates = byId.get(id) ?? [];
    if (!candidates.length) return false;
    const state = context.state as RuntimeState;
    const actorId = contextualActorId(context as any);
    const actorType = actorId ? entityTypeId(state, actorId) : "";
    let target: ScriptRecord | undefined = candidates.find(entry => entry.scope === "global");
    if (!target && actorType) target = candidates.find(entry => entry.parentTypeId === actorType);
    if (!target) target = candidates[0];
    return executeScript(target, { ...context, scriptId: target.id, trigger: context.trigger ?? "manual" }, depth);
  }
  function setVariable(state: RuntimeState, name: string, value: unknown): void {
    if (!state.legacyVariables || typeof state.legacyVariables !== "object") state.legacyVariables = createLegacyVariableDefaults();
    state.legacyVariables[name] = value;
    variableStoreFor(state).setGlobal(name, value);
  }
  function spawnItemOnActor(state: RuntimeState, actorId: string, itemTypeId: string, quantity = 1): boolean {
    const actor = getActor(state, actorId);
    if (!actor || !actor.inventory || !Array.isArray(actor.inventory.items)) return false;
    const found = actor.inventory.items.find((item: any) => item.itemTypeId === itemTypeId);
    if (found) { found.quantity = Math.max(0, finite(found.quantity)) + quantity; return true; }
    const slot = actor.inventory.items.find((item: any) => item.quantity === 0)?.slot ?? actor.inventory.items.length;
    if (slot >= finite(actor.inventory.capacity, 5)) return false;
    actor.inventory.items.push({ id: `legacy-item-${actorId}-${itemTypeId}-${contextualActorId({ unitId: actorId }) ?? actorId}`, itemTypeId, name: String(asRecord(asRecord(CLASSIC_LEGACY_DATA.itemTypes)[itemTypeId]).name ?? itemTypeId), slot, quantity, selected: false });
    return true;
  }
  function createEntity(state: RuntimeState, action: any, context: ModuRuntimeContext<T>): void {
    const category = String(action.entityType ?? "");
    const typeId = String(evalValue(action.unitType ?? action.itemType ?? action.projectileType ?? action.entity, state, context as any) ?? "");
    const position = findPosition(action.position, state, context as any);
    const ownerNode = action.player ?? (action.unitType ? action.entity : undefined);
    const ownerId = getActorId(evalValue(ownerNode, state, context as any));
    let created: string | null = null;
    if (category === "projectileTypes" || action.projectileType) {
      const angle = finite(evalValue(action.angle, state, context as any));
      if (adapters.createProjectile) created = adapters.createProjectile(context.state, typeId, position, angle, context.frame, { ...context, action: { ...action, force: finite(evalValue(action.force, state, context as any)) } });
      if (created) { setVariable(state, "__lastCreatedProjectile", created); (context as any).lastCreatedProjectile = created; }
      return;
    }
    if (category === "itemTypes" || action.itemType) {
      if (adapters.createItem) created = adapters.createItem(context.state, typeId, position, ownerId, context.frame);
      if (created) { setVariable(state, "__lastCreatedItem", created); (context as any).lastCreatedItem = created; }
      return;
    }
    if (adapters.createUnit) created = adapters.createUnit(context.state, typeId, position, ownerId, context.frame);
    else if (typeId === "homie" && ownerId) created = ownerId;
    if (created) { setVariable(state, "__lastCreatedUnit", created); (context as any).lastCreatedUnit = created; }
  }
  function executeActions(actions: any[], context: ModuRuntimeContext<T>, depth = 0): Flow {
    if (depth > MAX_ACTION_DEPTH) { diagnostics(context.state).loopLimitHits++; return undefined; }
    const state = context.state as RuntimeState;
    for (const action of actions) {
      if (!action || typeof action !== "object" || action.disabled) continue;
      const type = String(action.type ?? "");
      const diag = diagnostics(context.state);
      diag.actionsExecuted++;
      const resolve = (value: any) => evalValue(value, state, context as any);
      const idOf = (value: any) => getActorId(resolve(value));
      const executeChildActions = (key = "actions", nextContext = context) => executeActions(asArray(action[key]), nextContext, depth + 1);
      try {
        switch (type) {
          case "condition": return executeActions(evalCondition(action.conditions, state, context as any) ? asArray(action.then) : asArray(action.else), context, depth + 1);
          case "setVariable": setVariable(state, String(action.variableName ?? ""), resolve(action.value)); break;
          case "increaseVariableByNumber": setVariable(state, String(action.variableName ?? ""), finite(asRecord(state.legacyVariables)[String(action.variableName ?? "")]) + finite(resolve(action.number))); break;
          case "decreaseVariableByNumber": setVariable(state, String(action.variableName ?? ""), finite(asRecord(state.legacyVariables)[String(action.variableName ?? "")]) - finite(resolve(action.number))); break;
          case "setPlayerVariable": {
            const pid = idOf(action.player ?? context.playerId); if (!pid) break;
            if (!asRecord(state.legacyPlayerVariables)[pid]) state.legacyPlayerVariables[pid] = {};
            const variableName = String(action.variableName ?? "");
            const variableValue = resolve(action.value);
            state.legacyPlayerVariables[pid][variableName] = variableValue;
            variableStoreFor(state).setPlayerVar(pid, variableName, variableValue);
            break;
          }
          case "setEntityVariable": {
            const id = idOf(action.entity ?? context.unitId ?? context.playerId); const ref = resolve(action.variable);
            const name = String(action.variableName ?? (ref as any)?.__legacyEntityVariable ?? entityVariableKey(action.variable));
            if (id) writeEntityVariable(state, id, name, resolve(action.value)); break;
          }
          case "setEntityAttribute": case "setPlayerAttribute": {
            const id = idOf(action.entity ?? action.player ?? context.unitId ?? context.playerId);
            writeAttribute(state, id, resolve(action.attribute), resolve(action.value), adapters.setMessage as any, context.frame, adapters.onAttributeZero as any); break;
          }
          case "setEntityAttributeMin": {
            const id = idOf(action.entity ?? context.unitId); const actor = getActor(state, id);
            if (actor) { const name = String(resolve(action.attribute) ?? "health"); const cur = readAttribute(state, id, name); if (cur < finite(resolve(action.value))) writeAttribute(state, id, name, resolve(action.value), adapters.setMessage as any, context.frame, adapters.onAttributeZero as any); }
            break;
          }
          case "runScript": runScriptById(String(action.scriptName ?? ""), { ...context, scriptId: String(action.scriptName ?? "") }, depth + 1); break;
          case "forAllPlayers": case "forAllUnits": case "forAllEntities": case "forAllItems": case "forAllProjectiles": {
            const ids = type === "forAllPlayers" ? resolveGroup(action.playerGroup ?? { function: "humanPlayers" }, state, context as any)
              : type === "forAllUnits" ? resolveGroup(action.unitGroup ?? { function: "allUnits" }, state, context as any)
              : type === "forAllEntities" ? resolveGroup(action.entityGroup ?? { function: "allEntities" }, state, context as any)
              : type === "forAllProjectiles" ? asArray(state.projectiles).map(p => String(p.id)).sort()
              : [...actorMaps(state).items.map(item => String(item.id)), ...mapActors(state).flatMap(x => asArray(x.actor.inventory?.items).map(item => String(item.id)))].sort();
            for (const id of ids.slice(0, MAX_LOOP_ITERATIONS)) {
              const itemContext = { ...context, selectedUnit: id, thisEntity: id, selectedPlayer: type === "forAllPlayers" ? id : context.playerId };
              const result = executeActions(asArray(action.actions), itemContext, depth + 1);
              if (result === "return") return result;
              if (result === "break") break;
            }
            if (ids.length > MAX_LOOP_ITERATIONS) diag.loopLimitHits++;
            break;
          }
          case "repeat": case "for": {
            const start = type === "repeat" ? 0 : Math.trunc(finite(resolve(action.start)));
            const count = type === "repeat" ? Math.max(0, Math.min(MAX_LOOP_ITERATIONS, Math.trunc(finite(resolve(action.count))))) : Math.max(0, Math.min(MAX_LOOP_ITERATIONS, Math.trunc(finite(resolve(action.stop))) - start));
            for (let i = 0; i < count; i++) {
              const result = executeActions(asArray(action.actions), { ...context, i: start + i }, depth + 1);
              if (result === "return") return result; if (result === "break") break;
            }
            if (count >= MAX_LOOP_ITERATIONS) diag.loopLimitHits++;
            break;
          }
          case "while": {
            let i = 0;
            while (i < MAX_LOOP_ITERATIONS && evalCondition(action.conditions, state, { ...context, i } as any)) {
              const result = executeActions(asArray(action.actions), { ...context, i }, depth + 1);
              if (result === "return") return result; if (result === "break") break;
              i++;
            }
            if (i >= MAX_LOOP_ITERATIONS) diag.loopLimitHits++;
            break;
          }
          case "break": return "break";
          case "continue": return "continue";
          case "return": return "return";
          case "destroyEntity": {
            const id = idOf(action.entity ?? context.unitId);
            if (id) {
              if (asRecord(state.civilians)[id]) { const civilian = asRecord(state.civilians)[id]; civilian.dead = true; civilian.infected = false; civilian.symptomatic = false; civilian.health = 0; if (civilian.attributes) civilian.attributes.health = 0; }
              else if (asRecord(state.players)[id]) { const p = asRecord(state.players)[id]; p.dead = true; writeAttribute(state, id, "health", 0, adapters.setMessage as any, context.frame, adapters.onAttributeZero as any); }
              else if (Array.isArray(state.items) && state.items.some((item: any) => item.id === id)) state.items = state.items.filter((item: any) => item.id !== id);
              else if (Array.isArray(state.projectiles)) state.projectiles = state.projectiles.filter((p: any) => p.id !== id);
            }
            break;
          }
          case "createUnitAtPosition": case "createEntityAtPositionWithDimensions": case "createEntityForPlayerAtPositionWithDimensions": createEntity(state, action, context); break;
          case "createProjectileAtPosition": {
            const position = findPosition(action.position, state, context as any);
            const angle = finite(resolve(action.angle));
            const typeId = String(resolve(action.projectileType ?? action.entity) ?? "");
            let projectileId: string | null = null;
            if (adapters.createProjectile) projectileId = adapters.createProjectile(context.state, typeId, position, angle, context.frame, { ...context, action: { ...action, force: resolve(action.force) } });
            if (projectileId) { setVariable(state, "__lastCreatedProjectile", projectileId); (context as any).lastCreatedProjectile = projectileId; }
            break;
          }
          case "giveNewItemToUnit": case "makeUnitPickupItem": {
            const id = idOf(action.entity ?? action.unit ?? context.unitId ?? context.playerId);
            const itemType = String(resolve(action.itemType ?? action.itemTypeId ?? action.typeId ?? action.item) ?? "");
            if (id && itemType) spawnItemOnActor(state, id, itemType, Math.max(1, Math.trunc(finite(resolve(action.quantity), 1))));
            break;
          }
          case "spawnItem": {
            const itemType = String(resolve(action.itemType ?? action.itemTypeId ?? action.typeId ?? action.item) ?? "");
            const position = findPosition(action.position, state, context as any);
            const ownerId = idOf(action.entity ?? context.unitId ?? context.playerId);
            if (itemType && adapters.createItem) {
              const created = adapters.createItem(context.state, itemType, position, ownerId, context.frame);
              if (created) { setVariable(state, "__lastCreatedItem", created); (context as any).lastCreatedItem = created; }
            }
            break;
          }
          case "updateItemQuantity": {
            const itemId = idOf(action.item ?? context.itemId); const itemType = String(resolve(action.itemType) ?? "");
            for (const actor of Object.values(asRecord(state.players))) {
              const item = asArray(actor.inventory?.items).find((x: any) => (itemId && x.id === itemId) || (itemType && x.itemTypeId === itemType));
              if (item) item.quantity = Math.max(0, finite(item.quantity) + finite(resolve(action.quantity ?? action.value)));
            }
            break;
          }
          case "dropItemAtPosition": {
            const itemId = idOf(action.item ?? { function: "getItemCurrentlyHeldByUnit", unit: context.unitId ?? context.playerId });
            const position = findPosition(action.position ?? { function: "getEntityPosition", entity: context.unitId ?? context.playerId }, state, context as any);
            const item = itemId ? getActor(state, itemId) : undefined;
            const itemType = String(item?.itemTypeId ?? resolve(action.itemType) ?? "");
            if (itemId && item && itemType && adapters.createItem) {
              const owner = Object.values(actorMaps(state).players).find(p => asArray(p.inventory?.items).some((candidate: any) => candidate.id === itemId));
              const created = adapters.createItem(context.state, itemType, position, owner?.id ?? null, context.frame);
              if (created) {
                for (const player of Object.values(actorMaps(state).players)) if (Array.isArray(player.inventory?.items)) player.inventory.items = player.inventory.items.filter((candidate: any) => candidate.id !== itemId);
                setVariable(state, "__lastCreatedItem", created);
              }
            }
            break;
          }
          case "dropAllItems": {
            const id = idOf(action.entity ?? context.unitId ?? context.playerId);
            const owner = id ? getActor(state, id) : undefined;
            if (owner && adapters.createItem) for (const item of asArray(owner.inventory?.items).slice()) {
              const created = adapters.createItem(context.state, String(item.itemTypeId ?? ""), { x: finite(owner.x), y: finite(owner.y) }, id, context.frame);
              if (created && Array.isArray(owner.inventory.items)) owner.inventory.items = owner.inventory.items.filter((candidate: any) => candidate.id !== item.id);
            }
            break;
          }
          case "startUsingItem": case "stopUsingItem": break;
          case "moveEntity": {
            const actor = getActor(state, idOf(action.entity ?? context.unitId));
            const pos = findPosition(action.position ?? action.targetPosition, state, context as any);
            if (actor) { actor.x = pos.x; actor.y = pos.y; }
            break;
          }
          case "setVelocityOfEntityXY": case "applyImpulseOnEntityAngle": case "applyForceOnEntityAngle": {
            const id = idOf(action.entity ?? context.unitId); const actor = getActor(state, id); if (!actor) break;
            const velocity = resolve(action.velocity); const magnitude = finite(resolve(action.force ?? action.impulse), 1); const angle = finite(resolve(action.angle));
            actor.pushX = finite(velocity?.x, Math.cos(angle) * magnitude); actor.pushY = finite(velocity?.y, Math.sin(angle) * magnitude); actor.pushUntil = context.frame + 4; break;
          }
          case "setFadingTextOfUnit": case "sendChatMessage": case "sendChatMessageToPlayer": case "updateUiTextForEveryone": case "updateUiTextForTimeForPlayer": case "showUiTextForPlayer": case "openDialogueForPlayer": case "endGame": {
            const msg = String(resolve(action.message ?? action.value ?? action.text ?? action.target) ?? (type === "endGame" ? "The legacy script ended the game." : ""));
            if (msg) {
              if (state.round && type === "endGame") { state.round.phase = "overrun"; }
              if (adapters.setMessage) adapters.setMessage(context.state, msg, context.frame, Math.max(40, Math.trunc(finite(resolve(action.time), 100))));
              else if (state.round) { state.round.message = msg; state.round.messageUntil = context.frame + 100; }
            }
            break;
          }
          case "addStringElement": case "insertStringArrayElement": {
            const name = String(action.variableName ?? ""); const arr = asArray(asRecord(state.legacyVariables)[name]).slice(); arr.push(resolve(action.value ?? action.text)); setVariable(state, name, arr); break;
          }
          case "addObjectElement": case "forAllElementsInObject": case "forIn": case "removeElement": {
            // Object/array legacy actions are intentionally sandboxed to legacyVariables.
            const name = String(action.variableName ?? ""); const current = asRecord(state.legacyVariables)[name];
            if (type === "removeElement" && Array.isArray(current)) setVariable(state, name, current.filter((v: any) => v !== resolve(action.value)));
            break;
          }
          case "setTimeOut": {
            let queue = scheduled.get(context.state as object); if (!queue) { queue = []; scheduled.set(context.state as object, queue); }
            if (queue.length < MAX_SCHEDULED_ACTIONS) queue.push({ dueFrame: context.frame + Math.max(1, Math.ceil(finite(resolve(action.duration ?? action.time), 50) / 50)), actions: asArray(action.actions), context: { ...context } });
            break;
          }
          case "repeatWithDelay": executeChildActions(); break;
          case "secondTick": case "frameTick": case "gameStart": case "playerJoinsGame": case "playerLeavesGame": case "unitUsesItem": case "unitAttacksUnit": case "unitTouchesProjectile": case "projectileAttributeBecomesZero": case "serverShuttingDown": case "playerCustomInput": case "renderTick": case "entityTouchesWall": case "entityTouchesUnit": case "itemIsUsed": break;
          case "playSoundAtPosition": case "playMusicForPlayerRepeatedly": case "stopMusic": case "openShopForPlayer": case "kickPlayer": case "assignPlayerType": case "playerCameraTrackUnit": case "playerCameraSetZoom": case "makePlayerSelectUnit": case "showDismissibleInputModalToPlayer": case "showEntity": case "hideEntity": case "openWebsiteForPlayer": case "showMenu": case "forAllUnitTypes": case "setSourceItemOfProjectile": case "setOwnerUnitOfProjectile": case "applyTorqueOnEntity": case "changeScaleOfEntitySprite": case "changeScaleOfEntityBody": case "addObjectElement": break;
          default: diag.unsupportedActions[type || "(empty)"] = finite(diag.unsupportedActions[type || "(empty)"]) + 1; break;
        }
      } catch (error) {
        diag.unsupportedActions[`error:${type || "(empty)"}`] = finite(diag.unsupportedActions[`error:${type || "(empty)"}`]) + 1;
      }
    }
    return undefined;
  }
  function executeDue(state: T, frame: number): void {
    const queue = scheduled.get(state as object); if (!queue?.length) return;
    const due = queue.filter(item => item.dueFrame <= frame);
    const later = queue.filter(item => item.dueFrame > frame);
    scheduled.set(state as object, later);
    for (const item of due) executeActions(item.actions, { ...(item.context as any), state, frame } as ModuRuntimeContext<T>);
  }

  return {
    emitTrigger(trigger: string, context: ModuRuntimeContext<T>): number {
      const state = context.state as RuntimeState;
      runtimeEvents.emit("trigger", { state: context.state, trigger, frame: context.frame });
      executeDue(context.state, context.frame);
      const list = officialTriggerManager.getScriptsForTrigger(trigger).map(id => recordsByRuntimeId.get(id)).filter((entry): entry is ScriptRecord => !!entry);
      let invoked = 0;
      let scriptsProcessed = 0;
      for (const entry of list) {
        if (scriptsProcessed++ >= MAX_SCRIPTS_PER_TRIGGER) { diagnostics(context.state).loopLimitHits++; break; }
        if (entry.scope === "global") {
          if (executeScript(entry, { ...context, scriptId: entry.id, trigger })) invoked++;
          continue;
        }
        if (trigger === "frameTick" || trigger === "secondTick") {
          const candidates: Array<{ id: string; entityTypeId: string; category: string }> = [];
          if (entry.parentCategory === "projectileTypes") {
            for (const projectile of actorMaps(state).projectiles) if (String(projectile.projectileTypeId) === entry.parentTypeId) candidates.push({ id: String(projectile.id), entityTypeId: String(projectile.projectileTypeId), category: "projectileTypes" });
          } else if (entry.parentCategory === "itemTypes") {
            for (const item of actorMaps(state).items) if (String(item.itemTypeId) === entry.parentTypeId) candidates.push({ id: String(item.id), entityTypeId: String(item.itemTypeId), category: "itemTypes" });
            for (const player of Object.values(actorMaps(state).players)) for (const item of asArray(player.inventory?.items)) if (String(item.itemTypeId) === entry.parentTypeId) candidates.push({ id: String(item.id), entityTypeId: String(item.itemTypeId), category: "itemTypes" });
          } else if (entry.parentCategory === "playerTypes") {
            // The current modd.io player maps to the legacy Human Players type.
            if (entry.parentTypeId === "humanPlayers") for (const id of Object.keys(actorMaps(state).players).sort()) candidates.push({ id, entityTypeId: entry.parentTypeId, category: "playerTypes" });
          } else {
            for (const candidate of mapActors(state)) if (candidate.actor.unitTypeId === entry.parentTypeId) candidates.push({ id: candidate.id, entityTypeId: candidate.actor.unitTypeId, category: "unitTypes" });
          }
          for (const candidate of candidates.slice(0, MAX_LOOP_ITERATIONS)) {
            if (!asRecord(state.legacyEntityVariables)[candidate.id]) {
              const category = candidate.category === "projectileTypes" ? "projectileTypes" : candidate.category === "itemTypes" ? "itemTypes" : candidate.category === "playerTypes" ? "playerTypes" : "unitTypes";
              state.legacyEntityVariables[candidate.id] = createLegacyEntityVariableDefaults(candidate.entityTypeId, category);
            }
            const relatedContext: Record<string, unknown> = { ...context, thisEntity: candidate.id, entityTypeId: candidate.entityTypeId, entityTypeCategory: candidate.category };
            if (candidate.category === "projectileTypes") relatedContext.projectileId = candidate.id;
            else if (candidate.category === "itemTypes") relatedContext.itemId = candidate.id;
            else if (candidate.category === "playerTypes") { relatedContext.playerId = candidate.id; relatedContext.selectedPlayer = candidate.id; }
            else { relatedContext.unitId = candidate.id; relatedContext.selectedUnit = candidate.id; }
            if (executeScript(entry, relatedContext as ModuRuntimeContext<T>)) invoked++;
          }
          if (candidates.length > MAX_LOOP_ITERATIONS) diagnostics(context.state).loopLimitHits++;
          continue;
        }
        let relatedId: string | null = null;
        if (entry.parentCategory === "projectileTypes") relatedId = getActorId(context.projectileId ?? (context as any).thisEntity);
        else if (entry.parentCategory === "itemTypes") relatedId = getActorId(context.itemId ?? (context as any).thisEntity);
        else if (entry.parentCategory === "playerTypes") relatedId = getActorId(context.playerId ?? (context as any).triggeringPlayerId);
        else relatedId = getActorId(context.unitId ?? (context as any).triggeringUnitId ?? context.playerId ?? (context as any).thisEntity);
        if (!relatedId) continue;
        if (!asRecord(state.legacyEntityVariables)[relatedId]) {
          const category = entry.parentCategory === "projectileTypes" ? "projectileTypes" : entry.parentCategory === "itemTypes" ? "itemTypes" : entry.parentCategory === "playerTypes" ? "playerTypes" : "unitTypes";
          state.legacyEntityVariables[relatedId] = createLegacyEntityVariableDefaults(entry.parentTypeId ?? entityTypeId(state, relatedId), category);
        }
        const actualType = entry.parentCategory === "playerTypes" && state.players?.[relatedId]
          ? "humanPlayers"
          : entityTypeId(state, relatedId);
        if (entry.parentTypeId !== actualType) continue;
        const nextContext: ModuRuntimeContext<T> = { ...context, thisEntity: relatedId, scriptId: entry.id, trigger };
        if (entry.parentCategory === "projectileTypes") nextContext.projectileId = relatedId;
        else if (entry.parentCategory === "itemTypes") nextContext.itemId = relatedId;
        else if (entry.parentCategory === "playerTypes") nextContext.selectedPlayer = relatedId;
        if (executeScript(entry, nextContext)) invoked++;
      }
      return invoked;
    },
    runScript(id: string, context: ModuRuntimeContext<T>): boolean {
      executeDue(context.state, context.frame);
      return runScriptById(id, { ...context, scriptId: id, trigger: context.trigger ?? "manual" });
    },
    getDiagnostics() {
      return records.map(entry => ({
        id: entry.id, name: entry.script.name ?? entry.id, order: entry.script.order ?? 0,
        scope: entry.scope, parentTypeId: entry.parentTypeId ?? null,
        triggers: (entry.script.triggers ?? []).map(triggerName),
        actionBlocks: asArray(entry.script.actions).length,
        conditionBlocks: asArray(entry.script.conditions).length,
        hasNativeHandler: typeof nativeHandlers[entry.originalId] === "function",
        dslInterpreter: true,
      }));
    },
    getInterpreterDiagnostics(state: T) {
      const diag = diagnostics(state);
      const totalActions = records.reduce((total, entry) => total + asArray(entry.script.actions).length, 0);
      return {
        legacyDslInterpreter: true,
        moduRuntimeBuildId: "MODU-ACTIVE-RUNTIME-R1-2026-12-07",
        activeModuModules: ["TriggerManager", "ConditionEvaluator", "VariableStore", "EventEmitter", "AttributeManager", "AIComponent", "Entity", "Vec2", "TileMap", "Pathfinding", "modu-game-systems inventory/projectile adapters"],
        intentionallyInactiveGroups: ["LocalGameSession/transportes: rede já é autoridade do modd.io", "PhysicsWorld3d/Rapier3D: jogo é 2D e o backend WASM não é iniciado", "Serializer/DeltaCompressor/InterestManagement: transporte e sincronização pertencem ao SDK do modd.io"],
        supportedActionTypes: ["condition", "setVariable", "increaseVariableByNumber", "decreaseVariableByNumber", "setEntityVariable", "setPlayerVariable", "setEntityAttribute", "setPlayerAttribute", "runScript", "forAllPlayers", "forAllUnits", "forAllEntities", "forAllItems", "forAllProjectiles", "repeat", "for", "while", "destroyEntity", "createUnitAtPosition", "createEntityAtPositionWithDimensions", "createProjectileAtPosition", "giveNewItemToUnit", "makeUnitPickupItem", "spawnItem", "dropItemAtPosition", "dropAllItems", "moveEntity", "setVelocityOfEntityXY", "applyImpulseOnEntityAngle", "sendChatMessage", "updateUiTextForEveryone", "setTimeOut"],
        originalGlobalScripts: Object.keys(globals).length,
        globalAndNestedScripts: records.length,
        totalTopLevelActionBlocks: totalActions,
        executedScripts: diag.scriptsExecuted,
        executedActionBlocks: diag.actionsExecuted,
        triggersFired: diag.triggersFired,
        loopLimitHits: diag.loopLimitHits,
        unsupportedActionTypes: { ...diag.unsupportedActions },
        unsupportedFunctionTypes: { ...diag.unsupportedFunctions },
        note: "Supported actions run inside the modd.io-authoritative state. Unknown legacy action/function blocks are counted in diagnostics and do not run silently as if supported.",
      };
    },
  };
}
