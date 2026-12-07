import { CLASSIC_LEGACY_DATA } from "./classic-legacy-data.js";

export interface ModuRuntimeContext<T> { state: T; frame: number; playerId?: string; scriptId?: string; trigger?: string; }
type LegacyTrigger = string | { type?: string };
type LegacyScript = { name?: string; key?: string; order?: number; triggers?: LegacyTrigger[]; actions?: unknown[]; conditions?: unknown[] };
type NativeHandler<T> = (context: ModuRuntimeContext<T>) => void;
function compareStable(a: string, b: string): number { return a < b ? -1 : a > b ? 1 : 0; }
function triggerName(trigger: LegacyTrigger): string { return typeof trigger === "string" ? trigger : String(trigger?.type ?? "unknown"); }

/**
 * Active Modu-compatible trigger dispatch over the exact Taro/modd.io script definitions.
 * The legacy action trees remain preserved in CLASSIC_LEGACY_DATA; each handler below is a
 * native deterministic port for a supported gameplay script, not a claim that every old UI/API
 * block has an automatic interpreter.
 */
export function createModuEngineRuntime<T>(nativeHandlers: Record<string, NativeHandler<T>>) {
  const scripts = CLASSIC_LEGACY_DATA.scripts as Record<string, LegacyScript>;
  const orderedIds = Object.keys(scripts).sort((a, b) => {
    const orderA = Number(scripts[a]?.order ?? 0);
    const orderB = Number(scripts[b]?.order ?? 0);
    return orderA === orderB ? compareStable(a, b) : orderA - orderB;
  });
  const byTrigger: Record<string, string[]> = Object.create(null);
  for (const id of orderedIds) {
    for (const raw of scripts[id]?.triggers ?? []) {
      const trigger = triggerName(raw);
      if (!byTrigger[trigger]) byTrigger[trigger] = [];
      byTrigger[trigger].push(id);
    }
  }
  function invoke(id: string, trigger: string, context: ModuRuntimeContext<T>): boolean {
    const handler = nativeHandlers[id];
    if (!handler) return false;
    handler({ ...context, scriptId: id, trigger });
    return true;
  }
  return {
    emitTrigger(trigger: string, context: ModuRuntimeContext<T>): number {
      let invoked = 0;
      for (const id of byTrigger[trigger] ?? []) if (invoke(id, trigger, context)) invoked++;
      return invoked;
    },
    runScript(id: string, context: ModuRuntimeContext<T>): boolean {
      if (!scripts[id]) return false;
      return invoke(id, "manual", context);
    },
    getDiagnostics() {
      return orderedIds.map(id => ({
        id, name: scripts[id]?.name ?? id, order: scripts[id]?.order ?? 0,
        triggers: (scripts[id]?.triggers ?? []).map(triggerName),
        actionBlocks: Array.isArray(scripts[id]?.actions) ? scripts[id].actions!.length : 0,
        conditionBlocks: Array.isArray(scripts[id]?.conditions) ? scripts[id].conditions!.length : 0,
        hasNativeHandler: typeof nativeHandlers[id] === "function",
      }));
    },
  };
}
