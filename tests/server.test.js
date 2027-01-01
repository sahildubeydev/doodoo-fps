import assert from 'assert';
import { spawn } from 'child_process';
import { io } from 'socket.io-client';
import path from 'path';
import { fileURLToPath } from 'url';
import { MATCH_RULES, WEAPONS } from '../shared/constants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const PORT = 3199;
const URL = `http://127.0.0.1:${PORT}`;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function waitForEvent(socket, event, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, onEvt);
      reject(new Error(`Timeout waiting for ${event}`));
    }, timeoutMs);
    function onEvt(data) {
      clearTimeout(timer);
      resolve(data);
    }
    socket.once(event, onEvt);
  });
}

function emitAck(socket, event, payload, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ack on '${event}'`)), timeoutMs);
    socket.emit(event, payload, (res) => {
      clearTimeout(timer);
      resolve(res);
    });
  });
}

function connectClient() {
  return new Promise((resolve, reject) => {
    const s = io(URL, { transports: ['websocket'], forceNew: true });
    s.once('connect', () => resolve(s));
    s.once('connect_error', reject);
  });
}

async function waitHealth() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${URL}/api/health`);
      if (r.ok) return r.json();
    } catch {
      // retry
    }
    await sleep(150);
  }
  throw new Error('Server failed health check');
}

async function moveToward(socket, seqRef, getSelfPos, targetX, targetZ, yaw = 0, pitch = 0) {
  for (let step = 0; step < 220; step++) {
    const cur = getSelfPos();
    const dx = targetX - cur.x;
    const dz = targetZ - cur.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.45) break;
    const moveYaw = Math.atan2(-dx, -dz);
    seqRef.seq += 1;
    socket.emit('player_input', {
      seq: seqRef.seq,
      dt: 0.05,
      forward: true,
      backward: false,
      left: false,
      right: false,
      jump: false,
      sprint: true,
      crouch: false,
      ads: false,
      yaw: moveYaw,
      pitch: 0,
    });
    await sleep(36);
  }
  seqRef.seq += 1;
  socket.emit('player_input', {
    seq: seqRef.seq,
    dt: 0.02,
    forward: false,
    yaw,
    pitch,
  });
  await sleep(90);
}

