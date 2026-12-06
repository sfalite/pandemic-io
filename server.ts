import { defineServer } from "@moddio/server";

export default defineServer({
  async join(_player, _room) {
    // No server-only features are needed for the first movement prototype.
  },

  async leave(_player, _room) {
    // Player removal is handled by leave() in sim.ts.
  }
});
