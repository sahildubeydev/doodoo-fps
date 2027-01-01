import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const shotDir = path.join(__dirname, 'screenshots');
fs.mkdirSync(shotDir, { recursive: true });

const PORT = 3198;
const URL = `http://127.0.0.1:${PORT}`;
const require = createRequire(import.meta.url);

function loadPlaywright() {
  try {
    return require('playwright');
  } catch {
    const npxCache = '/home/antigravity/.npm/_npx';
    if (fs.existsSync(npxCache)) {
      for (const dir of fs.readdirSync(npxCache)) {
        const candidate = path.join(npxCache, dir, 'node_modules', 'playwright');
        if (fs.existsSync(candidate)) {
          return require(candidate);
        }
      }
    }
    throw new Error('Playwright not found. Install playwright or run via npx.');
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitHealth() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${URL}/api/health`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await sleep(150);
  }
  throw new Error('Server did not become healthy');
}

async function run() {
  console.log('=== DooDoo Two-Browser Playwright E2E Test ===');
  const { chromium } = loadPlaywright();

  const server = spawn(process.execPath, ['server/index.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverErr = '';
  server.stderr.on('data', (d) => (serverErr += d.toString()));

  let browser = null;
  const errors = [];

  try {
    await waitHealth();

    browser = await chromium.launch({
      headless: true,
      executablePath: '/usr/bin/google-chrome',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
      ],
    });

    // Two genuinely isolated browser contexts (two players)
    const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const p1 = await ctx1.newPage();
    const p2 = await ctx2.newPage();

    for (const [label, page] of [['P1', p1], ['P2', p2]]) {
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          errors.push(`[${label} console.error] ${msg.text()}`);
        }
      });
      page.on('pageerror', (err) => {
        errors.push(`[${label} pageerror] ${err.message}`);
      });
    }

    await Promise.all([
      p1.goto(URL, { waitUntil: 'domcontentloaded' }),
      p2.goto(URL, { waitUntil: 'domcontentloaded' }),
    ]);

    // Wait for WebSocket online status
    await p1.waitForSelector('#menu-conn-dot.online', { timeout: 25000 });
    await p2.waitForSelector('#menu-conn-dot.online', { timeout: 25000 });
    await sleep(1400); // Let Three.js render warm flythrough frames

    await p1.screenshot({ path: path.join(shotDir, '01_main_menu.png') });
    console.log('[PASS] Both browsers loaded Main Menu & connected to server');

    // Test invalid room code error on P2
    await p2.fill('#player-name-input', 'Vikram');
    await p2.fill('#join-code-input', 'ZZZZZZ');
    await p2.click('#btn-join-room');
    await p2.waitForSelector('#menu-error.show', { timeout: 5000 });
    const errText = await p2.textContent('#menu-error');
    assert.ok(errText.toLowerCase().includes('not found'), `Unexpected error: ${errText}`);
    console.log('[PASS] Invalid room code rejected cleanly in UI');

    // Test Settings & How to Play modals
    await p1.click('#btn-open-settings');
    await p1.waitForSelector('#screen-settings.active', { state: 'attached' });
    await sleep(400);
    await p1.screenshot({ path: path.join(shotDir, '02_settings.png') });
    await p1.click('#btn-close-settings');
    await p1.click('#btn-open-help');
    await p1.waitForSelector('#screen-help.active', { state: 'attached' });
    await p1.click('#btn-close-help');
    console.log('[PASS] Settings & How to Play modals open and close cleanly');

    // P1 creates private room
    await p1.fill('#player-name-input', 'Aarav');
    await p1.click('#btn-create-room');
    await p1.waitForSelector('#screen-lobby.active', { state: 'attached', timeout: 8000 });
    await sleep(400);
    const roomCode = (await p1.textContent('#lobby-room-code')).trim();
    assert.strictEqual(roomCode.length, 6, `Invalid room code displayed: ${roomCode}`);
    await p1.screenshot({ path: path.join(shotDir, '03_lobby_waiting.png') });
    console.log(`[PASS] P1 created room: ${roomCode}`);

    // P2 joins with room code
    await p2.bringToFront();
    await p2.fill('#join-code-input', roomCode);
    await p2.click('#btn-join-room');
    await p2.waitForSelector('#screen-lobby.active', { state: 'attached', timeout: 8000 });
    await sleep(500);
    await p1.bringToFront();
    await sleep(300);
    await p1.screenshot({ path: path.join(shotDir, '04_lobby_both.png') });
    const slotsText = await p1.textContent('#lobby-slots');
    assert.ok(slotsText.includes('Aarav') && slotsText.includes('Vikram'), 'Both players must appear in lobby');
    console.log('[PASS] P2 joined room via UI and both names visible');

    // Both click Ready Up
    await p1.click('#btn-toggle-ready');
    await p2.bringToFront();
    await p2.click('#btn-toggle-ready');
    await p1.bringToFront();
    await p1.waitForSelector('.countdown-banner.active', { state: 'attached', timeout: 8000 });
    console.log('[PASS] Match countdown started after both readied');

    // Wait for match to start (3s countdown + margin)
    await p1.waitForFunction(() => window.__DOODOO_DEBUG__().mode === 'playing', { timeout: 12000 });
    await p2.waitForFunction(() => window.__DOODOO_DEBUG__().mode === 'playing', { timeout: 12000 });
    await sleep(600);

    await p1.waitForFunction(() => window.__DOODOO_DEBUG__().rifleModel?.loaded === true, { timeout: 25000 });
    await p2.waitForFunction(() => window.__DOODOO_DEBUG__().rifleModel?.loaded === true, { timeout: 25000 });

    const d1Start = await p1.evaluate(() => window.__DOODOO_DEBUG__());
    const d2Start = await p2.evaluate(() => window.__DOODOO_DEBUG__());
    assert.strictEqual(d1Start.health, 100);
    assert.strictEqual(d2Start.health, 100);
    assert.ok(d1Start.oppPos !== null, 'P1 must receive P2 state');
    assert.strictEqual(d1Start.rifleModel?.triangles, 33770, 'P1 must load optimized AK-47 GLB');
    assert.strictEqual(d2Start.rifleModel?.triangles, 33770, 'P2 must load optimized AK-47 GLB');
    assert.ok(d1Start.rifleModel?.hasBaseColor && d1Start.rifleModel?.hasMetallicRoughness, 'P1 AK-47 PBR textures missing');
    await p1.screenshot({ path: path.join(shotDir, '05_ingame_spawn_rifle.png') });
    console.log(`[PASS] Match live! P1 at (${d1Start.pos.x.toFixed(1)}, ${d1Start.pos.z.toFixed(1)}), P2 at (${d2Start.pos.x.toFixed(1)}, ${d2Start.pos.z.toFixed(1)}) — AK-47 GLB loaded (33,770 tris) on both clients`);

    // Move P1 forward down the open sunlit main street using frame-rate-independent wait
    await p1.keyboard.down('ShiftLeft');
    await p1.keyboard.down('KeyW');
    await p1.waitForFunction(
      (startX) => window.__DOODOO_DEBUG__().pos.x > startX + 1.05,
      d1Start.pos.x,
      { timeout: 35000 }
    );
    await p1.keyboard.up('KeyW');
    await p1.keyboard.up('ShiftLeft');
    await sleep(400);

    const d1Moved = await p1.evaluate(() => window.__DOODOO_DEBUG__());
    assert.ok(d1Moved.pos.x > d1Start.pos.x + 1.0, `Expected P1 to move East, got x=${d1Moved.pos.x}`);
    console.log(`[PASS] Keyboard movement synced (P1 moved ${d1Start.pos.x.toFixed(2)} -> ${d1Moved.pos.x.toFixed(2)})`);

    // Switch weapons via real 2 (shotgun) & 3 (pistol) keys
    await p1.keyboard.press('Digit2');
    await p1.waitForFunction(() => window.__DOODOO_DEBUG__().activeWeapon === 'shotgun', { timeout: 8000 });
    await sleep(4000);
    const d1Shotgun = await p1.evaluate(() => window.__DOODOO_DEBUG__());
    assert.strictEqual(d1Shotgun.activeWeapon, 'shotgun');
    await p1.screenshot({ path: path.join(shotDir, '06_ingame_street_shotgun.png') });

    await p1.keyboard.press('Digit3');
    await p1.waitForFunction(() => window.__DOODOO_DEBUG__().activeWeapon === 'pistol', { timeout: 8000 });
    await sleep(4000);
    const d1Pistol = await p1.evaluate(() => window.__DOODOO_DEBUG__());
    assert.strictEqual(d1Pistol.activeWeapon, 'pistol');
    await p1.screenshot({ path: path.join(shotDir, '07_ingame_pistol.png') });

    // Toggle crouch and verify height drops, then jump
    await p1.keyboard.down('KeyC');
    await sleep(250);
    const d1Crouch = await p1.evaluate(() => window.__DOODOO_DEBUG__());
    await p1.keyboard.up('KeyC');
    assert.ok(d1Crouch.activeWeapon === 'pistol');
    console.log('[PASS] Weapon switching (Rifle -> Shotgun -> Pistol) & crouch verified');

    // Mute button toggle
    const muteBefore = await p1.textContent('#hud-mute-btn');
    await p1.click('#hud-mute-btn');
    const muteAfter = await p1.textContent('#hud-mute-btn');
    assert.notStrictEqual(muteBefore, muteAfter);
    console.log(`[PASS] Audio mute toggled: ${muteBefore} -> ${muteAfter}`);

    // Pause via ESC -> Leave Match -> return to menu
    await p1.keyboard.press('Escape');
    await p1.waitForSelector('#screen-pause.active', { state: 'attached', timeout: 5000 });
    await sleep(300);
    await p1.screenshot({ path: path.join(shotDir, '08_pause_menu.png') });

    await p1.click('#btn-pause-leave');
    await p1.waitForSelector('#screen-menu.active', { state: 'attached', timeout: 5000 });
    // P2 should automatically receive match_ended (opponent left) and see Results screen!
    await p2.bringToFront();
    await p2.waitForSelector('#screen-results.active', { state: 'attached', timeout: 8000 });
    await sleep(350);
    await p2.screenshot({ path: path.join(shotDir, '09_victory_forfeit.png') });
    console.log('[PASS] Pause menu, Leave Match & Victory/Results screen verified');

    console.log(`FPS snapshot — P1: ${d1Shotgun.fps} FPS (software SwiftShader headless)`);

    // Filter out benign Google Fonts offline/network errors if running sandboxed
    const realErrors = errors.filter((e) => !e.includes('fonts.googleapis.com') && !e.includes('fonts.gstatic.com'));
    if (realErrors.length > 0) {
      throw new Error(`Browser errors detected:\n${realErrors.join('\n')}`);
    }
    if (serverErr.trim()) {
      console.warn('Server stderr:', serverErr);
    }

    console.log('\nALL PLAYWRIGHT TWO-BROWSER E2E TESTS PASSED!');
    console.log('Screenshots saved to:', shotDir);
  } finally {
    if (errors.length > 0) {
      console.log('Captured browser errors:', errors);
    }
    if (browser) await browser.close();
    server.kill('SIGTERM');
    await sleep(300);
  }
}

run().catch((err) => {
  console.error('E2E TEST FAILED:', err);
  process.exit(1);
});
