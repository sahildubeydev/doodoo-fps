import { MATCH_RULES, WEAPONS, WEAPON_ORDER, PHYSICS } from '../../shared/constants.js';

export function createInitialAmmo() {
  return {
    rifle: WEAPONS.rifle.magazineSize,
    shotgun: WEAPONS.shotgun.magazineSize,
    pistol: WEAPONS.pistol.magazineSize,
  };
}

export function createInitialWeaponCooldowns() {
  return {
    rifle: 0,
    shotgun: 0,
    pistol: 0,
  };
}

export class PlayerState {
  constructor({ id, slot, name, socketId, reconnectToken, isBot = false, difficulty = null }) {
    this.id = id;
    this.slot = slot; // 'p1' or 'p2'
    this.name = (name || (slot === 'p1' ? 'Player 1' : 'Player 2')).slice(0, 18);
    this.socketId = socketId;
    this.reconnectToken = reconnectToken;
    this.isBot = !!isBot;
    this.difficulty = difficulty || null;
    this.connected = true;
    this.disconnectedAt = 0;
    this.ready = !!isBot;
    this.rematchRequested = false;

    // Spatial state
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = slot === 'p1' ? -Math.PI / 2 : Math.PI / 2;
    this.pitch = 0;
    this.grounded = true;
    this.crouched = false;
    this.sprinting = false;
    this.ads = false;
    this.eyeHeight = PHYSICS.STAND_EYE_HEIGHT;

    // Combat & match stats
    this.health = MATCH_RULES.MAX_HEALTH;
    this.alive = true;
    this.respawnAt = 0;
    this.spawnProtectedUntil = 0;
    this.lastHitAt = 0;
    this.kills = 0;
    this.deaths = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.headshots = 0;
    this.damageDealt = 0;

    // Weapon state
    this.activeWeapon = 'rifle';
    this.ammo = createInitialAmmo();
    this.reloading = false;
    this.reloadWeapon = null;
    this.reloadEndsAt = 0;
    this.switchingUntil = 0;
    this.nextFireAt = 0;
    this.weaponNextFireAt = createInitialWeaponCooldowns();

    // Networking / anti-cheat
    this.lastInputSeq = 0;
    this.lastProcessedAt = Date.now();
    this.pendingInputs = [];
    this.lastActionTs = 0;
    this.jumpQueued = false;
  }

  resetForNewMatch(spawn) {
    this.resetForSpawn(spawn, Date.now());
    this.kills = 0;
    this.deaths = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.headshots = 0;
    this.damageDealt = 0;
    this.rematchRequested = false;
  }

  resetForSpawn(spawn, now = Date.now()) {
    this.x = spawn.x;
    this.y = spawn.y;
    this.z = spawn.z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = spawn.yaw;
    this.pitch = 0;
    this.grounded = true;
    this.crouched = false;
    this.sprinting = false;
    this.ads = false;
    this.eyeHeight = PHYSICS.STAND_EYE_HEIGHT;
    this.health = MATCH_RULES.MAX_HEALTH;
    this.alive = true;
    this.respawnAt = 0;
    this.spawnProtectedUntil = now + MATCH_RULES.SPAWN_PROTECTION_MS;
    this.activeWeapon = 'rifle';
    this.ammo = createInitialAmmo();
    this.reloading = false;
    this.reloadWeapon = null;
    this.reloadEndsAt = 0;
    this.switchingUntil = now + 150;
    this.nextFireAt = now + 150;
    this.weaponNextFireAt = createInitialWeaponCooldowns();
    this.pendingInputs.length = 0;
    this.jumpQueued = false;
  }

  updateWeaponTimers(now) {
    if (this.reloading && now >= this.reloadEndsAt) {
      const wid = this.reloadWeapon;
      if (wid && WEAPONS[wid]) {
        this.ammo[wid] = WEAPONS[wid].magazineSize;
      }
      this.reloading = false;
      this.reloadWeapon = null;
      this.reloadEndsAt = 0;
      return { completedReload: wid };
    }
    return null;
  }

  startReload(now) {
    if (!this.alive || this.reloading) return false;
    if (now < this.switchingUntil) return false;
    const weapon = WEAPONS[this.activeWeapon];
    if (!weapon) return false;
    if (this.ammo[this.activeWeapon] >= weapon.magazineSize) return false;
    this.reloading = true;
    this.reloadWeapon = this.activeWeapon;
    this.reloadEndsAt = now + weapon.reloadTimeMs;
    return true;
  }

  switchWeapon(weaponId, now) {
    if (!this.alive) return false;
    if (!WEAPON_ORDER.includes(weaponId)) return false;
    if (weaponId === this.activeWeapon) return false;
    // Cancel active reload cleanly without bypassing fire-rate cooldowns
    this.reloading = false;
    this.reloadWeapon = null;
    this.reloadEndsAt = 0;
    this.activeWeapon = weaponId;
    const weapon = WEAPONS[weaponId];
    this.switchingUntil = now + weapon.switchTimeMs;
    // Ensure global nextFireAt is at least switchingUntil and target weapon's cooldown
    this.nextFireAt = Math.max(this.switchingUntil, this.weaponNextFireAt[weaponId] || 0);
    return true;
  }

  toPublicState(now = Date.now()) {
    return {
      id: this.id,
      slot: this.slot,
      name: this.name,
      isBot: this.isBot,
      difficulty: this.difficulty,
      connected: this.connected,
      ready: this.ready,
      rematchRequested: this.rematchRequested,
      x: Number(this.x.toFixed(3)),
      y: Number(this.y.toFixed(3)),
      z: Number(this.z.toFixed(3)),
      vx: Number(this.vx.toFixed(2)),
      vy: Number(this.vy.toFixed(2)),
      vz: Number(this.vz.toFixed(2)),
      yaw: Number(this.yaw.toFixed(4)),
      pitch: Number(this.pitch.toFixed(4)),
      grounded: this.grounded,
      crouched: this.crouched,
      sprinting: this.sprinting,
      ads: this.ads,
      health: this.health,
      alive: this.alive,
      respawnRemainingMs: !this.alive && this.respawnAt > now ? Math.max(0, this.respawnAt - now) : 0,
      spawnProtected: now < this.spawnProtectedUntil,
      kills: this.kills,
      deaths: this.deaths,
      activeWeapon: this.activeWeapon,
      reloading: this.reloading,
      reloadRemainingMs: this.reloading && this.reloadEndsAt > now ? Math.max(0, this.reloadEndsAt - now) : 0,
      switchingRemainingMs: this.switchingUntil > now ? Math.max(0, this.switchingUntil - now) : 0,
      ammo: { ...this.ammo },
      lastInputSeq: this.lastInputSeq,
    };
  }

  toResultStats() {
    const accuracy = this.shotsFired > 0 ? Math.round((this.shotsHit / this.shotsFired) * 100) : 0;
    return {
      id: this.id,
      slot: this.slot,
      name: this.name,
      isBot: this.isBot,
      difficulty: this.difficulty,
      kills: this.kills,
      deaths: this.deaths,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      headshots: this.headshots,
      damageDealt: this.damageDealt,
      accuracy,
    };
  }
}
