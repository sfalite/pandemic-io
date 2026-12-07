import { CLASSIC_MAP } from "./classic-map.js";
import { CLASSIC_LEGACY_DATA } from "../engine/classic-legacy-data.js";
import { CLASSIC_REFERENCE } from "./classic-reference.js";
import { CLASSIC_PHYSICS_METADATA, CLASSIC_SCRIPT_MIGRATION_SUMMARY, CLASSIC_SCRIPT_REGISTRY } from "./classic-script-registry.js";

/**
 * Modu Engine's published GameMigrator consumes this legacy-data shape and
 * normalizes it into version 2.0: settings, map, entities, scripts, variables,
 * attributes and assets. This small bridge follows that data contract without
 * booting a second networking runtime inside modd.io's sandbox.
 *
 * Why this boundary exists: modd.io's own sim.ts must remain the sole
 * multiplayer authority in a published modd.io game. Running Modu Engine's
 * independent room/server transport alongside it would create two competing
 * worlds and will not work in the platform's restricted game frame.
 */
export interface ModuCompatibleGameData {
  version: "2.0";
  settings: Record<string, unknown>;
  map: unknown;
  entities: {
    unitTypes: Record<string, unknown>;
    itemTypes: Record<string, unknown>;
    projectileTypes: Record<string, unknown>;
    playerTypes: Record<string, unknown>;
    propTypes: Record<string, unknown>;
    bodyTypes: Record<string, unknown>;
    entityTypeVariables: Record<string, unknown>;
  };
  engineSystems: { entityKinds: string[]; inventory: boolean; projectileSimulation: boolean; deterministicPhysics: boolean };
  scripts: Record<string, { name: string; triggers: string[]; actions: unknown[]; conditions?: unknown[]; order?: number; migrationStatus?: string; nativeImplementation?: string | null }>;
  variables: Record<string, { value: unknown; type: string }>;
  abilities: Record<string, unknown>;
  attributes: Record<string, unknown>;
  assets: {
    images: Array<{ key: string; url: string }>;
    sounds: Array<{ key: string; url: string }>;
    tilesets: Array<{ key: string; url: string }>;
  };
}

/** Generic bridge for future additions that need to migrate the full classic JSON. */
export function migrateLegacyGameData(source: any): ModuCompatibleGameData {
  const data = source?.data ?? {};
  const scripts: ModuCompatibleGameData["scripts"] = {};
  for (const [key, script] of Object.entries<any>(data.scripts ?? {})) {
    scripts[key] = {
      name: script?.name ?? key,
      triggers: Array.isArray(script?.triggers)
        ? script.triggers.map((trigger: any) => typeof trigger === "string" ? trigger : trigger?.type ?? "unknown")
        : [],
      actions: Array.isArray(script?.actions) ? script.actions : []
    };
  }

  const variables: ModuCompatibleGameData["variables"] = {};
  for (const [key, variable] of Object.entries<any>(data.variables ?? {})) {
    if (variable && typeof variable === "object" && "dataType" in variable) {
      variables[key] = {
        value: variable.value ?? variable.default ?? null,
        type: variable.dataType ?? typeof (variable.value ?? variable.default ?? "")
      };
    } else {
      variables[key] = { value: variable, type: typeof variable };
    }
  }

  const asRecord = (value: unknown): Record<string, unknown> =>
    value && typeof value === "object" ? value as Record<string, unknown> : {};
  const asList = (value: unknown): any[] => Array.isArray(value) ? value : [];
  const imageAssets = asList(data.images).map((item, index) => ({
    key: String(item?.key ?? `image_${index}`), url: String(item?.url ?? item ?? "")
  }));
  const soundAssets = Object.entries<any>(data.sound ?? {}).map(([key, sound]) => ({
    key, url: String(sound?.file ?? sound?.url ?? "")
  })).filter(asset => asset.url.length > 0);
  const tileAssets = asList(data.tilesets).map((item, index) => ({
    key: String(item?.name ?? `tileset_${index}`), url: String(item?.image ?? "")
  })).filter(asset => asset.url.length > 0);

  return {
    version: "2.0",
    settings: {
      frameRate: source?.frameRate ?? 20,
      maxPlayers: source?.defaultMaxPlayers ?? 32,
      mapBackgroundColor: source?.mapBackgroundColor ?? "#24322a",
      ...(asRecord(data.settings))
    },
    map: asRecord(data.map),
    entities: {
      unitTypes: asRecord(data.unitTypes),
      itemTypes: asRecord(data.itemTypes),
      projectileTypes: asRecord(data.projectileTypes),
      playerTypes: asRecord(data.playerTypes),
      propTypes: asRecord(data.propTypes),
      bodyTypes: asRecord(data.bodyTypes),
      entityTypeVariables: asRecord(data.entityTypeVariables)
    },
    scripts,
    variables,
    abilities: asRecord(data.abilities),
    attributes: asRecord(data.attributeTypes),
    assets: { images: imageAssets, sounds: soundAssets, tilesets: tileAssets },
    engineSystems: { entityKinds: ["Player", "Unit", "Item", "Projectile", "Inventory"], inventory: true, projectileSimulation: true, deterministicPhysics: true }
  };
}

