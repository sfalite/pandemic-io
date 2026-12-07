import { CLASSIC_REFERENCE } from "./classic-reference.js";
import { CLASSIC_LEGACY_DATA } from "../engine/classic-legacy-data.js";
import { CLASSIC_ENTITY_DATA } from "../classic-entity-data.js";

/**
 * Explicit migration status for the original JSON's modd.io/Taro script trees.
 * These are status records, not an interpreter for the legacy script DSL.
 * Ported entries point to behaviour implemented in the current native sim.ts.
 */
const NATIVE_PORTS: Record<string, { status: "ported" | "partially-ported"; implementation: string }> = {
  playerJoins: { status: "ported", implementation: "defineSim.join" },
  playerLeaves: { status: "ported", implementation: "defineSim.leave" },
  initialize: { status: "ported", implementation: "defineSim.init" },
  "6N8MViQVRT": { status: "partially-ported", implementation: "defineSim.step: phase, timers, counters" },
  "pkpfwxzVIi": { status: "partially-ported", implementation: "defineSim.step: movement and symptoms" },
  "jnmXfjvoSW": { status: "ported", implementation: "native infection-spread loop" },
  "b0U09BDVgD": { status: "ported", implementation: "briefing-to-active phase transition" },
  "pCgbaOX7FE": { status: "ported", implementation: "difficulty selection in init" },
  "XYcBYWzX6R": { status: "ported", implementation: "createClassicDebris" },
  "rxKbY93AHI": { status: "partially-ported", implementation: "new-room initialization; per-entity respawn not ported" },
  "WVBs9bnDrR": { status: "partially-ported", implementation: "native symptom/death counters; original UI effects differ" },
  "PjyHxZrDLB": { status: "partially-ported", implementation: "scanner/vaccine projectile collision loop" },
  "HrnmB2O6OO": { status: "partially-ported", implementation: "native Item use and Inventory synchronization" },
  "CUZYqJkkRF": { status: "partially-ported", implementation: "native contact push and actor counters" },
  "lDotEjSjD3": { status: "partially-ported", implementation: "native projectile expiry and dose refund" },
};

const NATIVE_PORTS_BY_NAME: Record<string, { status: "ported" | "partially-ported"; implementation: string }> = {
  "spawn civilians": { status: "partially-ported", implementation: "civilian spawn loop in init" },
};

function countLegacyBlocks(value: unknown): number {
  if (Array.isArray(value)) return value.reduce((total, item) => total + countLegacyBlocks(item), 0);
  if (!value || typeof value !== "object") return 0;
  const record = value as Record<string, unknown>;
  let total = typeof record.type === "string" ? 1 : 0;
  for (const [key, item] of Object.entries(record)) { if (key !== "type") total += countLegacyBlocks(item); }
  return total;
}

export const CLASSIC_SCRIPT_REGISTRY = CLASSIC_REFERENCE.scripts.map((script) => {
  const native = NATIVE_PORTS[script.id] ?? NATIVE_PORTS_BY_NAME[script.name];
  return {
    id: script.id,
    name: script.name,
    triggers: [...script.triggers],
    status: native?.status ?? "not-ported",
    implementation: native?.implementation ?? null,
    legacyActionBlockCount: countLegacyBlocks((CLASSIC_LEGACY_DATA.scripts as Record<string, any>)[script.id]?.actions),
    legacyConditionBlockCount: countLegacyBlocks((CLASSIC_LEGACY_DATA.scripts as Record<string, any>)[script.id]?.conditions),
  };
});

export const CLASSIC_SCRIPT_MIGRATION_SUMMARY = {
  originalScriptDefinitionCount: Object.keys(CLASSIC_LEGACY_DATA.scripts).length,
  legacyBlockCount: Object.values(CLASSIC_LEGACY_DATA.scripts as Record<string, any>).reduce((total, script) => total + countLegacyBlocks(script?.actions) + countLegacyBlocks(script?.conditions), 0),
  nativeEventDispatch: true,
  nativePortCount: Object.values(NATIVE_PORTS).filter((entry) => entry.status === "ported").length,
  partiallyPortedCount: Object.values(NATIVE_PORTS).filter((entry) => entry.status === "partially-ported").length,
  legacyDslInterpreter: true,
  activeEntitySystems: ["Unit", "Player", "Item", "Projectile", "Inventory", "DeterministicPhysics"],
  note: "Global and nested legacy script trees are preserved in the Modu manifest. Gameplay scripts are ported natively where their behavior maps to the current SDK; admin/chat/UI-specific Taro actions and unknown function blocks are reported by runtime diagnostics instead of being silently claimed as executed.",
};

export const CLASSIC_PHYSICS_METADATA = {
  propTypes: Object.fromEntries(
    Object.entries(CLASSIC_ENTITY_DATA.entities).map(([key, entity]) => [
      key,
      {
        dimensions: entity.dimensions,
        collisionSize: entity.collisionSize,
        physics: entity.physics,
      },
    ]),
  ),
  debrisBody: {
    dimensionsSource: "original Tiled debris object layer",
    originalBodyType: "dynamic",
    density: 1,
    friction: 0.01,
    restitution: 0.01,
    linearDamping: 5,
    angularDamping: 8,
    solver: "deterministic-fixed-tick-2d",
  },
} as const;
