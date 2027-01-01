import {
  MATCH_RULES,
  MATCH_STATES,
  NETWORK_CONFIG,
  PHYSICS,
  WEAPONS,
  clamp,
  normalizeAngle,
  computePelletDirections,
  computeWeaponDamage,
} from '../../shared/constants.js';
import { stepPlayerMovement, raycastShot } from '../../shared/collision.js';
import { SPAWN_POINTS } from '../../shared/mapData.js';

export class GameSimulation {
  constructor(room, emitFn) {
    this.room = room;
    this.emit = emitFn; // (eventName, payload, targetSocketId?) => void
    this.state = MATCH_STATES.WAITING;
    this.countdownEndsAt = 0;
    this.countdownLastSec = 0;
    this.matchStartedAt = 0;
    this.matchEndedAt = 0;
    this.winnerId = null;
    this.endReason = null;
    this.tickNumber = 0;
    this.matchNumber = 0;
    this.lastBroadcastAt = 0;
    this.tickTimer = null;
    this.lastTickAt = Date.now();
    this.botController = null;
  }

  attachBotController(controller) {
    this.botController = controller;
  }

  startLoop() {
    if (this.tickTimer) return;
    const intervalMs = Math.round(1000 / NETWORK_CONFIG.SERVER_TICK_RATE);
    this.lastTickAt = Date.now();
    this.tickTimer = setInterval(() => this.tick(), intervalMs);
  }

