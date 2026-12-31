# PYROSPINOZINO: CONTAINMENT BREACH

Browser-based asymmetrical horror PvP. Three.js constructs the voxel environment and creatures procedurally; Node.js, Express and Socket.io coordinate multiplayer rooms and round rules.

This is an original prototype inspired by the broad asymmetrical-horror format. It uses no Roblox / THE BLEAK assets or third-party character models. Damage and elimination feedback use yellow mustard particles only.

## Included

- 2–10 real players per room; no bots. A round requires at least two connected players.
- Public room browser, private six-character room code, host-controlled 3D lobby.
- Randomly selected Pyrospinozino and survivor team.
- Procedural two-floor voxel research facility, stairs, maintenance ramp, shallow flooded labs, generator, terminal and containment gate.
- First-person WASD movement, sprint/stamina, crouch, slide, double jump, flashlight battery, .38 revolver, reload, 10-second stun, mustard particles and jumpscare.
- 300-second round. Normal eliminations add 30 seconds; completed objectives remove 30 seconds. At 60 seconds, enraged mode changes both values to 10 seconds.
- Customizable survivor suit colors, helmet, outfit layer and accessories.
- PC and mobile controls, touch-look, text chat, procedural sound effects, scoreboard and graphics/audio settings.

## Run locally

Requires Node.js 20+ (Node 22 recommended) and a WebGL-capable browser.

```bash
npm install
npm run dev
```

Open the Vite URL (normally http://localhost:5173). Vite proxies Socket.io traffic to the Node server on port 3000.

Production-like local run:

```bash
npm run build
npm start
```

Open http://localhost:3000. Run server rules tests with `npm test`; `npm run check` runs syntax checks and tests.

## Deploy to Render (Web Service)

This repository is configured as one **Node Web Service** (not a Static Site), because it serves the Vite-built client and keeps the Socket.io server running in the same process.

1. In Render choose **New → Web Service** and connect this repository (branch `main`).
2. Runtime: `Node`; Region: `Frankfurt`; Plan: `Free` for testing.
3. Build command: `npm install && npm run build`. This runs `vite build --config vite.config.js`.
4. Start command: `npm start`. The Express server binds to `0.0.0.0` and uses Render's `PORT`.
5. Health check path: `/healthz`; environment variable: `NODE_ENV=production`.
6. Automatic deploys from `main` are enabled. No API key or database is required.
7. Keep this prototype on **one Web Service instance**. Room state is in-memory; multiple instances would not share rooms. A scaled release should add Redis and a Socket.io adapter.

`vite` is a runtime dependency intentionally so the Vite build remains available when the Render build environment sets `NODE_ENV=production` and npm would otherwise omit `devDependencies`.

Health check: `/healthz`.

## Controls

| Action | PC | Mobile |
|---|---|---|
| Move | WASD | Left joystick |
| Look | Mouse | Drag right side of scene |
| Sprint | Shift | Push joystick fully forward |
| Jump / double jump | Space twice | Jump button |
| Crouch / slide | Ctrl or C | Crouch button |
| Interact | E | Interact button |
| Flashlight | F | — |
| Reload .38 | R | — |
| Fire / claw attack | Left mouse | Fire / attack button |
| Chat | T | On-screen Chat |

## Project layout

```text
client/
  index.html
  src/main.js       Three.js loop, input, HUD, socket client and sound
  src/world.js      Procedural voxel map, survivor and Pyrospinozino models
  src/style.css     Menus, HUD, mobile controls and jumpscare
server/
  index.js          Express static host, health endpoint and Socket.io
  game.js           In-memory room manager and authoritative rules
  game.test.js      Node built-in tests for rooms, objectives, capacity and combat
package.json        start / build / dev / test / check scripts
vite.config.js      Vite client build and WebSocket proxy
render.yaml         Render Blueprint
.github/workflows   GitHub Actions build checks
```

## Prototype boundaries

The server enforces room capacity, min/max player count, host start permission, mission proximity, one-time mission completion, ammo, firing cooldown, reload duration, monster stun duration, attack cooldown/range and timer bonuses. Client movement is predicted locally and checked against a movement-rate limit by the server.

This is a playable prototype, not a fully hardened competitive release. It does not yet include account authentication, server-side physics, lag compensation, full hitbox occlusion or anti-cheat telemetry. Rooms reset when the service restarts.

## Extra features

Flashlight battery/recharge, synthesized footsteps and combat sounds, team text chat, public room discovery, player scoreboard, mustard impact particles, enraged-state HUD, Render health check and GitHub Actions build workflow.
