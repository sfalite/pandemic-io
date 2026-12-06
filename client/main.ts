import { playInWorker, canvas2d, controls, mergeSelf } from "@moddio/client/browser";

type Player = {
  id: string;
  name: string;
  x: number;
  y: number;
  move: [number, number];
  color: number;
};

type GameState = {
  players: Record<string, Player>;
};

const WORLD_WIDTH = 2400;
const WORLD_HEIGHT = 1600;
const PLAYER_RADIUS = 18;
const COLORS = [
  "#61e6b2",
  "#70a7ff",
  "#ffbd69",
  "#ff718b",
  "#c49bff",
  "#f5e66b",
  "#6de0e8",
  "#ff9666"
];

const canvas = document.querySelector<HTMLCanvasElement>("#game-canvas");
const status = document.querySelector<HTMLDivElement>("#status");
const playerCount = document.querySelector<HTMLDivElement>("#player-count");

if (!canvas || !status || !playerCount) {
  throw new Error("Game page is missing a required UI element.");
}

const view = canvas2d(canvas);
const keys = controls(canvas);

const game = await playInWorker({
  input: () => {
    const move = keys.move();
    return {
      move: [
        Math.round(move[0] * 127),
        Math.round(move[1] * 127)
      ]
    };
  }
});

status.textContent = "Connected — move with WASD or arrow keys";

game.onFrame(({ state, self }) => {
  const current = state as GameState;
  const merged = mergeSelf(current, self, "players", game.player) as GameState;
  const players = merged?.players ?? {};
  const me = players[game.player];

  const ctx = view.begin("#17251f");
  const width = view.width;
  const height = view.height;

  if (!me) {
    playerCount.textContent = `Players: ${Object.keys(players).length}`;
    return;
  }

  // Camera follows the local player while remaining inside the world bounds.
  const cameraX = Math.max(width / 2, Math.min(WORLD_WIDTH - width / 2, me.x));
  const cameraY = Math.max(height / 2, Math.min(WORLD_HEIGHT - height / 2, me.y));
  const ox = width / 2 - cameraX;
  const oy = height / 2 - cameraY;

  ctx.save();
  ctx.translate(ox, oy);

  // Arena floor.
  ctx.fillStyle = "#20382c";
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  // Subtle grid to make movement and the camera easier to read.
  ctx.strokeStyle = "#ffffff0b";
  ctx.lineWidth = 1;
  const grid = 80;
  for (let x = 0; x <= WORLD_WIDTH; x += grid) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, WORLD_HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y <= WORLD_HEIGHT; y += grid) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD_WIDTH, y);
    ctx.stroke();
  }

  // World boundary.
  ctx.strokeStyle = "#72e5b5";
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, WORLD_WIDTH - 8, WORLD_HEIGHT - 8);

  for (const id of Object.keys(players).sort()) {
    const player = players[id];
    const color = COLORS[player.color] ?? COLORS[0];

    // Shadow.
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 5, PLAYER_RADIUS + 2, PLAYER_RADIUS - 2, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#0005";
    ctx.fill();

    // Player body.
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();

    if (id === game.player) {
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
    } else {
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#0b1714";
      ctx.stroke();
    }

    // Player label.
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = "#08110e";
    ctx.fillText(player.name || "Player", player.x + 1, player.y - PLAYER_RADIUS - 7 + 1);
    ctx.fillStyle = "#f3fff9";
    ctx.fillText(player.name || "Player", player.x, player.y - PLAYER_RADIUS - 7);
  }

  ctx.restore();
  playerCount.textContent = `Players: ${Object.keys(players).length}`;
});
