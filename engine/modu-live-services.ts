/* Deterministic, sampled adapter: no state-object WeakMap, no second server/session. */
import {
  createModuLiveWorld,
  syncModuLiveWorld,
  type LiveSimState,
  type LiveRecord,
} from "./modu-live-world.js";
import {
  createModuLiveProtocol,
  recordModuInputs,
  prepareModuSnapshot,
} from "./modu-live-protocol.js";

export const MODU_LIVE_BUILD_ID = "MODU-MODULAR-R3-2026-12-07";
const SAMPLE_EVERY_FRAMES = 20;
const ACTIVE_MODULES = [
  "Clock", "GameMode", "GameMigrator", "EntityTypeRegistry", "EventEmitter", "ScriptAPI",
  "Entity", "Unit", "Player", "Item", "Projectile", "Prop", "Region", "Sensor",
  "Inventory", "AbilityManager", "CombatSystem", "Map2d", "Vec2", "Vec3", "Rect",
  "Polygon", "Matrix2d", "CoordinateUtils", "InputBuffer", "WorldSnapshot",
  "DeltaCompressor", "InterestManagement", "Network Protocol MessageType",
  "encodeTransform/decodeTransform", "buildEntityCreatePayload/mergeStatsUpdate",
  "CollisionFilter", "TriggerManager", "ConditionEvaluator", "VariableStore",
  "AttributeManager", "AIComponent", "TileMap", "Pathfinding", "modu-game-systems"
];
const AVAILABLE_BUT_NOT_STARTED = [
  "Engine/LocalGameSession/InMemoryTransport: would create a second session/network beside modd.io",
  "PhysicsWorld3d/RigidBody3d/MapPhysics3d: Rapier 3D does not replace this game's 2D physics",
  "Serializer: MessagePack package is not declared in the game bundle",
  "ScriptEngine/ActionRunner: a second interpreter could execute classic blocks twice",
  "Sandbox/JsonCompat: Function/eval-based execution is forbidden in the modd.io simulation sandbox",
  "GameLoader: tied to the separate Engine singleton and not the room's source of truth",
  "GameDenormalizer: applies to 3D-export data, not the supplied 2D JSON",
  "TimeSynchronizer: the active game transport does not expose its matching ping/pong pair",
  "PhysicsActionQueue: there is no separate Rapier world; classic-physics.ts stays authoritative"
];

/** Initialization only writes plain serializable data. Runtime objects are never keyed by state identity. */
export function initializeModuLiveServices(
  state: unknown,
  _wallRows: readonly string[],
  _tileSize: number,
  _cols: number,
  _rows: number,
  _frame = 0,
): void {
  const live = state as LiveSimState;
  live.moduLiveDiagnostics = {
    moduRuntimeBuildId: MODU_LIVE_BUILD_ID,
    moduRuntimeStatus: "waiting-for-sample",
    activeModuModules: ACTIVE_MODULES,
    availableButNotStarted: AVAILABLE_BUT_NOT_STARTED,
    samplingEveryFrames: SAMPLE_EVERY_FRAMES,
    stateIdentityCache: false,
    authoritativeNetwork: "modd.io sim.ts",
  };
}

/**
 * Build a temporary Modu model/protocol view once per second. The view is derived
 * only from the authoritative plain-data state; it cannot go stale on rollback,
 * and it never adds a second simulation or changes game-rule state.
 */
export function stepModuLiveServices(
  state: unknown,
  frame: number,
  wallRows: readonly string[],
  tileSize: number,
  cols: number,
  rows: number,
): void {
  if (frame % SAMPLE_EVERY_FRAMES !== 0) return;
  const live = state as LiveSimState;
  try {
    const baseFrame = Math.max(0, frame - 1);
    const world = createModuLiveWorld(live, wallRows, tileSize, cols, rows, baseFrame);
    // Advance the 20 Hz clock and its event API by exactly one second per sample.
    syncModuLiveWorld(world, live, frame, tileSize);
    world.clock.step(950);
    world.scriptApi.update(950);
    world.metrics.tick = frame;
    world.metrics.clockElapsedMs = world.clock.elapsed;

    const protocol = createModuLiveProtocol(frame);
    recordModuInputs(protocol, live, frame, world.metrics);
    prepareModuSnapshot(protocol, world, live, frame);

    live.moduLiveDiagnostics = {
      moduRuntimeBuildId: MODU_LIVE_BUILD_ID,
      moduRuntimeStatus: world.mode.isMultiplayer ? "active" : "mode-mismatch",
      activeModuModules: ACTIVE_MODULES,
      availableButNotStarted: AVAILABLE_BUT_NOT_STARTED,
      samplingEveryFrames: SAMPLE_EVERY_FRAMES,
      diagnosticFrame: frame,
      liveModuleMetrics: { ...world.metrics },
      migratedCategories: world.migratedCategories.slice(),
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
      snapshotIntervalFrames: SAMPLE_EVERY_FRAMES,
      tickRate: world.clock.tickRate,
      authoritativeNetwork: "modd.io sim.ts",
      localSessionStarted: false,
      physics3dStarted: false,
      protocolSnapshotReady: protocol.lastSnapshotFrame >= 0,
      runtimeCache: "none; rebuilt from state for deterministic replay",
    };
  } catch (_error) {
    // Keep error output stable between JS engines; never serialize engine-specific stacks.
    live.moduLiveDiagnostics = {
      moduRuntimeBuildId: MODU_LIVE_BUILD_ID,
      moduRuntimeStatus: "module-adapter-error",
      moduRuntimeErrorCode: "MODULE_ADAPTER_FAILED",
      activeModuModules: ACTIVE_MODULES,
      availableButNotStarted: AVAILABLE_BUT_NOT_STARTED,
      samplingEveryFrames: SAMPLE_EVERY_FRAMES,
      diagnosticFrame: frame,
      authoritativeNetwork: "modd.io sim.ts",
      localSessionStarted: false,
      physics3dStarted: false,
    };
  }
}

/** Return diagnostics stored in the current serializable state, not a WeakMap keyed by object identity. */
export function getModuLiveServiceDiagnostics(state: unknown): LiveRecord {
  const live = state as LiveSimState;
  const diag = live.moduLiveDiagnostics;
  if (diag && typeof diag === "object") return diag as LiveRecord;
  return {
    moduRuntimeBuildId: MODU_LIVE_BUILD_ID,
    moduRuntimeStatus: "waiting-for-sample",
    activeModuModules: ACTIVE_MODULES,
    availableButNotStarted: AVAILABLE_BUT_NOT_STARTED,
    samplingEveryFrames: SAMPLE_EVERY_FRAMES,
    stateIdentityCache: false,
    authoritativeNetwork: "modd.io sim.ts",
  };
}
