# DooDoo — 1v1 3D Multiplayer FPS

**DooDoo** is a browser-based, server-authoritative 3D multiplayer first-person shooter built with **Three.js**, **Node.js**, **Socket.io**, and **Vite**, set in a compact Indian neighborhood inspired by **Gurugram (GGM), Haryana**.

Two players compete in private 6-character rooms — **first to 5 kills wins** — featuring three animated weapons, accurate shared-source-of-truth collision and line-of-sight raycasting, anti-cheat server validation, procedural PBR-style textures, synthesized Web Audio sound effects with ambient city soundscape, and a crisp competitive HUD.

---

## Key Features

- **1v1 Private Rooms**: Unique 6-character room codes, copy-to-clipboard button, ready-check lobby, countdown cancellation, live reconnection tokens (25s grace window), room expiration cleanup, and mutual rematch voting.
- **Server-Authoritative Multiplayer**: 30 Hz authoritative simulation tick with client-side prediction/reconciliation, remote player interpolation, server-side raycast hit detection, wall occlusion blocking, per-weapon fire-rate enforcement, reload cancellation safety, and anti-cheat checks (never trusts client-reported damage, ammo, or kills).
- **GGM (Gurugram) Arena**: Compact 48m × 40m balanced 3-lane neighborhood:
  - Main Street with weathered asphalt, dashed lines, zebra crossings, yellow/black painted kerbs, parked hatchbacks/sedans (`HR 26` plates), iconic yellow-green CNG auto-rickshaws (`HR 55` plates), concrete jersey barrier, and Raju Chai & Paratha kiosk.
  - North Market Alley with shuttered storefronts (`SHARMA GENERAL STORE`, `GGM AUTO & TYRES`), striped awnings, scooters, dustbins, and roadside fruit carts.
  - South Residential Lane with builder floors, balconies, AC units, Sintex rooftop water tanks, bougainvillea planters, and swaying neem trees.
  - Overhead electric poles, sagging cables, green DLF Cyber Hub / Sector 29 highway signposts, and surrounding Gurugram skyline backdrop.
- **3 Functional Weapons**:
  - **1 — AK-GGM Rifle**: Fully automatic, 30 rounds, medium-long range, balanced recoil, reflex sight.
  - **2 — Sector-12 Pump Shotgun**: Pump-action, 6 shells, 8 pellets per shot, close-range burst damage, strong recoil & animated pump rack.
  - **3 — CYBER-9 Pistol**: Semi-automatic, 12 rounds, high accuracy & headshot multiplier, crisp animated slide.
- **Animated Characters & Effects**: Two distinct low-poly 3rd-person opponent outfits (Saffron/Navy vs Teal/Charcoal) with walk, sprint, jump, crouch, aim pitch, muzzle flash, hit flash, death fall, and spawn-protection shield ring; pooled bullet tracers, surface-aware spark/dust particles, and ejected brass casings.
- **Procedural Web Audio Engine**: Distinct weapon shots (distance-attenuated for opponents), reloads, weapon switch, impacts, hitmarkers (headshot double-chime), footsteps, jump/landing, damage, kill/death/respawn cues, countdown, victory/defeat fanfares, UI ticks, and subtle Gurugram street ambience (breeze, traffic hum, distant birds & double-horn) with independent volume sliders & mute.
- **Customizable UI & Settings**: Mouse sensitivity, Master/Weapons/Environment/Movement/UI volume sliders, Graphics & Shadow quality presets, FPS toggle, and Crosshair style/color/size options persisted in `localStorage`.

---

## Controls

| Input | Action |
|---|---|
| `W A S D` | Move |
| `Mouse` | Look & aim (Pointer Lock) |
| `Left Click` | Shoot |
| `Right Click` | Aim down sights (ADS) |
| `Space` | Jump |
| `Shift` | Sprint |
| `C` | Crouch (hold) |
| `R` | Reload |
| `1` / `2` / `3` | Rifle / Shotgun / Pistol |
| `ESC` | Pause / Resume (releases Pointer Lock) |

