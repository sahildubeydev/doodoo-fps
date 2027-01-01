// Shared game constants used by both client and server (single source of truth)

export const MATCH_RULES = {
  MAX_PLAYERS: 2,
  KILLS_TO_WIN: 5,
  MAX_HEALTH: 100,
  RESPAWN_DELAY_MS: 2500,
  SPAWN_PROTECTION_MS: 1200,
  COUNTDOWN_SECONDS: 3,
  ROOM_CODE_LENGTH: 6,
  ROOM_CODE_CHARS: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  ROOM_EXPIRE_MS: 15 * 60 * 1000, // 15 min idle expiration
  DISCONNECT_GRACE_MS: 25 * 1000, // 25s reconnect window
  MATCH_MAX_DURATION_MS: 10 * 60 * 1000, // 10 min safety cap
};

export const BOT_DIFFICULTIES = {
  easy: {
    id: 'easy',
    label: 'Easy',
    name: 'Rookie Bot',
    turnSpeed: 3.2, // rad/s
    reactionMs: 680,
    aimErrorRad: 0.115,
    headshotChance: 0.06,
    burstIntervalMs: 360,
    moveAggression: 0.55,
    strafeRate: 0.25,
    useCrouch: false,
    useJump: false,
    preferredRange: 14,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    name: 'Sector Bot',
    turnSpeed: 5.5,
    reactionMs: 380,
    aimErrorRad: 0.06,
    headshotChance: 0.16,
    burstIntervalMs: 185,
    moveAggression: 0.78,
    strafeRate: 0.58,
    useCrouch: true,
    useJump: true,
    preferredRange: 11,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    name: 'CyberHub Bot',
    turnSpeed: 8.8,
    reactionMs: 180,
    aimErrorRad: 0.026,
    headshotChance: 0.34,
    burstIntervalMs: 120,
    moveAggression: 0.94,
    strafeRate: 0.85,
    useCrouch: true,
    useJump: true,
    preferredRange: 9,
  },
};

export const NETWORK_CONFIG = {
  SERVER_TICK_RATE: 30, // Hz physics & broadcast tick
  CLIENT_INPUT_RATE: 60, // Hz max input send rate
  INTERPOLATION_DELAY_MS: 70,
  MAX_POSITION_DESYNC: 1.6,
  MAX_INPUT_DT: 0.1,
  SNAPSHOT_HISTORY_SIZE: 30,
};

export const PHYSICS = {
  GRAVITY: 22.0,
  PLAYER_RADIUS: 0.38,
  STAND_HEIGHT: 1.78,
  CROUCH_HEIGHT: 1.18,
  STAND_EYE_HEIGHT: 1.62,
  CROUCH_EYE_HEIGHT: 1.04,
  HEAD_RADIUS: 0.24,
  WALK_SPEED: 5.4,
  SPRINT_SPEED: 8.1,
  CROUCH_SPEED: 3.0,
  AIR_CONTROL_ACCEL: 14.0,
  GROUND_ACCEL: 42.0,
  GROUND_FRICTION: 11.5,
  JUMP_VELOCITY: 8.2,
  STEP_HEIGHT: 0.38,
  MAX_PITCH: Math.PI / 2 - 0.04,
  MIN_PITCH: -Math.PI / 2 + 0.04,
  SHOOT_SPEED_MULT: 0.92,
  ADS_SPEED_MULT: 0.68,
};

// Weapon order matches keys 1, 2, 3
export const WEAPON_ORDER = ['rifle', 'shotgun', 'pistol'];

export const WEAPONS = {
  rifle: {
    id: 'rifle',
    slot: 1,
    name: 'AK-GGM Rifle',
    shortName: 'RIFLE',
    mode: 'auto',
    magazineSize: 30,
    damage: 22,
    headshotMult: 1.55,
    fireRateMs: 105, // ~571 RPM
    reloadTimeMs: 1750,
    switchTimeMs: 320,
    pellets: 1,
    spreadHip: 0.016,
    spreadAds: 0.004,
    spreadMoveBonus: 0.018,
    range: 72,
    falloffStart: 28,
    falloffMinMult: 0.6,
    recoilPitch: 0.022,
    recoilYaw: 0.012,
    recoilKick: 0.09,
    adsFov: 52,
    moveSpeedMult: 0.96,
    tracerColor: 0xffd27d,
    impactSize: 0.09,
  },
  shotgun: {
    id: 'shotgun',
    slot: 2,
    name: 'Sector-12 Pump',
    shortName: 'SHOTGUN',
    mode: 'semi',
    magazineSize: 6,
    damage: 16, // per pellet (8 pellets = 128 max close range)
    headshotMult: 1.3,
    fireRateMs: 760,
    reloadTimeMs: 2100,
    switchTimeMs: 400,
    pellets: 8,
    spreadHip: 0.068,
    spreadAds: 0.048,
    spreadMoveBonus: 0.016,
    range: 26,
    falloffStart: 8,
    falloffMinMult: 0.25,
    recoilPitch: 0.078,
    recoilYaw: 0.026,
    recoilKick: 0.2,
    adsFov: 60,
    moveSpeedMult: 0.93,
    tracerColor: 0xffaa55,
    impactSize: 0.075,
  },
  pistol: {
    id: 'pistol',
    slot: 3,
    name: 'CYBER-9 Pistol',
    shortName: 'PISTOL',
    mode: 'semi',
    magazineSize: 12,
    damage: 24,
    headshotMult: 1.75,
    fireRateMs: 210,
    reloadTimeMs: 1200,
    switchTimeMs: 220,
    pellets: 1,
    spreadHip: 0.008,
    spreadAds: 0.002,
    spreadMoveBonus: 0.01,
    range: 56,
    falloffStart: 22,
    falloffMinMult: 0.55,
    recoilPitch: 0.026,
    recoilYaw: 0.008,
    recoilKick: 0.08,
    adsFov: 58,
    moveSpeedMult: 1.0,
    tracerColor: 0xffe8b0,
    impactSize: 0.065,
  },
};

