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
  };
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
      propTypes: asRecord(data.propTypes)
    },
    scripts,
    variables,
    abilities: asRecord(data.abilities),
    attributes: asRecord(data.attributeTypes),
    assets: { images: imageAssets, sounds: soundAssets, tilesets: tileAssets }
  };
}

/** A compact Modu-shaped runtime manifest created from the exact supplied backup. */
function buildRuntimeManifest(): ModuCompatibleGameData {
  const unitTypes = Object.fromEntries(CLASSIC_REFERENCE.unitTypes.map(unit => [unit.id, {
    name: unit.name, attributes: { health: { value: unit.health }, speed: { value: unit.speed } },
    cellSheet: { url: unit.sprite }
  }]));
  const itemTypes = Object.fromEntries(CLASSIC_REFERENCE.itemTypes.map(item => [item.id, {
    name: item.name, type: item.type
  }]));
  const projectileTypes = Object.fromEntries(CLASSIC_REFERENCE.projectileTypes.map(item => [item.id, { name: item.name }]));
  const variables = Object.fromEntries(Object.entries(CLASSIC_REFERENCE.variables).map(([key, value]) => [key, {
    value: value.default, type: value.dataType
  }]));
  const scripts = Object.fromEntries(CLASSIC_REFERENCE.scripts.map(script => {
    const migration = CLASSIC_SCRIPT_REGISTRY.find(entry => entry.id === script.id);
    return [script.id, {
      name: script.name,
      triggers: [...script.triggers],
      actions: Array.isArray((CLASSIC_LEGACY_DATA.scripts as Record<string, any>)[script.id]?.actions) ? (CLASSIC_LEGACY_DATA.scripts as Record<string, any>)[script.id].actions : [],
      conditions: Array.isArray((CLASSIC_LEGACY_DATA.scripts as Record<string, any>)[script.id]?.conditions) ? (CLASSIC_LEGACY_DATA.scripts as Record<string, any>)[script.id].conditions : [],
      order: Number((CLASSIC_LEGACY_DATA.scripts as Record<string, any>)[script.id]?.order ?? 0),
      migrationStatus: migration?.status ?? "not-ported",
      nativeImplementation: migration?.implementation ?? null,
    }];
  }));
  const imageAssets = Object.entries(CLASSIC_REFERENCE.sprites).map(([key, url]) => ({ key, url }));
  const soundAssets = CLASSIC_REFERENCE.sounds.map((sound, index) => ({ key: `${sound.key ?? "sound"}_${index}`, url: sound.url ?? "" }));
  const mapAsLegacy = {
    width: CLASSIC_MAP.width, height: CLASSIC_MAP.height,
    tilewidth: CLASSIC_MAP.tileWidth, tileheight: CLASSIC_MAP.tileHeight,
    tilesets: CLASSIC_MAP.tilesets.map(set => ({
      name: set.name, firstgid: set.firstGid, tilewidth: set.tileWidth,
      tileheight: set.tileHeight, columns: set.columns, tilecount: set.tileCount,
      imagewidth: set.imageWidth, imageheight: set.imageHeight, image: set.image
    })),
    layers: CLASSIC_MAP.layers
  };
  return {
    version: "2.0",
    settings: { frameRate: 20, maxPlayers: 32, mapBackgroundColor: CLASSIC_MAP.background, camera: { projectionMode: "orthogonal", zoom: 700 } },
    map: mapAsLegacy,
    entities: { unitTypes, itemTypes, projectileTypes, playerTypes: {}, propTypes: CLASSIC_PHYSICS_METADATA.propTypes },
    scripts, variables, abilities: {}, attributes: {},
    assets: {
      images: imageAssets,
      sounds: soundAssets,
      tilesets: CLASSIC_MAP.tilesets.map(set => ({ key: set.name, url: set.image }))
    }
  };
}

export const MODU_RUNTIME_MANIFEST = buildRuntimeManifest();
export const MODU_FULL_LEGACY_DATA = CLASSIC_LEGACY_DATA;
export const MODU_ORIGINAL_SCRIPT_COUNT = CLASSIC_REFERENCE.scriptCount;

export const MODU_CLASSIC_SCRIPT_REGISTRY = CLASSIC_SCRIPT_REGISTRY;
export const MODU_CLASSIC_SCRIPT_MIGRATION_SUMMARY = CLASSIC_SCRIPT_MIGRATION_SUMMARY;
export const MODU_CLASSIC_PHYSICS_METADATA = CLASSIC_PHYSICS_METADATA;
