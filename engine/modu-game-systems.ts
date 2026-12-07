import { createClassicAttributeState, getClassicEntityDimensions } from "./modu-actor-runtime.js";

/**
 * Modu-compatible runtime models mapped to Pandemic.io's authoritative modd.io state.
 * These are live data structures used by sim.ts, not decoration-only metadata.
 */
export type ModuEntityKind = "player" | "unit" | "item" | "projectile";
export interface ModuUnit { id: string; entityKind: "unit"; unitTypeId: string; x: number; y: number; rotation: number; active: boolean; }
export interface ModuPlayer extends Omit<ModuUnit, "entityKind"> { entityKind: "player"; inventory: ModuInventory; }
export interface ModuItem { id: string; itemTypeId: string; name: string; slot: number; quantity: number; selected: boolean; }
export interface ModuInventory { capacity: number; selectedSlot: number; items: ModuItem[]; }
export type ModuProjectileKind = "scanner" | "vaccine";
export interface ModuProjectile { id: string; entityKind: "projectile"; projectileTypeId: string; kind: ModuProjectileKind | "legacy"; ownerPlayerId: string; x: number; y: number; vx: number; vy: number; radius: number; width: number; height: number; hitboxWidth: number; hitboxHeight: number; maxDistance: number; travelled: number; expiresAt: number; }

export const MODU_CLASSIC_ITEM_CATALOG = {
  research: { id: "ebDeoOS4sM", name: "Research The Cure", slot: -1, category: "consumable" },
  pill: { id: "hqhHoHAkTn", name: "Pill", slot: -1, category: "consumable" },
  scanner: { id: "iJm8sRMkSY", name: "Scanner", slot: 0, category: "tool" },
  mask: { id: "daVGU6mqHc", name: "COVID-19 Mask", slot: -1, category: "equipment" },
  wall: { id: "dO4muyuGcu", name: "Wall", slot: -1, category: "buildable" },
  vaccine: { id: "y4RwREj8MW", name: "Vaccine", slot: 1, category: "consumable" },
  cleaner: { id: "gixcyDuaMJ", name: "Cleaner", slot: 2, category: "tool" },
  bouncyWall: { id: "pOWmsmGksd", name: "Bouncy Wall", slot: -1, category: "buildable" },
  blower: { id: "4c74RGX3Wa", name: "Blower", slot: 3, category: "tool" },
  bat: { id: "1aJcEOh1Xt", name: "Baseball Bat", slot: 4, category: "tool" },
} as const;

export const MODU_CLASSIC_PROJECTILE_TYPES = [
  { id: "H3GFQK9mOA", name: "virus particle", active: false },
  { id: "y0xbiJ8f3u", name: "Corpse", active: false },
  { id: "2f4fFBSm1v", name: "Blood", active: false },
  { id: "6aZIWUXhkN", name: "Player Corpse", active: false },
  { id: "0svf3HMF6i", name: "Scanner Projectile", active: true },
  { id: "Z7Hiq1Q796", name: "Vomit", active: false },
  { id: "LgA7oLNXWp", name: "Diarreia", active: false },
  { id: "p0KgcXgJei", name: "Cleaner Projectile", active: false },
] as const;

export const MODU_CLASSIC_PROJECTILE_CATALOG = {
  scanner: { id: "0svf3HMF6i", name: "Scanner Projectile", radius: 5, speed: 22, maxDistance: 430 },
  vaccine: { id: "pandemic-vaccine-dart", name: "Vaccine Dart", radius: 6, speed: 20, maxDistance: 360 },
} as const;

export function createModuInventory(): ModuInventory {
  return {
    capacity: 5,
    selectedSlot: 0,
    items: [
      { id: "inventory-scanner", itemTypeId: MODU_CLASSIC_ITEM_CATALOG.scanner.id, name: "Scanner", slot: 0, quantity: -1, selected: true },
      { id: "inventory-vaccine", itemTypeId: MODU_CLASSIC_ITEM_CATALOG.vaccine.id, name: "Vaccine", slot: 1, quantity: 12, selected: false },
      { id: "inventory-cleaner", itemTypeId: MODU_CLASSIC_ITEM_CATALOG.cleaner.id, name: "Cleaner", slot: 2, quantity: 6, selected: false },
      { id: "inventory-blower", itemTypeId: MODU_CLASSIC_ITEM_CATALOG.blower.id, name: "Blower", slot: 3, quantity: 8, selected: false },
      { id: "inventory-bat", itemTypeId: MODU_CLASSIC_ITEM_CATALOG.bat.id, name: "Baseball Bat", slot: 4, quantity: -1, selected: false },
    ],
  };
}

export function syncModuInventory(inventory: ModuInventory, selectedTool: number, doses: number, cleanerCharges: number, blowerCharges: number): void {
  const selectedSlot = Math.max(0, Math.min(inventory.capacity - 1, Math.trunc(selectedTool)));
  inventory.selectedSlot = selectedSlot;
  for (const item of inventory.items) {
    item.selected = item.slot === selectedSlot;
    if (item.itemTypeId === MODU_CLASSIC_ITEM_CATALOG.vaccine.id) item.quantity = Math.max(0, doses);
    else if (item.itemTypeId === MODU_CLASSIC_ITEM_CATALOG.cleaner.id) item.quantity = Math.max(0, cleanerCharges);
    else if (item.itemTypeId === MODU_CLASSIC_ITEM_CATALOG.blower.id) item.quantity = Math.max(0, blowerCharges);
    else item.quantity = -1; // -1 means unlimited in this compatibility inventory.
  }
}

export function createModuProjectile(id: string, ownerPlayerId: string, kind: ModuProjectileKind, x: number, y: number, directionX: number, directionY: number, frame: number): ModuProjectile {
  const definition = MODU_CLASSIC_PROJECTILE_CATALOG[kind];
  const shape = getClassicEntityDimensions("projectileTypes", definition.id);
  const width = Math.max(1, shape.hitboxWidth || shape.spriteWidth || definition.radius * 2);
  const height = Math.max(1, shape.hitboxHeight || shape.spriteHeight || definition.radius * 2);
  const magnitude = Math.max(0.0001, Math.hypot(directionX, directionY));
  return {
    id,
    entityKind: "projectile",
    projectileTypeId: definition.id,
    kind,
    ownerPlayerId,
    x, y,
    vx: directionX / magnitude * definition.speed,
    vy: directionY / magnitude * definition.speed,
    radius: definition.radius,
    width,
    height,
    hitboxWidth: width,
    hitboxHeight: height,
    maxDistance: definition.maxDistance,
    travelled: 0,
    expiresAt: frame + Math.ceil(definition.maxDistance / definition.speed) + 2,
  };
}

/** Create an original-JSON projectile for legacy scripts without giving it the Scanner/Vaccine effect. */
export function createModuLegacyProjectile(id: string, ownerPlayerId: string, projectileTypeId: string, x: number, y: number, angle: number, frame: number, force = 0): ModuProjectile {
  const shape = getClassicEntityDimensions("projectileTypes", projectileTypeId);
  const width = Math.max(1, shape.hitboxWidth || shape.spriteWidth || 8);
  const height = Math.max(1, shape.hitboxHeight || shape.spriteHeight || 8);
  const speed = Math.max(0, force);
  return { id, entityKind: "projectile", projectileTypeId, kind: "legacy", ownerPlayerId, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, radius: Math.min(width, height) / 2, width, height, hitboxWidth: width, hitboxHeight: height, maxDistance: Math.max(width, height) * 8, travelled: 0, expiresAt: frame + 20 };
}
