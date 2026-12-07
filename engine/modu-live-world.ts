/* A live, modular mirror of the modd.io-authoritative 2D world. */
import { CLASSIC_LEGACY_DATA } from "./classic-legacy-data.js";
import { Clock } from "./modu-vendor/engine/core/time/Clock.js";
import { GameMode } from "./modu-vendor/engine/core/GameMode.js";
import { GameMigrator } from "./modu-vendor/engine/core/GameMigrator.js";
import { EntityTypeRegistry } from "./modu-vendor/engine/core/game/EntityTypeRegistry.js";
import { Entity } from "./modu-vendor/engine/core/ecs/Entity.js";
import { Unit } from "./modu-vendor/engine/core/game/Unit.js";
import { Player } from "./modu-vendor/engine/core/game/Player.js";
import { Item } from "./modu-vendor/engine/core/game/Item.js";
import { Projectile } from "./modu-vendor/engine/core/game/Projectile.js";
import { Prop } from "./modu-vendor/engine/core/game/Prop.js";
import { Region } from "./modu-vendor/engine/core/game/Region.js";
import { Sensor } from "./modu-vendor/engine/core/game/Sensor.js";
import { Inventory } from "./modu-vendor/engine/core/game/Inventory.js";
import { AbilityManager } from "./modu-vendor/engine/core/game/Ability.js";
import { CombatSystem } from "./modu-vendor/engine/core/game/CombatSystem.js";
import { EventEmitter } from "./modu-vendor/engine/core/events/EventEmitter.js";
import { ScriptAPI } from "./modu-vendor/engine/core/scripting/ScriptAPI.js";
import { Map2d } from "./modu-vendor/engine/core/map/Map2d.js";
import { Vec2 } from "./modu-vendor/engine/core/math/Vec2.js";
import { Vec3 } from "./modu-vendor/engine/core/math/Vec3.js";
import { Rect } from "./modu-vendor/engine/core/math/Rect.js";
import { Polygon } from "./modu-vendor/engine/core/math/Polygon.js";
import { Matrix2d } from "./modu-vendor/engine/core/math/Matrix2d.js";
import { CoordinateUtils } from "./modu-vendor/engine/core/CoordinateUtils.js";

export type LiveRecord = Record<string, any>;
export interface LiveSimState extends LiveRecord {
  players: Record<string, LiveRecord>;
  civilians: Record<string, LiveRecord>;
  items: LiveRecord[];
  projectiles: LiveRecord[];
  debris: LiveRecord[];
  sterileZones: LiveRecord[];
  round: LiveRecord;
  legacyDiagnostics?: LiveRecord;
}
export type LiveModelEntity = Unit | Player | Item | Projectile | Prop | Region | Sensor;
export interface LiveMetrics extends LiveRecord {
  playerModels: number; unitModels: number; itemModels: number; projectileModels: number; propModels: number; sensorModels: number;
  mapWallCells: number; registryCategories: number; unitTypes: number; itemTypes: number; projectileTypes: number;
  inputBuffers: number; inputSamples: number; snapshotEntities: number; deltaFields: number; interestVisibleEntities: number;
  damageEvents: number; deathEvents: number; protocolRoundTrips: number; outOfBoundsModels: number; wallOccupancyModels: number; sterileZoneContacts: number; sensorContacts: number;
  lastMessageType: number; modelErrors: number; tick: number; clockElapsedMs: number;
}
export interface ModuLiveWorldRuntime {
  clock: Clock; mode: GameMode; events: EventEmitter; scriptApi: ScriptAPI; registry: EntityTypeRegistry; combat: CombatSystem;
  grid: Map2d<boolean>; mapRect: Rect; mapPolygon: Polygon; mapRegion: Region;
  models: Map<string, LiveModelEntity>; inventories: Map<string, Inventory>; abilities: Map<string, AbilityManager>;
  sensors: Map<string, Sensor>; sterileRegions: Map<string, Region>; modelInitialized: Set<string>; lastFireStates: Map<string, boolean>; inventorySignatures: Map<string, string>;
  metrics: LiveMetrics; lastFrame: number; migratedCategories: string[]; migratedScriptCount: number;
}
function num(value: unknown, fallback = 0): number { const result = typeof value === "number" ? value : Number(value); return Number.isFinite(result) ? result : fallback; }
function record(value: unknown): LiveRecord { return value && typeof value === "object" ? value as LiveRecord : {}; }
function list(value: unknown): LiveRecord[] { return Array.isArray(value) ? value as LiveRecord[] : []; }

