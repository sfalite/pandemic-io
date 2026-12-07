/**
 * Safe, modular Modu Engine surface for the modd.io-hosted 2D game.
 * The upstream modules remain individually available under engine/modu-vendor/.
 * This entry point intentionally does not re-export the separate LocalGameSession,
 * transports, MessagePack serializer, or Rapier 3D physics backend: the live game
 * uses modd.io as its single authority and imports only compatible modules directly.
 */
export const VERSION = "0.1.0";
export { CoordinateUtils } from "./modu-vendor/engine/core/CoordinateUtils.js";
export { GameMigrator } from "./modu-vendor/engine/core/GameMigrator.js";
export { GameMode } from "./modu-vendor/engine/core/GameMode.js";
export { Clock } from "./modu-vendor/engine/core/time/Clock.js";
export { EventEmitter } from "./modu-vendor/engine/core/events/EventEmitter.js";
export { Entity, Component, System } from "./modu-vendor/engine/core/ecs/index.js";
export { Unit } from "./modu-vendor/engine/core/game/Unit.js";
export { Player } from "./modu-vendor/engine/core/game/Player.js";
export { Item } from "./modu-vendor/engine/core/game/Item.js";
export { Projectile } from "./modu-vendor/engine/core/game/Projectile.js";
export { Prop } from "./modu-vendor/engine/core/game/Prop.js";
export { Region } from "./modu-vendor/engine/core/game/Region.js";
export { Sensor } from "./modu-vendor/engine/core/game/Sensor.js";
export { Inventory } from "./modu-vendor/engine/core/game/Inventory.js";
export { AbilityManager } from "./modu-vendor/engine/core/game/Ability.js";
export { AttributeManager } from "./modu-vendor/engine/core/game/Attribute.js";
export { AIComponent } from "./modu-vendor/engine/core/game/AI.js";
export { CombatSystem } from "./modu-vendor/engine/core/game/CombatSystem.js";
export { EntityTypeRegistry } from "./modu-vendor/engine/core/game/EntityTypeRegistry.js";
export { Map2d } from "./modu-vendor/engine/core/map/Map2d.js";
export { TileMap } from "./modu-vendor/engine/core/map/TileMap.js";
export { Pathfinding } from "./modu-vendor/engine/core/map/Pathfinding.js";
export { Vec2 } from "./modu-vendor/engine/core/math/Vec2.js";
export { Vec3 } from "./modu-vendor/engine/core/math/Vec3.js";
export { Matrix2d } from "./modu-vendor/engine/core/math/Matrix2d.js";
export { Rect } from "./modu-vendor/engine/core/math/Rect.js";
export { Polygon } from "./modu-vendor/engine/core/math/Polygon.js";
export { TriggerManager } from "./modu-vendor/engine/core/scripting/TriggerManager.js";
export { ConditionEvaluator } from "./modu-vendor/engine/core/scripting/ConditionEvaluator.js";
export { VariableStore } from "./modu-vendor/engine/core/scripting/VariableStore.js";
export { ScriptAPI } from "./modu-vendor/engine/core/scripting/ScriptAPI.js";
export { DeltaCompressor } from "./modu-vendor/engine/core/network/DeltaCompressor.js";
export { InputBuffer } from "./modu-vendor/engine/core/network/InputBuffer.js";
export { InterestManagement } from "./modu-vendor/engine/core/network/InterestManagement.js";
export { WorldSnapshot } from "./modu-vendor/engine/core/network/Snapshot.js";
export { MessageType as NetworkMessageType } from "./modu-vendor/engine/core/network/Protocol.js";
export type { EntitySnapshot, InputMessage, SnapshotMessage, NetworkMessage } from "./modu-vendor/engine/core/network/Protocol.js";
export { encodeTransform, decodeTransform } from "./modu-vendor/engine/core/protocol/Messages.js";
export { MERGE_KEYS, buildEntityCreatePayload, mergeStatsUpdate } from "./modu-vendor/engine/core/protocol/EntityStream.js";
export { CollisionCategory, DefaultCollisionMask, categoryForEntityType } from "./modu-vendor/engine/core/physics/CollisionFilter.js";
