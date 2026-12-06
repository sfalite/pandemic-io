import { defineSim } from "@moddio/sim";

const WORLD_WIDTH = 2400;
const WORLD_HEIGHT = 1600;
const PLAYER_SPEED = 5;

export default defineSim({
  name: "arena-multiplayer",
  version: "1",
  tickRate: 20,
  maxPlayers: 16,
  input: {
    move: ["i8", "i8"]
  },

  init() {
    return {
      players: {} as Record<string, {
        id: string;
        name: string;
        x: number;
        y: number;
        move: [number, number];
        color: number;
      }>
    };
  },

  join(state, id, ctx, info) {
    const color = ctx.int(8);
    state.players[id] = {
      id,
      name: info.name || "Player",
      x: 200 + ctx.int(WORLD_WIDTH - 400),
      y: 200 + ctx.int(WORLD_HEIGHT - 400),
      move: [0, 0],
      color
    };
  },

  leave(state, id) {
    delete state.players[id];
  },

  onInput(state, id, input) {
    const player = state.players[id];
    if (!player) return;

    player.move = [
      Math.max(-1, Math.min(1, input.move[0] / 127)),
      Math.max(-1, Math.min(1, input.move[1] / 127))
    ];
  },

  step(state) {
    for (const id of Object.keys(state.players).sort()) {
      const player = state.players[id];
      let dx = player.move[0];
      let dy = player.move[1];

      // Keep diagonal movement at the same speed as horizontal/vertical movement.
      const length = Math.sqrt(dx * dx + dy * dy);
      if (length > 1) {
        dx /= length;
        dy /= length;
      }

      player.x = Math.max(24, Math.min(WORLD_WIDTH - 24, player.x + dx * PLAYER_SPEED));
      player.y = Math.max(24, Math.min(WORLD_HEIGHT - 24, player.y + dy * PLAYER_SPEED));
    }
  }
});