export function createModuLiveWorld(state: LiveSimState, wallRows: readonly string[], tileSize: number, cols: number, rows: number, frame: number): ModuLiveWorldRuntime {
  const migrated = GameMigrator.migrate({ data: CLASSIC_LEGACY_DATA, frameRate: 20, defaultMaxPlayers: 32, mapBackgroundColor: "#111d1a" } as any);
  const registry = new EntityTypeRegistry();
  registry.load(migrated.entities as LiveRecord);
  const grid = new Map2d<boolean>(cols, rows, false);
  let wallCells = 0;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const wall = wallRows[y]?.charAt(x) === "1";
    grid.set(x, y, wall);
    if (wall) wallCells++;
  }
  const mapRect = new Rect(0, 0, cols * tileSize, rows * tileSize);
  const mapPolygon = new Polygon([new Vec2(0, 0), new Vec2(mapRect.width, 0), new Vec2(mapRect.width, mapRect.height), new Vec2(0, mapRect.height)]);
  const events = new EventEmitter();
  const scriptApi = new ScriptAPI(events);
  const combat = new CombatSystem();
  const runtime: ModuLiveWorldRuntime = {
    clock: new Clock(20), mode: new GameMode("multiplayer"), events, scriptApi, registry, combat, grid, mapRect, mapPolygon,
    mapRegion: new Region("modu-map-region", mapRect, { name: "Pandemic.io map bounds" }),
    models: new Map(), inventories: new Map(), abilities: new Map(), sensors: new Map(), sterileRegions: new Map(),
    modelInitialized: new Set(), lastFireStates: new Map(), inventorySignatures: new Map(), lastFrame: frame,
    migratedCategories: Object.keys(migrated.entities ?? {}), migratedScriptCount: Object.keys(migrated.scripts ?? {}).length,
    metrics: {
      playerModels: 0, unitModels: 0, itemModels: 0, projectileModels: 0, propModels: 0, sensorModels: 0,
      mapWallCells: wallCells, registryCategories: registry.categoryCount,
      unitTypes: registry.typeCount("unitTypes"), itemTypes: registry.typeCount("itemTypes"), projectileTypes: registry.typeCount("projectileTypes"),
      inputBuffers: 0, inputSamples: 0, snapshotEntities: 0, deltaFields: 0, interestVisibleEntities: 0,
      damageEvents: 0, deathEvents: 0, protocolRoundTrips: 0, outOfBoundsModels: 0, wallOccupancyModels: 0, sterileZoneContacts: 0, sensorContacts: 0,
      lastMessageType: 0, modelErrors: 0, tick: frame, clockElapsedMs: 0
    }
  };
  scriptApi.every(1000, () => events.emit("runtime.second", { tick: runtime.clock.tick, elapsedMs: runtime.clock.elapsed }));
  combat.events.on("damage", (payload: unknown) => { runtime.metrics.damageEvents++; events.emit("combat.damage", payload); });
  combat.events.on("death", (payload: unknown) => { runtime.metrics.deathEvents++; events.emit("combat.death", payload); });
  events.emit("runtime.initialized", { mode: runtime.mode.mode, frame, wallCells });
  syncModuLiveWorld(runtime, state, frame, tileSize);
  return runtime;
}
function setPosition(model: Entity, x: number, y: number, rotation: number): void {
  // Convert the classic pixel position into the engine's world coordinates through its math utilities.
  const pose = new Matrix2d().translateTo(x, y).rotateTo(rotation).transformPoint(new Vec2(0, 0));
  const coord = CoordinateUtils.taroToThree(pose.x, pose.y, 3);
  model.position = new Vec3(coord.x, coord.y, coord.z);
  model.rotation = rotation;
}
function ensureActorModel(runtime: ModuLiveWorldRuntime, actor: LiveRecord, isPlayer: boolean): Unit | Player {
  const id = String(actor.id);
  const key = `${isPlayer ? "player" : "unit"}:${id}`;
  let model = runtime.models.get(key);
  if ((isPlayer && !(model instanceof Player)) || (!isPlayer && (!(model instanceof Unit) || model instanceof Player))) {
    if (model) model.destroy();
    const typeId = String(actor.unitTypeId ?? "");
    const definition = runtime.registry.get("unitTypes", typeId) ?? {};
    const attributes = record(definition.attributes);
    const healthDef = record(attributes.health ?? Object.values(attributes).find((item: any) => String(item?.name ?? "").trim().toLowerCase() === "health"));
    const maxHealth = Math.max(1, num(healthDef.max, 100));
    const stats: LiveRecord = {
      name: String(actor.name ?? id), type: typeId,
      health: Math.max(0, num(actor.health, num(actor.attributes?.health, 100))), maxHealth,
      speed: num(actor.speed, num(actor.attributes?.speed, 1)), ownerId: String(actor.ownerPlayerId ?? ""), clientId: id,
      isHidden: !!actor.dead, opacity: actor.dead ? 0.35 : 1, infected: !!actor.infected, recovered: !!actor.recovered, dead: !!actor.dead,
      score: 0, level: 1, coins: 0, controlledBy: "human", unitIds: [], selectedUnitId: "", cameraTrackedUnitId: ""
    };
    model = isPlayer ? new Player(key, stats as any) : new Unit(key, stats as any);
    if (isPlayer) {
      const inventory = new Inventory(Math.max(1, num(actor.inventory?.capacity, 5)));
      const abilities = new AbilityManager();
      abilities.register({ name: "use-tool", cooldown: 0, duration: 0 });
      model.addComponent(inventory);
      model.addComponent(abilities);
      runtime.inventories.set(key, inventory);
      runtime.abilities.set(key, abilities);
    }
    runtime.models.set(key, model);
    runtime.modelInitialized.add(key);
    runtime.events.emit("entity.created", { id, kind: isPlayer ? "player" : "unit", typeId });
  }
  const unit = model as Unit | Player;
  const stats = unit.stats as LiveRecord;
  const nextHealth = Math.max(0, num(actor.health, num(actor.attributes?.health, num(stats.health, 100))));
  stats.maxHealth = Math.max(nextHealth, num(stats.maxHealth, 100));
  const previousHealth = Math.max(0, num(stats.health, nextHealth));
  if (runtime.modelInitialized.has(key)) {
    if (nextHealth < previousHealth) runtime.combat.applyDamage(unit, previousHealth - nextHealth, "modd.io-sim");
    else if (nextHealth > previousHealth) runtime.combat.applyHeal(unit, nextHealth - previousHealth);
  }
  stats.health = nextHealth;
  stats.maxHealth = Math.max(nextHealth, num(stats.maxHealth, 100));
  stats.speed = num(actor.speed, num(actor.attributes?.speed, num(stats.speed, 1)));
  stats.name = String(actor.name ?? id);
  stats.type = String(actor.unitTypeId ?? "");
  stats.infected = !!actor.infected; stats.recovered = !!actor.recovered; stats.dead = !!actor.dead; stats.isHidden = !!actor.dead;
  setPosition(unit, num(actor.x), num(actor.y), num(actor.rotation));
  if (isPlayer) syncOfficialInventory(runtime, key, actor);
  return unit;
}
function syncOfficialInventory(runtime: ModuLiveWorldRuntime, key: string, actor: LiveRecord): void {
  const inventory = runtime.inventories.get(key);
  if (!inventory) return;
  const sourceItems = list(actor.inventory?.items);
  const signature = JSON.stringify(sourceItems.map(raw => [raw.id, raw.itemTypeId, raw.name, raw.slot, raw.quantity, !!raw.selected]));
  if (runtime.inventorySignatures.get(key) !== signature) {
    inventory.clear();
    for (const raw of sourceItems) {
      const quantity = num(raw.quantity, 1);
      if (quantity === 0) continue;
      inventory.add(new Item(String(raw.id ?? `${key}:item`), {
        name: String(raw.name ?? raw.itemTypeId ?? "Item"), type: String(raw.itemTypeId ?? ""),
        quantity: quantity < 0 ? 99 : quantity, maxQuantity: 99, cost: 0
      }));
    }
    runtime.inventorySignatures.set(key, signature);
  }
  const ability = runtime.abilities.get(key);
  const isFiring = !!actor.fire;
  if (ability && isFiring && !runtime.lastFireStates.get(key)) ability.activate("use-tool");
  if (ability) ability.update(50);
  runtime.lastFireStates.set(key, isFiring);
}
function syncWorldItem(runtime: ModuLiveWorldRuntime, item: LiveRecord): void {
  const key = `item:${String(item.id)}`;
  let model = runtime.models.get(key);
  if (!(model instanceof Item)) {
    if (model) model.destroy();
    model = new Item(key, { name: String(item.name ?? item.itemTypeId ?? "Item"), type: String(item.itemTypeId ?? ""), quantity: Math.max(1, num(item.quantity, 1)), maxQuantity: 99, cost: 0 });
    runtime.models.set(key, model);
    runtime.events.emit("entity.created", { id: item.id, kind: "item", typeId: item.itemTypeId });
  }
  (model as Item).stats.quantity = Math.max(1, num(item.quantity, (model as Item).stats.quantity));
  setPosition(model, num(item.x), num(item.y), num(item.rotation));
}
function syncProjectile(runtime: ModuLiveWorldRuntime, raw: LiveRecord): void {
  const key = `projectile:${String(raw.id)}`;
  let model = runtime.models.get(key);
  if (!(model instanceof Projectile)) {
    if (model) model.destroy();
    model = new Projectile(key, { speed: 0, damage: 0, lifetime: 100000000, lifeSpan: 100000000, sourceUnitId: String(raw.ownerPlayerId ?? ""), sourceItemId: String(raw.projectileTypeId ?? "") });
    runtime.models.set(key, model);
    runtime.events.emit("entity.created", { id: raw.id, kind: "projectile", typeId: raw.projectileTypeId });
  }
  (model as Projectile).velocity.set(num(raw.vx), num(raw.vy));
  setPosition(model, num(raw.x), num(raw.y), Math.atan2(num(raw.vy), num(raw.vx)));
}
function syncDebris(runtime: ModuLiveWorldRuntime, debris: LiveRecord): void {
  const key = `prop:${String(debris.id)}`;
  let model = runtime.models.get(key);
  if (!(model instanceof Prop)) {
    if (model) model.destroy();
    model = new Prop(key, { name: "Debris", type: "debris", gid: debris.gid, width: debris.width, height: debris.height });
    runtime.models.set(key, model);
  }
  setPosition(model, num(debris.x), num(debris.y), num(debris.rotation));
}
function updateSensors(runtime: ModuLiveWorldRuntime, state: LiveSimState, frame: number): void {
  const wanted = new Set<string>();
  const infected = Object.values(state.civilians ?? {}).filter(actor => !!actor.infected && !actor.dead);
  for (const actor of infected) {
    const key = `sensor:${String(actor.id)}`;
    wanted.add(key);
    let sensor = runtime.sensors.get(key);
    if (!sensor) { sensor = new Sensor(key); runtime.sensors.set(key, sensor); runtime.events.emit("sensor.created", { id: actor.id, radius: 100 }); }
    setPosition(sensor, num(actor.x), num(actor.y), num(actor.rotation));
  }
  for (const [key, sensor] of runtime.sensors) if (!wanted.has(key)) { sensor.destroy(); runtime.sensors.delete(key); }
  runtime.metrics.sensorModels = runtime.sensors.size;
  if (frame % 20 === 0) {
    let contacts = 0;
    for (const source of infected) for (const target of Object.values(state.civilians ?? {})) {
      if (source.id === target.id || target.dead || target.infected) continue;
      const dx = num(source.x) - num(target.x), dy = num(source.y) - num(target.y);
      if (dx * dx + dy * dy <= 10000) contacts++;
    }
    runtime.metrics.sensorContacts = contacts;
  }
}
function countSterileZoneContacts(runtime: ModuLiveWorldRuntime, state: LiveSimState): number {
  const wanted = new Set<string>();
  let contacts = 0;
  for (const zone of list(state.sterileZones)) {
    const key = `sterile-zone:${String(zone.id)}`;
    wanted.add(key);
    const radius = Math.max(0, num(zone.radius));
    let region = runtime.sterileRegions.get(key);
    if (!region) { region = new Region(key, new Rect(0, 0, 0, 0), { name: "Sterile zone" }); runtime.sterileRegions.set(key, region); }
    region.bounds = new Rect(num(zone.x) - radius, num(zone.y) - radius, radius * 2, radius * 2);
    for (const actor of Object.values(state.civilians ?? {})) if (!actor.dead && region.containsPoint(num(actor.x), num(actor.y))) contacts++;
  }
  for (const [key, region] of runtime.sterileRegions) if (!wanted.has(key)) { region.destroy(); runtime.sterileRegions.delete(key); }
  return contacts;
}
export function syncModuLiveWorld(runtime: ModuLiveWorldRuntime, state: LiveSimState, frame: number, _tileSize = 64): void {
  const deltaFrames = Math.max(0, frame - runtime.lastFrame);
  if (deltaFrames > 0) { runtime.clock.step(deltaFrames * 50); runtime.scriptApi.update(deltaFrames * 50); }
  const seen = new Set<string>();
  for (const actor of Object.values(state.players ?? {})) { const key = `player:${String(actor.id)}`; seen.add(key); ensureActorModel(runtime, actor, true); }
  for (const actor of Object.values(state.civilians ?? {})) { const key = `unit:${String(actor.id)}`; seen.add(key); ensureActorModel(runtime, actor, false); }
  for (const item of list(state.items)) { const key = `item:${String(item.id)}`; seen.add(key); syncWorldItem(runtime, item); }
  for (const projectile of list(state.projectiles)) { const key = `projectile:${String(projectile.id)}`; seen.add(key); syncProjectile(runtime, projectile); }
  for (const debris of list(state.debris)) { const key = `prop:${String(debris.id)}`; seen.add(key); syncDebris(runtime, debris); }
  for (const [key, model] of runtime.models) if (!seen.has(key)) {
    model.destroy(); runtime.models.delete(key); runtime.inventories.delete(key); runtime.abilities.delete(key); runtime.modelInitialized.delete(key); runtime.lastFireStates.delete(key); runtime.inventorySignatures.delete(key);
    runtime.events.emit("entity.destroyed", { id: model.id });
  }
  let outOfBounds = 0;
  let wallOccupancy = 0;
  const tileSize = runtime.mapRect.width / Math.max(1, runtime.grid.width);
  for (const actor of [...Object.values(state.players ?? {}), ...Object.values(state.civilians ?? {})]) {
    const x = num(actor.x), y = num(actor.y);
    const point = new Vec2(x, y);
    if (!runtime.mapRect.containsPoint(point) || !runtime.mapPolygon.containsPoint(point)) outOfBounds++;
    const cell = runtime.grid.get(Math.floor(x / tileSize), Math.floor(y / tileSize));
    if (cell === true) wallOccupancy++;
  }
  runtime.metrics.outOfBoundsModels = outOfBounds;
  runtime.metrics.wallOccupancyModels = wallOccupancy;
  runtime.metrics.playerModels = Object.keys(state.players ?? {}).length;
  runtime.metrics.unitModels = Object.keys(state.civilians ?? {}).length;
  runtime.metrics.itemModels = list(state.items).length;
  runtime.metrics.projectileModels = list(state.projectiles).length;
  runtime.metrics.propModels = list(state.debris).length;
  runtime.metrics.registryCategories = runtime.registry.categoryCount;
  runtime.metrics.unitTypes = runtime.registry.typeCount("unitTypes");
  runtime.metrics.itemTypes = runtime.registry.typeCount("itemTypes");
  runtime.metrics.projectileTypes = runtime.registry.typeCount("projectileTypes");
  runtime.metrics.tick = frame;
  runtime.metrics.clockElapsedMs = runtime.clock.elapsed;
  if (frame % 20 === 0) runtime.metrics.sterileZoneContacts = countSterileZoneContacts(runtime, state);
  updateSensors(runtime, state, frame);
  runtime.lastFrame = frame;
}
