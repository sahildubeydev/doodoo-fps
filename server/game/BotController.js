import {
  BOT_DIFFICULTIES,
  MATCH_STATES,
  PHYSICS,
  WEAPONS,
  clamp,
  normalizeAngle,
} from '../../shared/constants.js';
import { hasLineOfSight } from '../../shared/collision.js';

// Verified collision-free tactical navigation graph covering all 3 GGM lanes
export const BOT_WAYPOINTS = [
  // West Courtyard (spawn side p1)
  { id: 'w_spawn', x: -20.8, z: -2.2, neighbors: ['w_north', 'w_south_back', 'm_w_n'] },
  { id: 'w_south_back', x: -20.8, z: 2.2, neighbors: ['w_spawn', 'w_south', 'm_w_s'] },
  { id: 'w_north', x: -20.8, z: -12.4, neighbors: ['w_spawn', 'n_w'] },
  { id: 'w_south', x: -20.8, z: 12.4, neighbors: ['w_south_back', 's_w'] },
  { id: 'm_w_n', x: -16.2, z: -2.2, neighbors: ['w_spawn', 'm_w_road_n'] },
  { id: 'm_w_s', x: -16.2, z: 2.2, neighbors: ['w_south_back', 'm_w_road_s'] },

  // Main Street (Center Lane) — wide clear curves around cars, autos & jersey barrier
  { id: 'm_w_road_n', x: -13.2, z: -0.6, neighbors: ['m_w_n', 'm_w_road_s', 'm_w_c'] },
  { id: 'm_w_road_s', x: -13.2, z: 0.9, neighbors: ['m_w_s', 'm_w_road_n', 'm_w_c'] },
  { id: 'm_w_c', x: -5.4, z: 0.0, neighbors: ['m_w_road_n', 'm_w_road_s', 'm_pass_n_w', 'm_gap_nw'] },
  { id: 'm_pass_n_w', x: -1.5, z: -2.5, neighbors: ['m_w_c', 'm_pass_n_e', 'm_mid_n'] },
  { id: 'm_pass_n_e', x: 1.4, z: -2.5, neighbors: ['m_pass_n_w', 'm_mid_n'] },
  { id: 'm_pass_s_w', x: -1.4, z: 2.5, neighbors: ['m_pass_s_e', 'm_mid_s'] },
  { id: 'm_pass_s_e', x: 1.5, z: 2.5, neighbors: ['m_pass_s_w', 'm_e_c', 'm_mid_s'] },
  { id: 'm_mid_n', x: -0.2, z: -4.4, neighbors: ['m_pass_n_w', 'm_pass_n_e', 'm_gap_ne_entry', 'm_gap_nw_entry'] },
  { id: 'm_mid_s', x: 0.2, z: 4.4, neighbors: ['m_pass_s_w', 'm_pass_s_e', 'm_gap_se_entry', 'm_gap_sw_entry'] },
  { id: 'm_e_c', x: 5.4, z: 0.0, neighbors: ['m_pass_s_e', 'm_e_road_n', 'm_e_road_s', 'm_gap_se'] },
  { id: 'm_e_road_n', x: 13.2, z: -0.9, neighbors: ['m_e_c', 'm_e_road_s', 'm_e_n'] },
  { id: 'm_e_road_s', x: 13.2, z: 0.6, neighbors: ['m_e_c', 'm_e_road_n', 'm_e_s'] },
  { id: 'm_e_n', x: 16.2, z: -2.2, neighbors: ['m_e_road_n', 'e_north_back'] },
  { id: 'm_e_s', x: 16.2, z: 2.2, neighbors: ['m_e_road_s', 'e_spawn'] },

  // Clean cross-lane connectors bypassing crates at (±2.6, ±6.2)
  { id: 'm_gap_nw_entry', x: -4.2, z: -4.5, neighbors: ['m_mid_n', 'm_gap_nw'] },
  { id: 'm_gap_ne_entry', x: 4.2, z: -4.5, neighbors: ['m_mid_n', 'm_gap_ne'] },
  { id: 'm_gap_sw_entry', x: -4.2, z: 4.5, neighbors: ['m_mid_s', 'm_gap_sw'] },
  { id: 'm_gap_se_entry', x: 4.2, z: 4.5, neighbors: ['m_mid_s', 'm_gap_se'] },

  { id: 'm_gap_nw', x: -4.2, z: -8.6, neighbors: ['m_w_c', 'm_gap_nw_entry', 'n_c_w'] },
  { id: 'm_gap_ne', x: 4.2, z: -8.6, neighbors: ['m_gap_ne_entry', 'n_c_e'] },
  { id: 'm_gap_sw', x: -4.2, z: 8.6, neighbors: ['m_gap_sw_entry', 's_c_w'] },
  { id: 'm_gap_se', x: 4.2, z: 8.6, neighbors: ['m_e_c', 'm_gap_se_entry', 's_c_e'] },

  // North Market Alley (z = -12.4 clear corridor)
  { id: 'n_w', x: -12.6, z: -12.0, neighbors: ['w_north', 'n_c_w'] },
  { id: 'n_c_w', x: -4.2, z: -12.4, neighbors: ['n_w', 'm_gap_nw', 'n_c'] },
  { id: 'n_c', x: 0.0, z: -12.4, neighbors: ['n_c_w', 'n_c_e'] },
  { id: 'n_c_e', x: 4.2, z: -12.4, neighbors: ['n_c', 'm_gap_ne', 'n_e'] },
  { id: 'n_e', x: 12.6, z: -12.0, neighbors: ['n_c_e', 'e_north'] },

  // South Residential Lane (z = +12.4 clear corridor)
  { id: 's_w', x: -12.6, z: 12.0, neighbors: ['w_south', 's_c_w'] },
  { id: 's_c_w', x: -4.2, z: 12.4, neighbors: ['s_w', 'm_gap_sw', 's_c'] },
  { id: 's_c', x: 0.0, z: 12.4, neighbors: ['s_c_w', 's_c_e'] },
  { id: 's_c_e', x: 4.2, z: 12.4, neighbors: ['s_c', 'm_gap_se', 's_e'] },
  { id: 's_e', x: 12.6, z: 12.0, neighbors: ['s_c_e', 'e_south'] },

  // East Courtyard (spawn side p2)
  { id: 'e_north_back', x: 20.8, z: -2.2, neighbors: ['e_spawn', 'e_north', 'm_e_n'] },
  { id: 'e_spawn', x: 20.8, z: 2.2, neighbors: ['e_north_back', 'e_south', 'm_e_s'] },
  { id: 'e_north', x: 20.8, z: -12.4, neighbors: ['e_north_back', 'n_e'] },
  { id: 'e_south', x: 20.8, z: 12.4, neighbors: ['e_spawn', 's_e'] },
];

