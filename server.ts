import { defineServer } from "@moddio/server";

export default defineServer({
  async join(_player, _room) {
    // The modd.io room remains the authority for every player and civilian.
    // Legacy player bookkeeping is handled in sim.ts so that reconnects and
    // disconnects cannot leave a second, divergent copy of the game state.
  },

  async leave(_player, _room) {
    // Player and owned-state cleanup is performed deterministically by sim.ts.
  }
});