export const MATCH_STATES = {
  WAITING: 'waiting',
  COUNTDOWN: 'countdown',
  PLAYING: 'playing',
  ENDED: 'ended',
};

export const DEFAULT_FOV = 74;

/**
 * Shared facing convention (matches Three.js camera YXZ order):
 * yaw = 0 looks along -Z.
 * yaw = -PI/2 looks along +X (East).
 * yaw = +PI/2 looks along -X (West).
 */
export function getForwardHorizontal(yaw) {
  return {
    x: -Math.sin(yaw),
    z: -Math.cos(yaw),
  };
}

export function getRightHorizontal(yaw) {
  return {
    x: Math.cos(yaw),
    z: -Math.sin(yaw),
  };
}

export function getLookDirection(yaw, pitch) {
  const cosPitch = Math.cos(pitch);
  return {
    x: -Math.sin(yaw) * cosPitch,
    y: Math.sin(pitch),
    z: -Math.cos(yaw) * cosPitch,
  };
}

export function clamp(val, min, max) {
  return val < min ? min : val > max ? max : val;
}

export function normalizeAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

export function lerpAngle(a, b, t) {
  const diff = normalizeAngle(b - a);
  return a + diff * t;
}

// Deterministic seeded PRNG (Mulberry32) used for reproducible shot spread or map clutter
export function seededRandom(seed) {
  let s = seed >>> 0;
  return function next() {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeWeaponDamage(weaponId, distance, isHeadshot) {
  const weapon = WEAPONS[weaponId];
  if (!weapon || distance > weapon.range) return 0;
  let dmg = weapon.damage;
  if (distance > weapon.falloffStart) {
    const ratio = clamp((distance - weapon.falloffStart) / Math.max(0.001, weapon.range - weapon.falloffStart), 0, 1);
    dmg *= 1 - ratio * (1 - weapon.falloffMinMult);
  }
  if (isHeadshot) {
    dmg *= weapon.headshotMult;
  }
  return Math.max(1, Math.round(dmg));
}

export function computePelletDirections(yaw, pitch, spread, pellets, seed) {
  const rand = seededRandom(seed);
  const fwd = getLookDirection(yaw, pitch);
  // Build orthonormal basis around fwd
  const upRefX = 0;
  const upRefY = 1;
  const upRefZ = 0;
  // right = normalize(fwd x upRef)
  let rX = fwd.y * upRefZ - fwd.z * upRefY;
  let rY = fwd.z * upRefX - fwd.x * upRefZ;
  let rZ = fwd.x * upRefY - fwd.y * upRefX;
  const rLen = Math.hypot(rX, rY, rZ) || 1;
  rX /= rLen;
  rY /= rLen;
  rZ /= rLen;
  // up = right x fwd
  const uX = rY * fwd.z - rZ * fwd.y;
  const uY = rZ * fwd.x - rX * fwd.z;
  const uZ = rX * fwd.y - rY * fwd.x;

  const dirs = [];
  for (let i = 0; i < pellets; i++) {
    const r = spread * Math.sqrt(rand());
    const theta = rand() * Math.PI * 2;
    const dx = fwd.x + r * (Math.cos(theta) * rX + Math.sin(theta) * uX);
    const dy = fwd.y + r * (Math.cos(theta) * rY + Math.sin(theta) * uY);
    const dz = fwd.z + r * (Math.cos(theta) * rZ + Math.sin(theta) * uZ);
    const len = Math.hypot(dx, dy, dz) || 1;
    dirs.push({ x: dx / len, y: dy / len, z: dz / len });
  }
  return dirs;
}