const WP_MAP = new Map(BOT_WAYPOINTS.map((w) => [w.id, w]));

function nearestWaypoint(x, z) {
  let best = BOT_WAYPOINTS[0];
  let bestDist = Infinity;
  for (let i = 0; i < BOT_WAYPOINTS.length; i++) {
    const wp = BOT_WAYPOINTS[i];
    const d = Math.hypot(wp.x - x, wp.z - z);
    if (d < bestDist) {
      bestDist = d;
      best = wp;
    }
  }
  return best;
}

function findPath(startId, goalId) {
  if (startId === goalId) return [goalId];
  const queue = [[startId]];
  const visited = new Set([startId]);
  while (queue.length > 0) {
    const path = queue.shift();
    const last = path[path.length - 1];
    const node = WP_MAP.get(last);
    if (!node) continue;
    for (const next of node.neighbors) {
      if (next === goalId) return [...path, next];
      if (!visited.has(next)) {
        visited.add(next);
        queue.push([...path, next]);
      }
    }
  }
  return [goalId];
}

function moveAngleToward(current, target, maxDelta) {
  const diff = normalizeAngle(target - current);
  if (Math.abs(diff) <= maxDelta) return target;
  return normalizeAngle(current + Math.sign(diff) * maxDelta);
}

export class BotController {
  constructor(simulation, botPlayer, difficulty = 'medium') {
    this.simulation = simulation;
    this.bot = botPlayer;
    this.cfg = BOT_DIFFICULTIES[difficulty] || BOT_DIFFICULTIES.medium;
    this.bot.difficulty = this.cfg.id;

    this.path = [];
    this.pathRefreshAt = 0;
    this.firstSeenAt = 0;
    this.lastSeenPos = null;
    this.nextShotDecisionAt = 0;
    this.strafeDir = 1;
    this.strafeFlipAt = 0;
    this.crouchUntil = 0;
    this.jumpCooldownAt = 0;
    this.stuckCheckAt = 0;
    this.lastCheckPos = { x: botPlayer.x, z: botPlayer.z };
    this.unstuckUntil = 0;
    this.unstuckYaw = 0;
    this.lastRematchAt = 0;
  }