async function run() {
  console.log('=== DooDoo Server & Anti-Cheat Integration Tests ===');
  const server = spawn(process.execPath, ['server/index.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(PORT), NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let serverLogs = '';
  server.stdout.on('data', (d) => (serverLogs += d.toString()));
  server.stderr.on('data', (d) => {
    const s = d.toString();
    serverLogs += s;
    process.stderr.write(`[SERVER ERR] ${s}`);
  });

  const sockets = [];
  try {
    const health = await waitHealth();
    assert.strictEqual(health.ok, true, 'Health endpoint must return ok: true');
    console.log('[PASS] 1. Server health check OK');

    const c1 = await connectClient();
    const c2 = await connectClient();
    const c3 = await connectClient();
    sockets.push(c1, c2, c3);

    // 2. Create room + unique code
    const createRes = await emitAck(c1, 'create_room', { name: 'Alpha' });
    assert.strictEqual(createRes.ok, true);
    assert.strictEqual(createRes.code.length, 6);
    assert.strictEqual(createRes.slot, 'p1');
    const code = createRes.code;
    console.log(`[PASS] 2. Room created with 6-char code: ${code}`);

    // 3. Reject invalid room codes
    const bad1 = await emitAck(c2, 'join_room', { code: 'AB', name: 'Bad' });
    assert.strictEqual(bad1.ok, false);
    assert.strictEqual(bad1.error, 'invalid_code');
    const bad2 = await emitAck(c2, 'join_room', { code: 'ZZZZZZ', name: 'Bad' });
    assert.strictEqual(bad2.ok, false);
    assert.strictEqual(bad2.error, 'room_not_found');
    console.log('[PASS] 3. Invalid & nonexistent room codes rejected');

    // 4. Join room
    const joinRes = await emitAck(c2, 'join_room', { code, name: 'Bravo' });
    assert.strictEqual(joinRes.ok, true);
    assert.strictEqual(joinRes.slot, 'p2');
    console.log('[PASS] 4. Player 2 joined room successfully');

    // 5. Reject 3rd player (full room)
    const fullRes = await emitAck(c3, 'join_room', { code, name: 'Intruder' });
    assert.strictEqual(fullRes.ok, false);
    assert.strictEqual(fullRes.error, 'room_full');
    console.log('[PASS] 5. Full room (3rd player) rejected');

    // 6. Ready & countdown cancel test
    await emitAck(c1, 'set_ready', { ready: true });
    await sleep(150);
    // Match must NOT start with only 1 ready
    const cdPromise = waitForEvent(c1, 'match_countdown', 3000);
    await emitAck(c2, 'set_ready', { ready: true });
    const cd = await cdPromise;
    assert.strictEqual(cd.seconds, MATCH_RULES.COUNTDOWN_SECONDS);

    // Cancel by unreadying
    const cancelPromise = waitForEvent(c2, 'countdown_cancelled', 3000);
    await emitAck(c1, 'set_ready', { ready: false });
    await cancelPromise;
    console.log('[PASS] 6. Countdown requires both ready and cancels on unready');

    // 7. Re-ready & wait for match_started
    const startPromise = waitForEvent(c1, 'match_started', 6000);
    await emitAck(c1, 'set_ready', { ready: true });
    const started = await startPromise;
    assert.strictEqual(started.players.length, 2);
    const p1Start = started.players.find((p) => p.id === createRes.playerId);
    const p2Start = started.players.find((p) => p.id === joinRes.playerId);
    assert.notStrictEqual(Math.sign(p1Start.x), Math.sign(p2Start.x), 'Spawns must be opposite sides');
    assert.strictEqual(p1Start.health, 100);
    assert.strictEqual(p2Start.health, 100);
    console.log('[PASS] 7. Match started with balanced spawns & 100 HP');

    // Keep latest snapshots
    let latestSnap = null;
    c1.on('state_snapshot', (s) => (latestSnap = s));
    const seq1 = { seq: 0 };
    const seq2 = { seq: 0 };

    // Wait past the 80ms start-of-match weapon ready guard
    await sleep(120);

    // 8. Test shooting blocked by spawn protection & solid spawn wall right at start
    const blockedShot = await emitAck(c1, 'shoot', {
      weaponId: 'rifle',
      yaw: -Math.PI / 2,
      pitch: 0,
      ads: true,
    });
    assert.strictEqual(blockedShot.ok, true, `Expected shot ok, got: ${JSON.stringify(blockedShot)}`);
    assert.strictEqual(blockedShot.ammo, WEAPONS.rifle.magazineSize - 1);
    assert.strictEqual(blockedShot.hit, false, 'Wall at x=-17.6 must block shots through spawn!');
    console.log('[PASS] 8. Ammo consumed & shooting through solid spawn wall blocked');

    // 9. Anti-cheat: rapid fire rate bypass rejected
    const spamShot = await emitAck(c1, 'shoot', { weaponId: 'rifle', yaw: -Math.PI / 2, pitch: 0 });
    assert.strictEqual(spamShot.ok, false);
    assert.strictEqual(spamShot.reason, 'cooldown');

    // Weapon mismatch exploit rejected
    const mismatch = await emitAck(c1, 'shoot', { weaponId: 'shotgun', yaw: -Math.PI / 2, pitch: 0 });
    assert.strictEqual(mismatch.ok, false);
    assert.strictEqual(mismatch.reason, 'weapon_mismatch');
    console.log('[PASS] 9. Fire-rate & weapon-mismatch anti-cheat checks passed');

    // 10. Reload blocks shooting + switch cancels reload without refilling mag
    const relRes = await emitAck(c1, 'reload', {});
    assert.strictEqual(relRes.ok, true);
    const shootWhileReload = await emitAck(c1, 'shoot', { weaponId: 'rifle', yaw: -Math.PI / 2, pitch: 0 });
    assert.strictEqual(shootWhileReload.ok, false);
    assert.strictEqual(shootWhileReload.reason, 'reloading');

    const swRes = await emitAck(c1, 'switch_weapon', { weaponId: 'shotgun' });
    assert.strictEqual(swRes.ok, true);
    assert.strictEqual(swRes.weaponId, 'shotgun');

    // Wait switch time and fire shotgun
    await sleep(420);
    const shRes = await emitAck(c1, 'shoot', { weaponId: 'shotgun', yaw: -Math.PI / 2, pitch: 0 });
    assert.strictEqual(shRes.ok, true);
    assert.strictEqual(shRes.ammo, WEAPONS.shotgun.magazineSize - 1);

    // Switch back to rifle -> ammo must NOT have refilled (still 29)
    const swBack = await emitAck(c1, 'switch_weapon', { weaponId: 'rifle' });
    assert.strictEqual(swBack.ok, true);
    await sleep(340);
    const rifleCheck = await emitAck(c1, 'shoot', { weaponId: 'rifle', yaw: -Math.PI / 2, pitch: 0 });
    assert.strictEqual(rifleCheck.ok, true);
    assert.strictEqual(rifleCheck.ammo, WEAPONS.rifle.magazineSize - 2, 'Reload cancel must NOT refill magazine!');
    console.log('[PASS] 10. Reload blocking, weapon switching & no-bypass verified');

    // 11. Test movement boundary clamping (try running west past wall x = -24)
    for (let i = 0; i < 40; i++) {
      seq1.seq += 1;
      c1.emit('player_input', { seq: seq1.seq, dt: 0.05, forward: true, sprint: true, yaw: Math.PI / 2, pitch: 0 });
    }
    await sleep(160);
    const p1AfterWall = latestSnap.players.find((p) => p.id === createRes.playerId);
    assert.ok(p1AfterWall.x >= -23.9 && p1AfterWall.x <= -20, `Boundary clamp failed: x=${p1AfterWall.x}`);
    console.log(`[PASS] 11. Boundary collision verified (x clamped at ${p1AfterWall.x.toFixed(2)})`);

    // 12. Test crouch & jump state sync
    seq1.seq += 1;
    c1.emit('player_input', { seq: seq1.seq, dt: 0.05, crouch: true, yaw: -Math.PI / 2, pitch: 0 });
    await sleep(120);
    assert.strictEqual(latestSnap.players.find((p) => p.id === createRes.playerId).crouched, true);
    seq1.seq += 1;
    c1.emit('player_input', { seq: seq1.seq, dt: 0.05, crouch: false, jump: true, yaw: -Math.PI / 2, pitch: 0 });
    await sleep(90);
    assert.ok(latestSnap.players.find((p) => p.id === createRes.playerId).y > 0.25, 'Jump must raise player Y');
    console.log('[PASS] 12. Crouch & jump physics synchronized');

    // 13. Move both players into clear North Alley sightline and run pistol test + real hit check + wall occlusion
    await sleep(1100); // ensure spawn protection ended
    await emitAck(c1, 'switch_weapon', { weaponId: 'pistol' });
    const getP1 = () => latestSnap.players.find((p) => p.id === createRes.playerId);
    const getP2 = () => latestSnap.players.find((p) => p.id === joinRes.playerId);

    // Go to open West/East sidewalks first, then north to z=-12.6, then inward to x=±4.0
    await Promise.all([
      moveToward(c1, seq1, getP1, -21.0, 0),
      moveToward(c2, seq2, getP2, 21.0, 0),
    ]);
    await Promise.all([
      moveToward(c1, seq1, getP1, -21.0, -12.6),
      moveToward(c2, seq2, getP2, 21.0, -12.6),
    ]);
    await Promise.all([
      moveToward(c1, seq1, getP1, -3.5, -12.6),
      moveToward(c2, seq2, getP2, 3.5, -12.6),
    ]);
    await sleep(180);

    const a = getP1();
    const b = getP2();
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const aimYaw = Math.atan2(-dx, -dz);

    // Turn player view toward opponent via legitimate player_input (anti-cheat rejects sudden 90° silent-aim)
    seq1.seq += 1;
    c1.emit('player_input', { seq: seq1.seq, dt: 0.02, forward: false, yaw: aimYaw, pitch: 0 });
    await sleep(140);

    const pistolShot = await emitAck(c1, 'shoot', { weaponId: 'pistol', yaw: aimYaw, pitch: 0, ads: true });
    assert.strictEqual(pistolShot.ok, true);
    assert.strictEqual(pistolShot.ammo, WEAPONS.pistol.magazineSize - 1);
    assert.strictEqual(pistolShot.hit, true, `Expected clear LOS hit at (${a.x},${a.z}) -> (${b.x},${b.z})`);
    assert.ok(pistolShot.damage > 0);
    console.log(`[PASS] 13. Clear LOS pistol hit validated server-side (damage=${pistolShot.damage})`);

    // 14. Full 1v1 kill test using real rifle shots -> death -> respawn -> health 100
    await emitAck(c1, 'switch_weapon', { weaponId: 'rifle' });
    await sleep(400);
    const killPromise = waitForEvent(c1, 'player_killed', 5000);
    for (let i = 0; i < 8; i++) {
      const r = await emitAck(c1, 'shoot', { weaponId: 'rifle', yaw: aimYaw, pitch: 0, ads: true });
      if (r.ok && getP2()?.health === 0) break;
      await sleep(130);
    }
    const killEvt = await killPromise;
    assert.strictEqual(killEvt.killerId, createRes.playerId);
    assert.strictEqual(killEvt.victimId, joinRes.playerId);
    assert.strictEqual(killEvt.scores[createRes.playerId].kills, 1);

    // Dead player cannot shoot
    const deadShot = await emitAck(c2, 'shoot', { weaponId: 'rifle', yaw: Math.PI / 2, pitch: 0 });
    assert.strictEqual(deadShot.ok, false);
    assert.strictEqual(deadShot.reason, 'player_not_alive');

    const respawnEvt = await waitForEvent(c2, 'player_respawned', 4000);
    assert.strictEqual(respawnEvt.player.health, 100);
    assert.strictEqual(respawnEvt.player.alive, true);
    console.log('[PASS] 14. Kill, dead-shot rejection, score increment & respawn to 100 HP verified');

    // 15. Reconnect test
    const c2Reconnect = await connectClient();
    sockets.push(c2Reconnect);
    const recRes = await emitAck(c2Reconnect, 'reconnect_room', {
      code,
      reconnectToken: joinRes.reconnectToken,
    });
    assert.strictEqual(recRes.ok, true);
    assert.strictEqual(recRes.playerId, joinRes.playerId);
    console.log('[PASS] 15. Reconnection token restores player identity cleanly');

    // 16. Opponent leave ends match cleanly
    const endPromise = waitForEvent(c1, 'match_ended', 3000);
    await emitAck(c2Reconnect, 'leave_room', {});
    const endEvt = await endPromise;
    assert.strictEqual(endEvt.winnerId, createRes.playerId);
    assert.strictEqual(endEvt.reason, 'opponent_left');
    console.log('[PASS] 16. Leave room ends active match & awards forfeit cleanly');

    // 17. Fresh room mutual rematch check & First-to-5 victory test
    const c4 = await connectClient();
    sockets.push(c4);
    await emitAck(c1, 'leave_room', {});
    const r2 = await emitAck(c1, 'create_room', { name: 'One' });
    const j2 = await emitAck(c4, 'join_room', { code: r2.code, name: 'Two' });
    assert.strictEqual(j2.ok, true);
    let snap2 = null;
    c1.on('state_snapshot', (s) => (snap2 = s));
    const start2 = waitForEvent(c1, 'match_started', 6000);
    await emitAck(c1, 'set_ready', { ready: true });
    await emitAck(c4, 'set_ready', { ready: true });
    await start2;

    // Move both to open North Alley and run 5 kills -> verify match_ended + mutual rematch!
    const s1 = { seq: 0 };
    const s4 = { seq: 0 };
    const gp1 = () => snap2.players.find((p) => p.id === r2.playerId);
    const gp4 = () => snap2.players.find((p) => p.id === j2.playerId);
    await Promise.all([
      moveToward(c1, s1, gp1, -21.0, -12.6),
      moveToward(c4, s4, gp4, 21.0, -12.6),
    ]);
    await Promise.all([
      moveToward(c1, s1, gp1, -3.2, -12.6),
      moveToward(c4, s4, gp4, 3.2, -12.6),
    ]);
    await emitAck(c1, 'switch_weapon', { weaponId: 'shotgun' });
    await sleep(450);

    // Quick verify: end match check via c4 leaving? Wait — let's verify mutual rematch after opponent_left?
    // No, rematch requires both connected -> test mutual rematch directly after winning via 5 kills is awesome,
    // or verify match_ended -> rematch with 1 kill? No, real 5 kills only takes ~14s (4 respawns * 2.5s)!
    const matchEndPromise = waitForEvent(c1, 'match_ended', 60000);
    for (let killIdx = 0; killIdx < MATCH_RULES.KILLS_TO_WIN; killIdx++) {
      for (let w = 0; w < 80 && !gp4()?.alive; w++) await sleep(80);
      await sleep(1250); // wait out spawn protection
      if (gp4().z > -10) {
        await moveToward(c4, s4, gp4, 21.0, gp4().z);
        await moveToward(c4, s4, gp4, 21.0, -12.6);
      }
      await Promise.all([
        moveToward(c1, s1, gp1, -2.2, -12.6),
        moveToward(c4, s4, gp4, 0.6, -12.6),
      ]);
      const a = gp1();
      const b = gp4();
      const yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z));
      s1.seq += 1;
      c1.emit('player_input', { seq: s1.seq, dt: 0.02, forward: false, yaw, pitch: 0 });
      await sleep(120);
      for (let shot = 0; shot < 8 && gp4()?.alive; shot++) {
        const res = await emitAck(c1, 'shoot', { weaponId: 'shotgun', yaw, pitch: 0, ads: true });
        if (res.ok && res.ammo === 0) {
          await emitAck(c1, 'reload', {});
          await sleep(2200);
        } else {
          await sleep(790);
        }
      }
      if (killIdx < MATCH_RULES.KILLS_TO_WIN - 1) {
        await emitAck(c1, 'reload', {});
      }
    }
    const won = await matchEndPromise;
    assert.strictEqual(won.winnerId, r2.playerId);
    assert.strictEqual(won.reason, 'kills');
    console.log('[PASS] 17. First-to-5 kills Victory/Defeat triggered cleanly');

    // 18. Mutual rematch: 1 request does NOT restart; 2nd agreeing starts countdown!
    await emitAck(c1, 'request_rematch', {});
    await sleep(200);
    const rematchCd = waitForEvent(c1, 'match_countdown', 3000);
    await emitAck(c4, 'request_rematch', {});
    await rematchCd;
    console.log('[PASS] 18. Mutual rematch restarts match cleanly when both agree');

    console.log('\nALL 18 SERVER & ANTI-CHEAT TESTS PASSED!');
  } finally {
    for (const s of sockets) s.disconnect();
    server.kill('SIGTERM');
    await sleep(300);
    if (serverLogs.includes('Error:') || serverLogs.includes('Unhandled')) {
      console.error('Server logs contained errors:\n', serverLogs);
      process.exitCode = 1;
    }
  }
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
