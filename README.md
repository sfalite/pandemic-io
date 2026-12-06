# Arena Multiplayer — modd.io SDK

A first playable 2D top-down multiplayer arena prototype built with the current modd.io SDK.

## Features

- Top-down arena with a bounded world
- WASD and arrow-key movement
- Camera follows the local player
- Other players are rendered from the synchronized simulation state
- Keyboard/touch movement is handled through `@moddio/client/browser` controls
- Deterministic movement in `sim.ts`

## Requirements

- Node.js 22 or later
- npm
- A modd.io account for publishing

## Run locally

```bash
npm install
npm run dev
```

Open the development page in two browser tabs/windows to test two players. The SDK docs describe using `?player=a` and `?player=b` for separate player identities.

## Test determinism and game rules

```bash
npm run test
```

If the extra JavaScript engines are not installed yet, run this once:

```bash
npx moddio engines
```

Then run `npm run test` again.

## Browser play test

```bash
npm run play
```

## Publish

```bash
npx moddio login --site https://www.modd.io
npx moddio publish
```

Use `npx moddio publish --public` only when you want the game to be playable by anyone with the link and the version passes modd.io review.

## Project files

- `moddio.json` — game metadata
- `sim.ts` — deterministic multiplayer rules and movement
- `server.ts` — optional server-only hooks
- `client/index.html` — game page
- `client/main.ts` — canvas renderer and input
- `client/style.css` — HUD and page styling

This is the initial movement/multiplayer prototype. Combat, teams, zombies, survivors, map obstacles, and menus are not implemented yet.