  update(now, dt) {
    const sim = this.simulation;
    const bot = this.bot;

    if (sim.state === MATCH_STATES.ENDED) {
      // Auto-agree to rematch shortly after the match ends so solo players can rematch immediately
      if (!bot.rematchRequested) {
        if (!this.lastRematchAt) this.lastRematchAt = now + 1000;
        if (now >= this.lastRematchAt) {
          bot.rematchRequested = true;
          this.lastRematchAt = 0;
        }
      }
      return;
    }

    if (sim.state !== MATCH_STATES.PLAYING) {
      this.lastRematchAt = 0;
      return;
    }

    if (!bot.alive || !bot.connected) {
      this.firstSeenAt = 0;
      this.path = [];
      return;
    }

    const opp = sim.getOpponent(bot.id);
    if (!opp || !opp.alive) {
      this.firstSeenAt = 0;
      // Reload opportunistically while waiting for human to respawn
      const w = WEAPONS[bot.activeWeapon];
      if (!bot.reloading && w && bot.ammo[bot.activeWeapon] < w.magazineSize) {
        sim.handleReload(bot);
      }
      this._patrol(now, dt, null);
      return;
    }

    const eyeY = bot.y + bot.eyeHeight;
    const oppTargetY = opp.y + (opp.crouched ? PHYSICS.CROUCH_EYE_HEIGHT - 0.14 : PHYSICS.STAND_EYE_HEIGHT - 0.18);
    const dx = opp.x - bot.x;
    const dz = opp.z - bot.z;
    const dy = oppTargetY - eyeY;
    const horizDist = Math.hypot(dx, dz);

    const canSee =
      horizDist < 42 &&
      hasLineOfSight(bot.x, eyeY, bot.z, opp.x, oppTargetY, opp.z);

    if (canSee) {
      if (!this.firstSeenAt) this.firstSeenAt = now;
      this.lastSeenPos = { x: opp.x, z: opp.z };
      this._engage(now, dt, opp, dx, dy, dz, horizDist);
    } else {
      this.firstSeenAt = 0;
      // Reload safely out of LOS when magazine is below 40%
      const w = WEAPONS[bot.activeWeapon];
      if (!bot.reloading && w && bot.ammo[bot.activeWeapon] <= Math.floor(w.magazineSize * 0.4)) {
        sim.handleReload(bot);
      }
      this._patrol(now, dt, this.lastSeenPos || { x: opp.x, z: opp.z });
    }
  }

  _pickCombatWeapon(dist) {
    const bot = this.bot;
    if (dist < 8.5 && bot.ammo.shotgun > 0) return 'shotgun';
    if (dist >= 8.5 && bot.ammo.rifle > 0) return 'rifle';
    if (bot.ammo.pistol > 0) return 'pistol';
    if (bot.ammo.rifle > 0) return 'rifle';
    if (bot.ammo.shotgun > 0) return 'shotgun';
    return bot.activeWeapon;
  }

  _engage(now, dt, opp, dx, dy, dz, horizDist) {
    const sim = this.simulation;
    const bot = this.bot;
    const cfg = this.cfg;

    // Choose appropriate weapon when current mag is empty or range clearly favors shotgun/rifle
    const desiredWeapon = this._pickCombatWeapon(horizDist);
    if (desiredWeapon !== bot.activeWeapon && bot.ammo[bot.activeWeapon] === 0 && !bot.reloading) {
      sim.handleSwitchWeapon(bot, desiredWeapon);
    } else if (
      desiredWeapon !== bot.activeWeapon &&
      !bot.reloading &&
      now >= bot.switchingUntil &&
      ((horizDist < 7.5 && desiredWeapon === 'shotgun') || (horizDist > 11.5 && desiredWeapon === 'rifle'))
    ) {
      sim.handleSwitchWeapon(bot, desiredWeapon);
    }

    // If completely out of current mag and backup empty, reload
    if (bot.ammo[bot.activeWeapon] === 0 && !bot.reloading) {
      sim.handleReload(bot);
    }

    // Compute aim angles (aim slightly higher when headshot roll triggers)
    const headBoost = Math.random() < cfg.headshotChance ? 0.14 : -0.1;
    const targetYaw = Math.atan2(-dx, -dz);
    const targetPitch = clamp(Math.atan2(dy + headBoost, Math.max(0.2, horizDist)), PHYSICS.MIN_PITCH, PHYSICS.MAX_PITCH);

    const maxTurn = cfg.turnSpeed * dt;
    bot.yaw = moveAngleToward(bot.yaw, targetYaw, maxTurn);
    bot.pitch = bot.pitch + clamp(targetPitch - bot.pitch, -maxTurn * 0.85, maxTurn * 0.85);

    // Tactical strafing / spacing during duel
    if (now >= this.strafeFlipAt) {
      this.strafeDir = Math.random() < 0.5 ? -1 : 1;
      this.strafeFlipAt = now + 550 + Math.random() * 800;
      if (cfg.useCrouch && Math.random() < 0.25) {
        this.crouchUntil = now + 450 + Math.random() * 450;
      }
    }

    const wantForward = horizDist > cfg.preferredRange + 2.5;
    const wantBackward = horizDist < cfg.preferredRange - 3.0;
    const doStrafe = Math.random() < cfg.strafeRate;
    const doJump = cfg.useJump && bot.grounded && now >= this.jumpCooldownAt && Math.random() < 0.015;
    if (doJump) this.jumpCooldownAt = now + 2400;

    sim.queueInput(bot, {
      seq: bot.lastInputSeq + 1,
      dt,
      forward: wantForward,
      backward: wantBackward,
      left: doStrafe && this.strafeDir < 0,
      right: doStrafe && this.strafeDir > 0,
      sprint: false,
      crouch: now < this.crouchUntil,
      jump: doJump,
      ads: horizDist > 8 && bot.activeWeapon !== 'shotgun',
      yaw: bot.yaw,
      pitch: bot.pitch,
    });

    // Fire only once reaction delay passed and crosshair is reasonably close to target
    const reacted = now - this.firstSeenAt >= cfg.reactionMs;
    const yawErr = Math.abs(normalizeAngle(targetYaw - bot.yaw));
    const pitchErr = Math.abs(targetPitch - bot.pitch);
    const onTarget = yawErr < 0.2 + cfg.aimErrorRad && pitchErr < 0.24 + cfg.aimErrorRad;

    if (reacted && onTarget && !bot.reloading && now >= bot.switchingUntil && now >= this.nextShotDecisionAt) {
      const jitterYaw = (Math.random() - 0.5) * 2 * cfg.aimErrorRad;
      const jitterPitch = (Math.random() - 0.5) * 1.4 * cfg.aimErrorRad;
      const shotYaw = normalizeAngle(bot.yaw + jitterYaw);
      const shotPitch = clamp(bot.pitch + jitterPitch, PHYSICS.MIN_PITCH, PHYSICS.MAX_PITCH);

      sim.handleShoot(bot, {
        weaponId: bot.activeWeapon,
        yaw: shotYaw,
        pitch: shotPitch,
        ads: horizDist > 8 && bot.activeWeapon !== 'shotgun',
      });
      this.nextShotDecisionAt = now + Math.max(WEAPONS[bot.activeWeapon].fireRateMs, cfg.burstIntervalMs);
    }
  }

