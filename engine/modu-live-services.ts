/* Public adapter used by sim.ts to connect modular Modu services to the live game. */
import { createModuLiveWorld, syncModuLiveWorld, type LiveSimState, type ModuLiveWorldRuntime } from "./modu-live-world.js";
import { createModuLiveProtocol, recordModuInputs, prepareModuSnapshot, type ModuLiveProtocolRuntime } from "./modu-live-protocol.js";
import type { LiveRecord } from "./modu-live-world.js";
export const MODU_LIVE_BUILD_ID = "MODU-MODULAR-R2-2026-12-07";
const ACTIVE_MODULES = [
  "Clock", "GameMode", "GameMigrator", "EntityTypeRegistry", "EventEmitter", "ScriptAPI",
  "Entity", "Unit", "Player", "Item", "Projectile", "Prop", "Region", "Sensor", "Inventory", "AbilityManager", "CombatSystem",
  "Map2d", "Vec2", "Vec3", "Rect", "Polygon", "Matrix2d", "CoordinateUtils",
  "InputBuffer", "WorldSnapshot", "DeltaCompressor", "InterestManagement", "Network Protocol MessageType",
  "encodeTransform/decodeTransform", "buildEntityCreatePayload/mergeStatsUpdate", "CollisionFilter",
  "TriggerManager", "ConditionEvaluator", "VariableStore", "AttributeManager", "AIComponent", "TileMap", "Pathfinding", "modu-game-systems"
];
const AVAILABLE_BUT_NOT_STARTED = [
  "Engine/LocalGameSession/InMemoryTransport: starting this would create a second session/network beside modd.io",
  "PhysicsWorld3d/RigidBody3d/MapPhysics3d: Rapier 3D is not the physics backend for this 2D game",
  "Serializer: MessagePack dependency is not declared by the project",
  "ScriptEngine/ActionRunner: a second interpreter could execute the same classic blocks twice",
  "Sandbox/JsonCompat: generated code/eval is not executed inside the modd.io security sandbox",
  "GameLoader: depends on the Engine singleton, which must not become a second room authority",
  "GameDenormalizer: the supplied game data is classic 2D and must not be scaled as a 3D export",
  "TimeSynchronizer: no matching transport ping/pong pair is exposed by this game adapter",
  "PhysicsActionQueue: no separate Rapier world is started; existing 2D physics remains authoritative"
];
interface RuntimePair { world: ModuLiveWorldRuntime; protocol: ModuLiveProtocolRuntime; }
const runtimes = new WeakMap<object, RuntimePair>();
const initializationErrors = new WeakMap<object, string>();
export function initializeModuLiveServices(state: unknown, wallRows: readonly string[], tileSize: number, cols: number, rows: number, frame = 0): void {
  const live = state as LiveSimState;
  try {
    const world = createModuLiveWorld(live, wallRows, tileSize, cols, rows, frame);
    const protocol = createModuLiveProtocol(frame);
    const pair = { world, protocol };
    runtimes.set(live as object, pair);
    initializationErrors.delete(live as object);
    recordModuInputs(protocol, live, frame, world.metrics);
    prepareModuSnapshot(protocol, world, live, frame);
  } catch (error) {
    initializationErrors.set(live as object, String(error));
    live.legacyDiagnostics = { ...(live.legacyDiagnostics ?? {}), moduRuntimeBuildId: MODU_LIVE_BUILD_ID, moduRuntimeStatus: "initialization-error", moduRuntimeError: String(error), activeModuModules: ACTIVE_MODULES, availableButNotStarted: AVAILABLE_BUT_NOT_STARTED };
  }
}
export function stepModuLiveServices(state: unknown, frame: number): void {
  const live = state as LiveSimState;
  const pair = runtimes.get(live as object);
  if (!pair) return;
  try {
    syncModuLiveWorld(pair.world, live, frame, 64);
    recordModuInputs(pair.protocol, live, frame, pair.world.metrics);
    prepareModuSnapshot(pair.protocol, pair.world, live, frame);
  } catch (error) {
    pair.world.metrics.modelErrors++;
    pair.world.events.emit("runtime.error", String(error));
    pair.world.metrics.lastError = String(error).slice(0, 180);
  }
}
export function getModuLiveServiceDiagnostics(state: unknown): LiveRecord {
  const live = state as LiveSimState;
  const pair = runtimes.get(live as object);
  const initError = initializationErrors.get(live as object);
  if (!pair) return {
    moduRuntimeBuildId: MODU_LIVE_BUILD_ID,
    moduRuntimeStatus: initError ? "initialization-error" : "not-initialized",
    ...(initError ? { moduRuntimeError: initError } : {}),
    activeModuModules: ACTIVE_MODULES,
    availableButNotStarted: AVAILABLE_BUT_NOT_STARTED
  };
  const { world, protocol } = pair;
  return {
    moduRuntimeBuildId: MODU_LIVE_BUILD_ID,
    moduRuntimeStatus: world.mode.isMultiplayer ? "active" : "mode-mismatch",
    activeModuModules: ACTIVE_MODULES,
    availableButNotStarted: AVAILABLE_BUT_NOT_STARTED,
    liveModuleMetrics: { ...world.metrics },
    migratedCategories: world.migratedCategories,
    migratedScriptCount: world.migratedScriptCount,
    entityModelCount: world.models.size,
    mapGridWidth: world.grid.width,
    mapGridHeight: world.grid.height,
    mapBounds: { width: world.mapRect.width, height: world.mapRect.height },
    activeAbilityManagers: world.abilities.size,
    activeInventories: world.inventories.size,
    activeSensors: world.sensors.size,
    activeRegions: world.sterileRegions.size,
    inputBufferCapacity: 120,
    snapshotIntervalFrames: 20,
    tickRate: world.clock.tickRate,
    authoritativeNetwork: "modd.io sim.ts",
    localSessionStarted: false,
    physics3dStarted: false,
    protocolSnapshotReady: protocol.lastSnapshotFrame >= 0
  };
}