  stopLoop() {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  getPlayers() {
    return Array.from(this.room.players.values());
  }

  getOpponent(playerId) {
    for (const p of this.room.players.values()) {
      if (p.id !== playerId) return p;
    }
    return null;
  }

  pickSpawn(slot, opponent) {
    const candidates = SPAWN_POINTS[slot] || SPAWN_POINTS.p1;
    if (!opponent || !opponent.alive) {
      return candidates[0];
    }
    // Prefer primary spawn unless opponent is camping close to it (< 9m)
    const primary = candidates[0];
    const distPrimary = Math.hypot(primary.x - opponent.x, primary.z - opponent.z);
    if (distPrimary >= 9.0) return primary;

    let best = primary;
    let bestDist = distPrimary;
    for (let i = 1; i < candidates.length; i++) {
      const c = candidates[i];
      const d = Math.hypot(c.x - opponent.x, c.z - opponent.z);
      if (d > bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  }

  maybeStartCountdown() {
    if (this.state !== MATCH_STATES.WAITING) return;
    const players = this.getPlayers();
    if (players.length !== MATCH_RULES.MAX_PLAYERS) return;
    if (!players.every((p) => p.connected && p.ready)) return;

    const now = Date.now();
    this.matchNumber += 1;
    this.state = MATCH_STATES.COUNTDOWN;
    this.winnerId = null;
    this.endReason = null;
    this.countdownEndsAt = now + MATCH_RULES.COUNTDOWN_SECONDS * 1000;
    this.countdownLastSec = MATCH_RULES.COUNTDOWN_SECONDS;

    // Place both players at balanced spawns before countdown
    for (const p of players) {
      const spawn = SPAWN_POINTS[p.slot][0];
      p.resetForNewMatch(spawn);
    }

    this.emit('match_countdown', {
      seconds: MATCH_RULES.COUNTDOWN_SECONDS,
      matchNumber: this.matchNumber,
      players: players.map((p) => p.toPublicState(now)),
    });
    this.emit('lobby_update', this.room.toLobbyState());
  }

  abortCountdown() {
    if (this.state !== MATCH_STATES.COUNTDOWN) return;
    this.state = MATCH_STATES.WAITING;
    this.countdownEndsAt = 0;
    this.emit('countdown_cancelled', { reason: 'Player unready or disconnected' });
    this.emit('lobby_update', this.room.toLobbyState());
  }

  startMatch(now = Date.now()) {
    this.state = MATCH_STATES.PLAYING;
    this.matchStartedAt = now;
    this.matchEndedAt = 0;
    this.winnerId = null;
    this.endReason = null;
    for (const p of this.getPlayers()) {
      p.spawnProtectedUntil = now + MATCH_RULES.SPAWN_PROTECTION_MS;
      p.nextFireAt = now + 80;
    }
    this.emit('match_started', {
      matchNumber: this.matchNumber,
      startedAt: now,
      killsToWin: MATCH_RULES.KILLS_TO_WIN,
      players: this.getPlayers().map((p) => p.toPublicState(now)),
    });
  }

  endMatch(winnerId, reason, now = Date.now()) {
    if (this.state === MATCH_STATES.ENDED) return;
    this.state = MATCH_STATES.ENDED;
    this.matchEndedAt = now;
    this.winnerId = winnerId;
    this.endReason = reason;
    const players = this.getPlayers();
    for (const p of players) {
      p.rematchRequested = false;
      p.ready = false;
    }
    this.emit('match_ended', {
      winnerId,
      reason,
      durationMs: this.matchStartedAt ? Math.max(0, now - this.matchStartedAt) : 0,
      results: players.map((p) => p.toResultStats()),
      players: players.map((p) => p.toPublicState(now)),
    });
  }

  queueInput(player, input) {
    if (!input || typeof input !== 'object') return;
    if (!player.alive || !player.connected) return;
    if (this.state !== MATCH_STATES.PLAYING && this.state !== MATCH_STATES.COUNTDOWN) return;

    const seq = Number.isInteger(input.seq) ? input.seq : player.lastInputSeq + 1;
    if (seq <= player.lastInputSeq) return;

    // Limit queue size to avoid memory/speedhack flooding
    if (player.pendingInputs.length > 20) {
      player.pendingInputs.shift();
    }

    const sanitized = {
      seq,
      dt: clamp(Number(input.dt) || (1 / 60), 0.001, NETWORK_CONFIG.MAX_INPUT_DT),
      forward: !!input.forward,
      backward: !!input.backward,
      left: !!input.left,
      right: !!input.right,
      jump: !!input.jump,
      sprint: !!input.sprint,
      crouch: !!input.crouch,
      ads: !!input.ads,
      yaw: Number.isFinite(input.yaw) ? normalizeAngle(Number(input.yaw)) : player.yaw,
      pitch: Number.isFinite(input.pitch) ? clamp(Number(input.pitch), PHYSICS.MIN_PITCH, PHYSICS.MAX_PITCH) : player.pitch,
    };

    if (this.state === MATCH_STATES.COUNTDOWN) {
      // Allow looking around during countdown, lock movement!
      sanitized.forward = false;
      sanitized.backward = false;
      sanitized.left = false;
      sanitized.right = false;
      sanitized.jump = false;
      sanitized.sprint = false;
    }

    player.pendingInputs.push(sanitized);
  }

  processPlayerInputs(player, now) {
    if (!player.pendingInputs.length) return;
    let totalDt = 0;
    const maxBatchDt = 0.25; // Anti-speedhack cap per server tick

    while (player.pendingInputs.length > 0 && totalDt < maxBatchDt) {
      const inp = player.pendingInputs.shift();
      const dt = Math.min(inp.dt, maxBatchDt - totalDt);
      totalDt += dt;

      player.yaw = inp.yaw;
      player.pitch = inp.pitch;
      player.ads = inp.ads;
      player.lastInputSeq = inp.seq;

      const moved = stepPlayerMovement(player, inp, dt);
      player.x = moved.x;
      player.y = moved.y;
      player.z = moved.z;
      player.vx = moved.vx;
      player.vy = moved.vy;
      player.vz = moved.vz;
      player.grounded = moved.grounded;
      player.crouched = moved.crouched;
      player.sprinting = moved.sprinting;
      player.eyeHeight = moved.eyeHeight;
      player.lastProcessedAt = now;
    }
  }

  handleShoot(player, payload) {
    const now = Date.now();
    if (this.state !== MATCH_STATES.PLAYING) return { ok: false, reason: 'match_not_playing' };
    if (!player.alive || !player.connected) return { ok: false, reason: 'player_not_alive' };

    // Finish reload strictly if timer has passed
    const timerEvent = player.updateWeaponTimers(now);
    if (timerEvent?.completedReload) {
      this.emit('reload_complete', {
        playerId: player.id,
        weaponId: timerEvent.completedReload,
        ammo: player.ammo[timerEvent.completedReload],
      });
    }

    if (player.reloading) return { ok: false, reason: 'reloading' };
    if (now < player.switchingUntil) return { ok: false, reason: 'switching' };

    const weaponId = player.activeWeapon;
    const weapon = WEAPONS[weaponId];
    if (!weapon) return { ok: false, reason: 'invalid_weapon' };

    // Enforce client cannot shoot a different weapon without switching
    if (payload?.weaponId && payload.weaponId !== weaponId) {
      return { ok: false, reason: 'weapon_mismatch' };
    }

    if (now < player.nextFireAt || now < (player.weaponNextFireAt[weaponId] || 0)) {
      return { ok: false, reason: 'cooldown' };
    }

    if (player.ammo[weaponId] <= 0) {
      return { ok: false, reason: 'empty' };
    }

    // Validate look direction safely — allow small lag drift vs last input yaw/pitch
    let yaw = player.yaw;
    let pitch = player.pitch;
    if (payload && Number.isFinite(payload.yaw) && Number.isFinite(payload.pitch)) {
      const reqYaw = normalizeAngle(Number(payload.yaw));
      const reqPitch = clamp(Number(payload.pitch), PHYSICS.MIN_PITCH, PHYSICS.MAX_PITCH);
      const yawDiff = Math.abs(normalizeAngle(reqYaw - player.yaw));
      const pitchDiff = Math.abs(reqPitch - player.pitch);
      if (yawDiff <= 0.45 && pitchDiff <= 0.45) {
        yaw = reqYaw;
        pitch = reqPitch;
        player.yaw = reqYaw;
        player.pitch = reqPitch;
      }
    }

    const isAds = payload?.ads !== undefined ? !!payload.ads : player.ads;
    const moveSpeed = Math.hypot(player.vx, player.vz);
    const moveRatio = clamp(moveSpeed / PHYSICS.SPRINT_SPEED, 0, 1);
    const spread = (isAds ? weapon.spreadAds : weapon.spreadHip) + moveRatio * weapon.spreadMoveBonus;

    // Deduct ammo & enforce per-weapon cooldown (small jitter tolerance of 8ms)
    player.ammo[weaponId] -= 1;
    player.shotsFired += 1;
    const fireCooldown = Math.max(40, weapon.fireRateMs - 8);
    player.nextFireAt = now + fireCooldown;
    player.weaponNextFireAt[weaponId] = now + fireCooldown;

    const originX = player.x;
    const originY = player.y + player.eyeHeight;
    const originZ = player.z;

    const seed = ((now & 0xfffffff) ^ (player.shotsFired * 2654435761)) >>> 0;
    const dirs = computePelletDirections(yaw, pitch, spread, weapon.pellets, seed);
    const opponent = this.getOpponent(player.id);

    const tracers = [];
    let totalDamage = 0;
    let hitAnyPlayer = false;
    let headshotAny = false;
    let hitPoint = null;
    const opponentAliveBefore = opponent ? opponent.alive : false;

    for (let i = 0; i < dirs.length; i++) {
      const d = dirs[i];
      const res = raycastShot(originX, originY, originZ, d.x, d.y, d.z, opponent, weapon.range);
      tracers.push({
        ex: Number(res.point.x.toFixed(2)),
        ey: Number(res.point.y.toFixed(2)),
        ez: Number(res.point.z.toFixed(2)),
        nx: Number((res.normal?.x || 0).toFixed(2)),
        ny: Number((res.normal?.y || 1).toFixed(2)),
        nz: Number((res.normal?.z || 0).toFixed(2)),
        hitPlayer: res.hitPlayer,
        headshot: res.isHeadshot,
        surface: res.worldHit?.surface || (res.hitPlayer ? 'player' : 'sky'),
      });

      if (res.hitPlayer && opponent && opponent.alive) {
        hitAnyPlayer = true;
        hitPoint = res.point;
        if (res.isHeadshot) headshotAny = true;
        const protectedNow = now < opponent.spawnProtectedUntil;
        if (!protectedNow) {
          totalDamage += computeWeaponDamage(weaponId, res.distance, res.isHeadshot);
        }
      }
    }

    if (hitAnyPlayer) {
      player.shotsHit += 1;
      if (headshotAny) player.headshots += 1;
    }

    this.emit('shot_fired', {
      shooterId: player.id,
      weaponId,
      ox: Number(originX.toFixed(3)),
      oy: Number(originY.toFixed(3)),
      oz: Number(originZ.toFixed(3)),
      yaw: Number(yaw.toFixed(4)),
      pitch: Number(pitch.toFixed(4)),
      ammoRemaining: player.ammo[weaponId],
      tracers,
    });

    // Apply authoritative damage (prevent duplicate kills / negative HP)
    if (opponent && opponentAliveBefore && opponent.alive && totalDamage > 0) {
      const applied = Math.min(opponent.health, totalDamage);
      opponent.health = Math.max(0, opponent.health - applied);
      opponent.lastHitAt = now;
      player.damageDealt += applied;

      const killed = opponent.health === 0;
      this.emit('player_hit', {
        attackerId: player.id,
        victimId: opponent.id,
        damage: applied,
        headshot: headshotAny,
        killed,
        victimHealth: opponent.health,
        attackerX: Number(player.x.toFixed(2)),
        attackerZ: Number(player.z.toFixed(2)),
        hitPoint,
      });

      if (killed) {
        opponent.alive = false;
        opponent.deaths += 1;
        opponent.respawnAt = now + MATCH_RULES.RESPAWN_DELAY_MS;
        opponent.pendingInputs.length = 0;
        opponent.reloading = false;
        opponent.reloadWeapon = null;
        opponent.vx = 0;
        opponent.vy = 0;
        opponent.vz = 0;

        player.kills += 1;

        this.emit('player_killed', {
          killerId: player.id,
          killerName: player.name,
          victimId: opponent.id,
          victimName: opponent.name,
          weaponId,
          headshot: headshotAny,
          respawnDelayMs: MATCH_RULES.RESPAWN_DELAY_MS,
          scores: this.getScoreMap(),
        });

        if (player.kills >= MATCH_RULES.KILLS_TO_WIN) {
          this.endMatch(player.id, 'kills', now);
        }
      }
    } else if (hitAnyPlayer && opponent && now < opponent.spawnProtectedUntil) {
      this.emit('shot_blocked_shield', {
        attackerId: player.id,
        victimId: opponent.id,
      });
    }

    return { ok: true, ammo: player.ammo[weaponId], hit: hitAnyPlayer, damage: totalDamage };
  }

  handleReload(player) {
    const now = Date.now();
    if (this.state !== MATCH_STATES.PLAYING) return false;
    const started = player.startReload(now);
    if (started) {
      this.emit('reload_started', {
        playerId: player.id,
        weaponId: player.activeWeapon,
        durationMs: WEAPONS[player.activeWeapon].reloadTimeMs,
      });
    }
    return started;
  }

  handleSwitchWeapon(player, weaponId) {
    const now = Date.now();
    if (this.state !== MATCH_STATES.PLAYING && this.state !== MATCH_STATES.COUNTDOWN) return false;
    const ok = player.switchWeapon(weaponId, now);
    if (ok) {
      this.emit('weapon_switched', {
        playerId: player.id,
        weaponId,
        switchTimeMs: WEAPONS[weaponId].switchTimeMs,
        ammo: player.ammo[weaponId],
      });
    }
    return ok;
  }

  handleRematchRequest(player) {
    if (this.state !== MATCH_STATES.ENDED) return false;
    if (this.getPlayers().filter((p) => p.connected).length < MATCH_RULES.MAX_PLAYERS) {
      return false;
    }
    player.rematchRequested = true;
    const players = this.getPlayers();
    // Auto-agree immediately when playing solo against AI
    for (const p of players) {
      if (p.isBot) p.rematchRequested = true;
    }
    this.emit('rematch_update', {
      requests: players.map((p) => ({ id: p.id, name: p.name, requested: p.rematchRequested })),
    });

    if (players.length === MATCH_RULES.MAX_PLAYERS && players.every((p) => p.connected && p.rematchRequested)) {
      this.state = MATCH_STATES.WAITING;
      for (const p of players) {
        p.ready = true;
        p.rematchRequested = false;
      }
      this.maybeStartCountdown();
    }
    return true;
  }

  getScoreMap() {
    const scores = {};
    for (const p of this.getPlayers()) {
      scores[p.id] = { kills: p.kills, deaths: p.deaths, name: p.name, slot: p.slot };
    }
    return scores;
  }

  tick() {
    const now = Date.now();
    const dt = Math.min(0.1, (now - this.lastTickAt) / 1000);
    this.lastTickAt = now;
    this.tickNumber += 1;
    this.room.lastActivityAt = now;

    const players = this.getPlayers();

    // Check disconnected player grace expiration during match
    if (this.state === MATCH_STATES.PLAYING || this.state === MATCH_STATES.COUNTDOWN) {
      for (const p of players) {
        if (!p.connected && p.disconnectedAt && now - p.disconnectedAt >= MATCH_RULES.DISCONNECT_GRACE_MS) {
          const remaining = players.find((other) => other.id !== p.id && other.connected);
          if (this.state === MATCH_STATES.COUNTDOWN) {
            this.abortCountdown();
          } else {
            this.endMatch(remaining ? remaining.id : null, 'disconnect', now);
          }
          return;
        }
      }
    }

    // Countdown transition
    if (this.state === MATCH_STATES.COUNTDOWN) {
      const remainingMs = this.countdownEndsAt - now;
      const remainingSec = Math.ceil(remainingMs / 1000);
      if (remainingSec < this.countdownLastSec && remainingSec > 0) {
        this.countdownLastSec = remainingSec;
        this.emit('countdown_tick', { seconds: remainingSec });
      }
      if (remainingMs <= 0) {
        this.startMatch(now);
      }
    }

    // Match max duration safety cap
    if (this.state === MATCH_STATES.PLAYING && this.matchStartedAt) {
      if (now - this.matchStartedAt >= MATCH_RULES.MATCH_MAX_DURATION_MS) {
        const [a, b] = players;
        let winner = null;
        if (a && b) {
          winner = a.kills > b.kills ? a.id : b.kills > a.kills ? b.id : null;
        }
        this.endMatch(winner, 'time_limit', now);
      }
    }

    // Step AI bot before processing player movement inputs
    if (this.botController) {
      this.botController.update(now, dt);
    }

    // Process each player
    for (const p of players) {
      if (this.state === MATCH_STATES.PLAYING) {
        const timerEvent = p.updateWeaponTimers(now);
        if (timerEvent?.completedReload) {
          this.emit('reload_complete', {
            playerId: p.id,
            weaponId: timerEvent.completedReload,
            ammo: p.ammo[timerEvent.completedReload],
          });
        }

        // Respawn dead players after delay
        if (!p.alive && p.respawnAt && now >= p.respawnAt) {
          const opp = this.getOpponent(p.id);
          const spawn = this.pickSpawn(p.slot, opp);
          p.resetForSpawn(spawn, now);
          this.emit('player_respawned', {
            playerId: p.id,
            player: p.toPublicState(now),
          });
        }
      }

      if (p.alive && (this.state === MATCH_STATES.PLAYING || this.state === MATCH_STATES.COUNTDOWN)) {
        if (p.pendingInputs.length > 0) {
          this.processPlayerInputs(p, now);
        } else if (dt > 0 && (Math.abs(p.vx) > 0.01 || Math.abs(p.vz) > 0.01 || !p.grounded)) {
          // Coast gravity/friction smoothly even between packets
          const moved = stepPlayerMovement(p, { yaw: p.yaw, pitch: p.pitch }, dt);
          p.x = moved.x;
          p.y = moved.y;
          p.z = moved.z;
          p.vx = moved.vx;
          p.vy = moved.vy;
          p.vz = moved.vz;
          p.grounded = moved.grounded;
          p.crouched = moved.crouched;
          p.sprinting = moved.sprinting;
          p.eyeHeight = moved.eyeHeight;
        }
      }
    }

    // Broadcast authoritative state snapshot during active match / countdown
    if (this.state === MATCH_STATES.PLAYING || this.state === MATCH_STATES.COUNTDOWN) {
      this.emit('state_snapshot', {
        tick: this.tickNumber,
        serverTime: now,
        matchState: this.state,
        elapsedMs: this.matchStartedAt ? Math.max(0, now - this.matchStartedAt) : 0,
        players: players.map((p) => p.toPublicState(now)),
      });
      this.lastBroadcastAt = now;
    }
  }
}