  _patrol(now, dt, targetPos) {
    const sim = this.simulation;
    const bot = this.bot;

    // Stuck detection recovery
    if (now >= this.stuckCheckAt) {
      const moved = Math.hypot(bot.x - this.lastCheckPos.x, bot.z - this.lastCheckPos.z);
      this.lastCheckPos = { x: bot.x, z: bot.z };
      this.stuckCheckAt = now + 700;
      if (moved < 0.35 && now >= this.unstuckUntil) {
        this.unstuckUntil = now + 520;
        this.unstuckYaw = normalizeAngle(bot.yaw + (Math.random() < 0.5 ? 1.5 : -1.5));
        this.path = [];
      }
    }

    if (now < this.unstuckUntil) {
      sim.queueInput(bot, {
        seq: bot.lastInputSeq + 1,
        dt,
        forward: true,
        left: Math.random() < 0.5,
        jump: bot.grounded && Math.random() < 0.15,
        sprint: true,
        crouch: false,
        ads: false,
        yaw: this.unstuckYaw,
        pitch: 0,
      });
      return;
    }

    // Refresh path every ~1.8s or when exhausted
    if (this.path.length === 0 || now >= this.pathRefreshAt) {
      const startWp = nearestWaypoint(bot.x, bot.z);
      let goalWp;
      if (targetPos && Math.random() < this.cfg.moveAggression) {
        goalWp = nearestWaypoint(targetPos.x, targetPos.z);
      } else {
        // Choose random flanking waypoint to keep lanes lively
        goalWp = BOT_WAYPOINTS[Math.floor(Math.random() * BOT_WAYPOINTS.length)];
      }
      this.path = findPath(startWp.id, goalWp.id);
      this.pathRefreshAt = now + 1800;
    }

    let nextWp = WP_MAP.get(this.path[0]);
    if (nextWp && Math.hypot(nextWp.x - bot.x, nextWp.z - bot.z) < 1.15) {
      this.path.shift();
      nextWp = WP_MAP.get(this.path[0]);
    }
    if (!nextWp) return;

    const dx = nextWp.x - bot.x;
    const dz = nextWp.z - bot.z;
    const moveYaw = Math.atan2(-dx, -dz);
    const maxTurn = Math.max(4.5, this.cfg.turnSpeed) * dt;
    bot.yaw = moveAngleToward(bot.yaw, moveYaw, maxTurn);
    bot.pitch = bot.pitch * 0.85;

    sim.queueInput(bot, {
      seq: bot.lastInputSeq + 1,
      dt,
      forward: true,
      backward: false,
      left: false,
      right: false,
      sprint: this.cfg.id !== 'easy',
      crouch: false,
      jump: false,
      ads: false,
      yaw: bot.yaw,
      pitch: bot.pitch,
    });
  }
}