---

## Project Structure

```text
doodoo/
├── shared/                # Single source of truth for client & server
│   ├── constants.js       # Weapon stats, physics, match rules, math helpers
│   ├── mapData.js         # GGM arena buildings, walls, vehicles, props, spawns
│   └── collision.js       # Movement step, AABB collision, ray-AABB & LOS hit tests
├── server/
│   ├── index.js           # Express + Socket.io server & production static hosting
│   ├── rooms/
│   │   └── RoomManager.js # 6-char room codes, reconnect tokens, expiry cleanup
│   ├── game/
│   │   ├── PlayerState.js # Authoritative player state, ammo, weapon cooldowns
│   │   └── GameSimulation.js # 30Hz tick, hit validation, respawn, win & rematch
│   └── networking/
│       └── SocketHandler.js  # Sanitized Socket.io event handlers
├── client/
│   ├── index.html
│   ├── public/favicon.svg
│   └── src/
│       ├── main.js
│       ├── styles/main.css
│       ├── game/          # Game, Scene, Camera, Controls, Physics, Map, Textures, Weapons, Player, Audio, Effects
│       ├── multiplayer/SocketClient.js
│       └── ui/            # UIManager, MainMenu, Lobby, HUD, Settings, Results
├── scripts/dev.js         # Launches backend + Vite dev server concurrently
├── tests/
│   ├── server.test.js     # Automated Socket.io multiplayer & anti-cheat suite
│   └── e2e.playwright.js  # Real two-browser-context Playwright E2E test
├── vite.config.js
└── package.json
```

---

## Local Development

**Requirements**: Node.js `>= 20` and npm.

```bash
cd doodoo
npm install
npm run dev
```

- Frontend (Vite dev server with hot reload): `http://localhost:5173` (proxies `/socket.io` and `/api` to port `3001`).
- Backend (Node + Socket.io): `http://localhost:3001`.
- Open **two browser tabs or two separate browser windows/profiles** to play a local 1v1 match!

### Production Build & Local Production Run

```bash
npm run build
PORT=3000 npm start
```

Health check endpoint: `GET http://localhost:3000/api/health`

---

## Testing

### 1. Server & Anti-Cheat Integration Tests

```bash
npm run test:server
```

Verifies room creation, invalid/full room rejection, ready/countdown cancellation, spawn balance, wall occlusion blocking, fire-rate & weapon-mismatch anti-cheat, reload blocking & cancel safety, boundary clamping, crouch/jump sync, hit detection, death/respawn to 100 HP, reconnection tokens, and opponent-leave handling.

### 2. Two-Browser Playwright E2E Test

```bash
npm run test:e2e
```

Spawns the production server, launches two isolated Chrome contexts, verifies live WebGL rendering, invalid room code UI error, modals, room creation & joining, countdown, keyboard movement, weapon switching, mute toggle, pause menu, leave-match forfeit victory screen, console error absence, and captures screenshots under `tests/screenshots/`.

### 3. Full CI Check

```bash
npm test
```

Runs both `npm run test:waypoints` (42-node AI pathfinding collision check) and `npm run test:server` (18 server & anti-cheat checks).

---

## Automatic CI/CD Deployment (GitHub Actions → Render & Vercel)

Every `git push` to `main` automatically runs [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) with concurrency cancellation:

1. **`test`:** Installs dependencies (`npm ci`), runs `npm test` (waypoint validation + server regression suite), and verifies `npm run build`. Blocks both deploys if any check fails.
2. **`deploy-backend`:** Triggers a Render deploy for the exact commit SHA via the Render REST API, polls until `live`, and confirms `https://doodoo-fps-server.onrender.com/health` returns HTTP `200` with matching `commit`.
3. **`deploy-frontend`:** Pulls production settings, builds, and deploys prebuilt assets to `https://doodoo-fps.vercel.app`, then verifies HTTP `200`.

