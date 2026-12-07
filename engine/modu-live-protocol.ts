/* Modu's transport data models connected to modd.io snapshots without starting a second network. */
import { InputBuffer } from "./modu-vendor/engine/core/network/InputBuffer.js";
import { WorldSnapshot } from "./modu-vendor/engine/core/network/Snapshot.js";
import type { EntitySnapshot } from "./modu-vendor/engine/core/network/Protocol.js";
import { DeltaCompressor } from "./modu-vendor/engine/core/network/DeltaCompressor.js";
import { InterestManagement } from "./modu-vendor/engine/core/network/InterestManagement.js";
import { MessageType } from "./modu-vendor/engine/core/network/Protocol.js";
import { encodeTransform, decodeTransform } from "./modu-vendor/engine/core/protocol/Messages.js";
import { buildEntityCreatePayload, mergeStatsUpdate } from "./modu-vendor/engine/core/protocol/EntityStream.js";
import { DefaultCollisionMask, categoryForEntityType } from "./modu-vendor/engine/core/physics/CollisionFilter.js";
import { Entity } from "./modu-vendor/engine/core/ecs/Entity.js";
import { Player } from "./modu-vendor/engine/core/game/Player.js";
import { Unit } from "./modu-vendor/engine/core/game/Unit.js";
import { Item } from "./modu-vendor/engine/core/game/Item.js";
import { Projectile } from "./modu-vendor/engine/core/game/Projectile.js";
import { Prop } from "./modu-vendor/engine/core/game/Prop.js";
import { Vec2 } from "./modu-vendor/engine/core/math/Vec2.js";
import { CoordinateUtils } from "./modu-vendor/engine/core/CoordinateUtils.js";
import type { LiveSimState, LiveRecord, LiveModelEntity, LiveMetrics, ModuLiveWorldRuntime } from "./modu-live-world.js";
function num(value: unknown, fallback = 0): number { const result = typeof value === "number" ? value : Number(value); return Number.isFinite(result) ? result : fallback; }
function list(value: unknown): LiveRecord[] { return Array.isArray(value) ? value as LiveRecord[] : []; }
function sourceFor(key: string, state: LiveSimState): LiveRecord | undefined {
  const at = key.indexOf(":");
  const kind = at < 0 ? "" : key.slice(0, at);
  const id = at < 0 ? key : key.slice(at + 1);
  if (kind === "player") return state.players?.[id];
  if (kind === "unit") return state.civilians?.[id];
  if (kind === "item") return list(state.items).find(item => String(item.id) === id);
  if (kind === "projectile") return list(state.projectiles).find(projectile => String(projectile.id) === id);
  if (kind === "prop") return list(state.debris).find(prop => String(prop.id) === id);
  return undefined;
}
function sourceStats(source: LiveRecord | undefined, model: LiveModelEntity): Record<string, unknown> {
  const stats = (model as any).stats as LiveRecord | undefined;
  return {
    health: num(source?.health, num(source?.attributes?.health, num(stats?.health))),
    speed: num(source?.speed, num(source?.attributes?.speed, num(stats?.speed))),
    dead: !!source?.dead || !!stats?.dead,
    infected: !!source?.infected,
    recovered: !!source?.recovered,
    type: String(source?.unitTypeId ?? source?.itemTypeId ?? source?.projectileTypeId ?? stats?.type ?? "")
  };
}
export interface ModuLiveProtocolRuntime {
  interest: InterestManagement;
  inputBuffers: Map<string, InputBuffer>;
  previousFlatSnapshot: Record<string, unknown>;
  previousStats: Map<string, Record<string, unknown>>;
  currentSnapshot: WorldSnapshot;
  lastSnapshotFrame: number;
}
export function createModuLiveProtocol(frame: number, interestRange = 900): ModuLiveProtocolRuntime {
  return { interest: new InterestManagement(interestRange), inputBuffers: new Map(), previousFlatSnapshot: {}, previousStats: new Map(), currentSnapshot: new WorldSnapshot(frame), lastSnapshotFrame: -1 };
}
export function recordModuInputs(protocol: ModuLiveProtocolRuntime, state: LiveSimState, frame: number, metrics: LiveMetrics): void {
  for (const [id, player] of Object.entries(state.players ?? {})) {
    let buffer = protocol.inputBuffers.get(id);
    if (!buffer) { buffer = new InputBuffer(120); protocol.inputBuffers.set(id, buffer); }
    const move = Array.isArray(player.move) ? player.move : [0, 0];
    buffer.record({ tick: frame, keys: [num(move[0]), num(move[1])], mouseX: num(player.aim), mouseY: 0, mouseDown: !!player.fire, angle: num(player.aim) / 65535 * Math.PI * 2 });
    metrics.inputSamples++;
  }
  for (const id of protocol.inputBuffers.keys()) if (!state.players[id]) protocol.inputBuffers.delete(id);
  metrics.inputBuffers = protocol.inputBuffers.size;
}
export function prepareModuSnapshot(protocol: ModuLiveProtocolRuntime, world: ModuLiveWorldRuntime, state: LiveSimState, frame: number): void {
  if (frame % 20 !== 0 || frame === protocol.lastSnapshotFrame) return;
  const snapshot = new WorldSnapshot(frame);
  const flat: Record<string, unknown> = {};
  for (const [key, model] of world.models) {
    const actorId = key.slice(key.indexOf(":") + 1);
    const source = sourceFor(key, state);
    const stats = sourceStats(source, model);
    const category = model instanceof Player ? "player" : model instanceof Unit ? "unit" : model instanceof Item ? "item" : model instanceof Projectile ? "projectile" : model instanceof Prop ? "prop" : "entity";
    const x = source ? num(source.x) : CoordinateUtils.worldToPixel((model as Entity).position.x);
    const y = source ? num(source.y) : CoordinateUtils.worldToPixel((model as Entity).position.z);
    const transform = decodeTransform(encodeTransform({ x, y, rotation: num(model.rotation) }));
    if (Number.isFinite(transform.x) && Number.isFinite(transform.y)) world.metrics.protocolRoundTrips++;
    const entity: EntitySnapshot = { id: actorId, category, x, y, z: num((model as Entity).position.y), angle: num(model.rotation), stats };
    snapshot.setEntity(actorId, entity);
    const classId = category === "player" ? "unit" : category;
    const payload = buildEntityCreatePayload(classId, actorId, x, y, num(model.rotation), stats);
    const existing = protocol.previousStats.get(actorId) ?? {};
    protocol.previousStats.set(actorId, mergeStatsUpdate(existing, payload.stats ?? stats));
    const collisionType = category === "player" ? "unit" : category;
    const collisionCategory = categoryForEntityType(collisionType);
    flat[actorId] = `${Math.round(x)}:${Math.round(y)}:${Math.round(num(stats.health))}:${category}:${collisionCategory}:${DefaultCollisionMask[collisionCategory] ?? 0}`;
  }
  protocol.currentSnapshot = snapshot;
  world.metrics.snapshotEntities = snapshot.entityCount;
  const delta = DeltaCompressor.diff(protocol.previousFlatSnapshot, flat);
  world.metrics.deltaFields = delta ? Object.keys(delta).length : 0;
  protocol.previousFlatSnapshot = flat;
  const firstPlayer = Object.values(state.players ?? {})[0];
  world.metrics.interestVisibleEntities = firstPlayer
    ? protocol.interest.getRelevantEntities(new Vec2(num(firstPlayer.x), num(firstPlayer.y)), snapshot.entities, new Set([String(firstPlayer.id)])).length
    : 0;
  world.metrics.lastMessageType = MessageType.Snapshot;
  protocol.lastSnapshotFrame = frame;
  world.events.emit("network.snapshot.prepared", { type: MessageType.Snapshot, tick: frame, entities: snapshot.entityCount, deltaFields: world.metrics.deltaFields });
}
