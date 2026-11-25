import { defineServer } from "@moddio/server";

export default defineServer({
  async join(_player, _room) {
    // The epidemic simulation is deterministic and lives in sim.ts.
  },
  async leave(_player, _room) {
    // Player/entity removal is handled by the sim's leave hook.
  }
});