Required GitHub Actions repository secrets (never committed to Git): `RENDER_API_KEY`, `RENDER_SERVICE_ID`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`. You can also trigger a redeploy manually from GitHub → **Actions** → **Test & Deploy DooDoo** → **Run workflow**.

---

## Linux VPS Deployment Guide (Ubuntu 22.04 / 24.04)

### 1. Install System Packages & Node.js 22

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git nginx certbot python3-certbot-nginx ufw
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pm2
node -v && npm -v
```

### 2. Deploy Project & Build Production Bundle

```bash
sudo mkdir -p /var/www/doodoo
sudo chown -R $USER:$USER /var/www/doodoo
# Copy or git clone your repo into /var/www/doodoo
cd /var/www/doodoo
npm ci
npm run build
```

### 3. Configure Environment Variables

Optional `.env` / PM2 ecosystem file (`ecosystem.config.cjs`):

```js
module.exports = {
  apps: [
    {
      name: 'doodoo-fps',
      script: 'server/index.js',
      cwd: '/var/www/doodoo',
      instances: 1, // Single process required for in-memory Socket.io rooms
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        HOST: '127.0.0.1',
        CORS_ORIGINS: 'https://doodoo.yourdomain.com',
      },
    },
  ],
};
```

> **Note**: Keep `instances: 1` unless you add a Redis adapter + sticky sessions, because room state lives in server memory for ultra-low latency.

### 4. Start with PM2 & Enable Startup on Boot

```bash
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
# Run the sudo command printed by pm2 startup
pm2 status
curl http://127.0.0.1:3000/api/health
```

### 5. Configure Domain DNS

Add an **A Record** pointing `doodoo.yourdomain.com` (or `@`) to your VPS public IPv4 address. Wait for propagation before running Certbot.

### 6. Configure Nginx Reverse Proxy (with WebSocket Support)

Create `/etc/nginx/sites-available/doodoo`:

```nginx
server {
    listen 80;
    server_name doodoo.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;

        # Required for Socket.io WebSockets
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_read_timeout 86400;
        proxy_send_timeout 86400;
    }
}
```

Enable and reload Nginx:

```bash
sudo ln -s /etc/nginx/sites-available/doodoo /etc/nginx/sites-enabled/doodoo
sudo nginx -t
sudo systemctl reload nginx
```

### 7. Enable HTTPS with Let's Encrypt

```bash
sudo certbot --nginx -d doodoo.yourdomain.com
# Verify automatic renewal
sudo certbot renew --dry-run
```

Certbot automatically configures HTTPS (`443`), redirects HTTP → HTTPS, and enables secure WebSockets (`wss://`).

### 8. Configure Firewall (UFW)

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
sudo ufw status
```

Port `3000` stays bound to `127.0.0.1` and is never exposed directly to the public internet.

### 9. Updating & Restarting

```bash
cd /var/www/doodoo
git pull
npm ci
npm run build
pm2 restart doodoo-fps
pm2 logs doodoo-fps --lines 50
```

---

## Asset Attribution

All 3D geometry (Gurugram buildings, vehicles, auto-rickshaws, scooters, crates, poles, neem trees, weapons, character models), procedural PBR canvas textures, signage graphics, SVG favicon, and Web Audio sound effects are **100% originally authored and procedurally generated inside this codebase**. No copyrighted external models or audio files are required. Typography uses Google Fonts (`Space Grotesk`, `Inter`, `JetBrains Mono`) with system fallbacks.

---

## Known Limitations

- In-memory room storage means restarting the Node process resets active lobbies (keep `instances: 1` or add `@socket.io/redis-adapter` if scaling horizontally).
- Procedural Web Audio works in all modern desktop browsers (Chrome/Edge/Firefox) after the first user click/keypress; audio quality is tuned for crisp competitive feedback rather than recorded foley samples.
- Designed primarily for desktop keyboard + mouse (Pointer Lock); mobile touch controls are not included.
- Headless software rendering (SwiftShader) reports lower FPS than GPU-accelerated desktop Chrome/Edge, which easily hits 60–120+ FPS on standard laptops.