function collectLegacyScriptDefinitions(source: Record<string, any>): Record<string, any> {
  const result: Record<string, any> = {};
  const globalScripts = source.scripts && typeof source.scripts === "object" ? source.scripts : {};
  for (const [id, script] of Object.entries<any>(globalScripts)) result[id] = { ...script, id, scope: "global" };
  const groups: Array<[string, Record<string, any>]> = [
    ["unit", source.unitTypes ?? {}], ["item", source.itemTypes ?? {}],
    ["projectile", source.projectileTypes ?? {}], ["player", source.playerTypes ?? {}],
  ];
  for (const [kind, types] of groups) {
    for (const [typeId, entityType] of Object.entries<any>(types)) {
      for (const [scriptId, script] of Object.entries<any>(entityType?.scripts ?? {})) {
        const key = kind + ":" + typeId + ":" + scriptId;
        result[key] = { ...script, id: key, originalScriptId: scriptId, scope: kind, parentTypeId: typeId };
      }
    }
  }
  return result;
}

/** Builds the Modu manifest from the original data tables, including nested entity scripts. */
function buildRuntimeManifest(): ModuCompatibleGameData {
  const legacy = CLASSIC_LEGACY_DATA as Record<string, any>;
  const normalizeTypes = (value: Record<string, any>) => Object.fromEntries(Object.entries(value ?? {}).map(([id, entry]) => [id, { id, name: entry?.name ?? id, ...entry }]));
  const unitTypes = normalizeTypes(legacy.unitTypes ?? {});
  const itemTypes = normalizeTypes(legacy.itemTypes ?? {});
  const projectileTypes = normalizeTypes(legacy.projectileTypes ?? {});
  const playerTypes = normalizeTypes(legacy.playerTypes ?? {});
  const variables = Object.fromEntries(Object.entries<any>(legacy.variables ?? {}).map(([key, value]) => [key, { value: value?.default ?? value?.value ?? null, type: value?.dataType ?? typeof value?.default }]));
  const scripts = Object.fromEntries(Object.entries<any>(collectLegacyScriptDefinitions(legacy)).map(([id, script]) => {
    const scriptId = script.originalScriptId ?? id;
    const migration = CLASSIC_SCRIPT_REGISTRY.find(entry => entry.id === id || entry.id === scriptId);
    const triggers = Array.isArray(script?.triggers) ? script.triggers.map((trigger: any) => typeof trigger === "string" ? trigger : trigger?.type ?? "unknown") : [];
    return [id, { ...script, name: script?.name ?? id, triggers, actions: Array.isArray(script?.actions) ? script.actions : [], conditions: Array.isArray(script?.conditions) ? script.conditions : [], order: Number(script?.order ?? 0), migrationStatus: migration?.status ?? "not-ported", nativeImplementation: migration?.implementation ?? null }];
  }));
  const imageAssets = Object.entries(CLASSIC_REFERENCE.sprites).map(([key, url]) => ({ key, url }));
  const soundAssets = CLASSIC_REFERENCE.sounds.map((sound, index) => ({ key: String(sound.key ?? "sound") + "_" + index, url: sound.url ?? "" }));
  const mapAsLegacy = {
    width: CLASSIC_MAP.width, height: CLASSIC_MAP.height, tilewidth: CLASSIC_MAP.tileWidth, tileheight: CLASSIC_MAP.tileHeight,
    tilesets: CLASSIC_MAP.tilesets.map(set => ({ name: set.name, firstgid: set.firstGid, tilewidth: set.tileWidth, tileheight: set.tileHeight, columns: set.columns, tilecount: set.tileCount, imagewidth: set.imageWidth, imageheight: set.imageHeight, image: set.image })),
    layers: CLASSIC_MAP.layers,
  };
  return {
    version: "2.0",
    settings: { frameRate: 20, maxPlayers: 32, mapBackgroundColor: CLASSIC_MAP.background, camera: { projectionMode: "orthogonal", zoom: 700 }, runtimeSystems: ["Unit", "Player", "Item", "Projectile", "Inventory", "DeterministicPhysics"] },
    map: mapAsLegacy,
    entities: { unitTypes, itemTypes, projectileTypes, playerTypes, propTypes: CLASSIC_PHYSICS_METADATA.propTypes, bodyTypes: legacy.bodyTypes ?? {}, entityTypeVariables: legacy.entityTypeVariables ?? {} },
    scripts, variables, abilities: legacy.abilities ?? {}, attributes: legacy.attributeTypes ?? {},
    assets: { images: imageAssets, sounds: soundAssets, tilesets: CLASSIC_MAP.tilesets.map(set => ({ key: set.name, url: set.image })) },
    engineSystems: { entityKinds: ["Player", "Unit", "Item", "Projectile", "Inventory"], inventory: true, projectileSimulation: true, deterministicPhysics: true },
  };
}

export const MODU_RUNTIME_MANIFEST = buildRuntimeManifest();
export const MODU_FULL_LEGACY_DATA = CLASSIC_LEGACY_DATA;
export const MODU_ORIGINAL_SCRIPT_COUNT = Object.keys(MODU_RUNTIME_MANIFEST.scripts).length;

export const MODU_CLASSIC_SCRIPT_REGISTRY = CLASSIC_SCRIPT_REGISTRY;
export const MODU_CLASSIC_SCRIPT_MIGRATION_SUMMARY = CLASSIC_SCRIPT_MIGRATION_SUMMARY;
export const MODU_CLASSIC_PHYSICS_METADATA = CLASSIC_PHYSICS_METADATA;
