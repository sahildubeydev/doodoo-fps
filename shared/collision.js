import {
  PHYSICS,
  getForwardHorizontal,
  getRightHorizontal,
  clamp,
  WEAPONS,
} from './constants.js';
import { MOVEMENT_COLLIDERS, BULLET_COLLIDERS, MAP_BOUNDS } from './mapData.js';

/**
 * Check if a vertical cylinder/AABB player footprint overlaps an AABB collider
 */
function overlapsXZ(px, pz, radius, b) {
  return (
    px + radius > b.minX &&
    px - radius < b.maxX &&
    pz + radius > b.minZ &&
    pz - radius < b.maxZ
  );
}

/**
 * Compute highest supporting floor height directly under the player footprint
 */
export function getSupportHeight(px, py, pz, radius = PHYSICS.PLAYER_RADIUS) {
  let maxFloor = MAP_BOUNDS.groundY;
  for (let i = 0; i < MOVEMENT_COLLIDERS.length; i++) {
    const b = MOVEMENT_COLLIDERS[i];
    if (!overlapsXZ(px, pz, radius, b)) continue;
    // Allow stepping up onto sidewalks/low surfaces within STEP_HEIGHT
    if (b.maxY <= py + PHYSICS.STEP_HEIGHT && b.maxY > maxFloor) {
      maxFloor = b.maxY;
    }
  }
  return maxFloor;
}

/**
 * Check if player can stand up cleanly from crouch without hitting a ceiling
 */
export function canStandUp(px, py, pz, radius = PHYSICS.PLAYER_RADIUS) {
  const topY = py + PHYSICS.STAND_HEIGHT;
  for (let i = 0; i < MOVEMENT_COLLIDERS.length; i++) {
    const b = MOVEMENT_COLLIDERS[i];
    if (!overlapsXZ(px, pz, radius, b)) continue;
    if (b.minY < topY && b.maxY > py + PHYSICS.CROUCH_HEIGHT - 0.05) {
      return false;
    }
  }
  return true;
}

/**
 * Shared deterministic player movement step used by client prediction and server validation.
 * Mutates nothing external; returns a new state object.
 */
export function stepPlayerMovement(state, input, dt) {
  const clampedDt = clamp(dt || 0, 0, 0.1);
  let { x, y, z, vx, vy, vz, grounded, crouched, sprinting } = state;

  const yaw = Number.isFinite(input.yaw) ? input.yaw : state.yaw || 0;
  const wantCrouch = !!input.crouch;
  if (wantCrouch) {
    crouched = true;
  } else if (crouched && canStandUp(x, y, z)) {
    crouched = false;
  }

  const moveForward = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  const moveRight = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const hasMoveInput = moveForward !== 0 || moveRight !== 0;

  sprinting = !!input.sprint && !crouched && !input.ads && moveForward > 0 && hasMoveInput;

  const weapon = WEAPONS[state.activeWeapon] || WEAPONS.rifle;
  let targetSpeed = PHYSICS.WALK_SPEED;
  if (crouched) {
    targetSpeed = PHYSICS.CROUCH_SPEED;
  } else if (sprinting) {
    targetSpeed = PHYSICS.SPRINT_SPEED;
  }
  if (input.ads) {
    targetSpeed *= PHYSICS.ADS_SPEED_MULT;
  }
  targetSpeed *= weapon.moveSpeedMult;

  const fwd = getForwardHorizontal(yaw);
  const right = getRightHorizontal(yaw);

  let wishX = fwd.x * moveForward + right.x * moveRight;
  let wishZ = fwd.z * moveForward + right.z * moveRight;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 0) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  if (grounded) {
    // Ground friction
    const speed = Math.hypot(vx, vz);
    if (speed > 0.001) {
      const drop = speed * PHYSICS.GROUND_FRICTION * clampedDt;
      const newSpeed = Math.max(0, speed - drop);
      const scale = newSpeed / speed;
      vx *= scale;
      vz *= scale;
    }
    // Accelerate toward wish velocity
    const accel = PHYSICS.GROUND_ACCEL * clampedDt;
    const goalVx = wishX * targetSpeed;
    const goalVz = wishZ * targetSpeed;
    const dvx = goalVx - vx;
    const dvz = goalVz - vz;
    const dLen = Math.hypot(dvx, dvz);
    if (dLen <= accel) {
      vx = goalVx;
      vz = goalVz;
    } else if (dLen > 0) {
      vx += (dvx / dLen) * accel;
      vz += (dvz / dLen) * accel;
    }

    // Jump (only when grounded — no double jump)
    if (input.jump) {
      vy = PHYSICS.JUMP_VELOCITY;
      grounded = false;
    }
  } else {
    // Air control
    const accel = PHYSICS.AIR_CONTROL_ACCEL * clampedDt;
    const targetVx = wishX * targetSpeed;
    const targetVz = wishZ * targetSpeed;
    const dvx = targetVx - vx;
    const dvz = targetVz - vz;
    const dLen = Math.hypot(dvx, dvz);
    if (dLen > 0) {
      const apply = Math.min(dLen, accel);
      vx += (dvx / dLen) * apply;
      vz += (dvz / dLen) * apply;
    }
    // Clamp max air speed softly
    const hSpeed = Math.hypot(vx, vz);
    const maxAir = PHYSICS.SPRINT_SPEED * 1.15;
    if (hSpeed > maxAir) {
      vx = (vx / hSpeed) * maxAir;
      vz = (vz / hSpeed) * maxAir;
    }
  }

  // Gravity
  vy -= PHYSICS.GRAVITY * clampedDt;

  const radius = PHYSICS.PLAYER_RADIUS;
  const height = crouched ? PHYSICS.CROUCH_HEIGHT : PHYSICS.STAND_HEIGHT;

  // Resolve horizontal X axis separately (smooth wall sliding)
  x += vx * clampedDt;
  for (let i = 0; i < MOVEMENT_COLLIDERS.length; i++) {
    const b = MOVEMENT_COLLIDERS[i];
    if (b.maxY <= y + PHYSICS.STEP_HEIGHT || b.minY >= y + height) continue;
    if (overlapsXZ(x, z, radius, b)) {
      if (vx > 0) {
        x = b.minX - radius;
      } else if (vx < 0) {
        x = b.maxX + radius;
      } else {
        // Push out by nearest edge if spawned/overlapping
        const pushLeft = (x + radius) - b.minX;
        const pushRight = b.maxX - (x - radius);
        x = pushLeft < pushRight ? b.minX - radius : b.maxX + radius;
      }
      vx = 0;
    }
  }

  // Resolve horizontal Z axis separately
  z += vz * clampedDt;
  for (let i = 0; i < MOVEMENT_COLLIDERS.length; i++) {
    const b = MOVEMENT_COLLIDERS[i];
    if (b.maxY <= y + PHYSICS.STEP_HEIGHT || b.minY >= y + height) continue;
    if (overlapsXZ(x, z, radius, b)) {
      if (vz > 0) {
        z = b.minZ - radius;
      } else if (vz < 0) {
        z = b.maxZ + radius;
      } else {
        const pushBack = (z + radius) - b.minZ;
        const pushFwd = b.maxZ - (z - radius);
        z = pushBack < pushFwd ? b.minZ - radius : b.maxZ + radius;
      }
      vz = 0;
    }
  }

  // Clamp strictly inside playable bounds as final safeguard
  x = clamp(x, MAP_BOUNDS.minX + radius, MAP_BOUNDS.maxX - radius);
  z = clamp(z, MAP_BOUNDS.minZ + radius, MAP_BOUNDS.maxZ - radius);

  // Resolve vertical movement (landing + ceiling)
  const prevY = y;
  y += vy * clampedDt;
  let landed = false;
  let impactSpeed = 0;

  if (vy > 0) {
    for (let i = 0; i < MOVEMENT_COLLIDERS.length; i++) {
      const b = MOVEMENT_COLLIDERS[i];
      if (!overlapsXZ(x, z, radius, b)) continue;
      if (y + height > b.minY && prevY + height <= b.minY + 0.25) {
        y = b.minY - height;
        vy = 0;
      }
    }
  }

  const supportY = getSupportHeight(x, prevY, z, radius);
  if (y <= supportY) {
    if (!grounded && vy < -2.5) {
      landed = true;
      impactSpeed = Math.abs(vy);
    }
    y = supportY;
    vy = 0;
    grounded = true;
  } else {
    grounded = false;
  }

  // Also check if stepping down gently while previously grounded
  if (!grounded && state.grounded && !input.jump && vy <= 0) {
    const snapFloor = getSupportHeight(x, y, z, radius);
    if (y - snapFloor <= 0.16 && snapFloor >= 0) {
      y = snapFloor;
      vy = 0;
      grounded = true;
    }
  }

  return {
    x,
    y,
    z,
    vx,
    vy,
    vz,
    grounded,
    crouched,
    sprinting,
    landed,
    impactSpeed,
    eyeHeight: crouched ? PHYSICS.CROUCH_EYE_HEIGHT : PHYSICS.STAND_EYE_HEIGHT,
  };
}

/**
 * Ray-AABB intersection (slab method). Returns distance t >= 0 or Infinity if no hit.
 * Also optionally outputs hit normal.
 */
export function raycastAABB(ox, oy, oz, dx, dy, dz, box, maxDist = Infinity) {
  let tMin = 0;
  let tMax = maxDist;
  let nx = 0;
  let ny = 0;
  let nz = 0;

  // X slab
  if (Math.abs(dx) < 1e-8) {
    if (ox < box.minX || ox > box.maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (box.minX - ox) * inv;
    let t2 = (box.maxX - ox) * inv;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = sign;
      ny = 0;
      nz = 0;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // Y slab
  if (Math.abs(dy) < 1e-8) {
    if (oy < box.minY || oy > box.maxY) return null;
  } else {
    const inv = 1 / dy;
    let t1 = (box.minY - oy) * inv;
    let t2 = (box.maxY - oy) * inv;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = 0;
      ny = sign;
      nz = 0;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // Z slab
  if (Math.abs(dz) < 1e-8) {
    if (oz < box.minZ || oz > box.maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (box.minZ - oz) * inv;
    let t2 = (box.maxZ - oz) * inv;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = 0;
      ny = 0;
      nz = sign;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  if (tMin < 0 || tMin > maxDist) return null;
  return {
    distance: tMin,
    point: { x: ox + dx * tMin, y: oy + dy * tMin, z: oz + dz * tMin },
    normal: { x: nx, y: ny, z: nz },
    collider: box,
  };
}

/**
 * Raycast against world geometry (ground plane + all solid bullet-blocking colliders)
 */
export function raycastWorld(ox, oy, oz, dx, dy, dz, maxDist = 100) {
  let closest = null;
  let bestDist = maxDist;

  // Ground plane y = 0
  if (dy < -1e-6 && oy >= 0) {
    const tGround = -oy / dy;
    if (tGround >= 0 && tGround < bestDist) {
      bestDist = tGround;
      closest = {
        distance: tGround,
        point: { x: ox + dx * tGround, y: 0, z: oz + dz * tGround },
        normal: { x: 0, y: 1, z: 0 },
        surface: 'ground',
        collider: null,
      };
    }
  }

  for (let i = 0; i < BULLET_COLLIDERS.length; i++) {
    const hit = raycastAABB(ox, oy, oz, dx, dy, dz, BULLET_COLLIDERS[i], bestDist);
    if (hit && hit.distance < bestDist) {
      bestDist = hit.distance;
      closest = {
        ...hit,
        surface: hit.collider.type || 'wall',
      };
    }
  }

  return closest;
}

/**
 * Build head & body AABB hitboxes for a target player at (x, y, z, crouched)
 */
export function getPlayerHitboxes(target) {
  const isCrouched = !!target.crouched;
  const totalH = isCrouched ? PHYSICS.CROUCH_HEIGHT : PHYSICS.STAND_HEIGHT;
  const headSize = PHYSICS.HEAD_RADIUS;
  const headBottom = target.y + totalH - headSize * 2.0;
  const bodyHalf = PHYSICS.PLAYER_RADIUS * 1.05; // slightly generous for responsive gunplay

  return {
    head: {
      minX: target.x - headSize,
      maxX: target.x + headSize,
      minY: headBottom,
      maxY: target.y + totalH + 0.04,
      minZ: target.z - headSize,
      maxZ: target.z + headSize,
      zone: 'head',
    },
    body: {
      minX: target.x - bodyHalf,
      maxX: target.x + bodyHalf,
      minY: target.y + 0.04,
      maxY: headBottom,
      minZ: target.z - bodyHalf,
      maxZ: target.z + bodyHalf,
      zone: 'body',
    },
  };
}

/**
 * Test a shot ray against a target player respecting world occlusion
 */
export function raycastShot(ox, oy, oz, dx, dy, dz, targetPlayer, maxDist) {
  const worldHit = raycastWorld(ox, oy, oz, dx, dy, dz, maxDist);
  const worldDist = worldHit ? worldHit.distance : maxDist;

  if (!targetPlayer || !targetPlayer.alive) {
    return {
      hitPlayer: false,
      isHeadshot: false,
      distance: worldDist,
      point: worldHit
        ? worldHit.point
        : { x: ox + dx * maxDist, y: oy + dy * maxDist, z: oz + dz * maxDist },
      normal: worldHit
        ? worldHit.normal
        : { x: -dx, y: -dy, z: -dz },
      worldHit,
    };
  }

  const boxes = getPlayerHitboxes(targetPlayer);
  const headHit = raycastAABB(ox, oy, oz, dx, dy, dz, boxes.head, worldDist);
  const bodyHit = raycastAABB(ox, oy, oz, dx, dy, dz, boxes.body, worldDist);

  let playerHit = null;
  let isHeadshot = false;
  if (headHit && (!bodyHit || headHit.distance <= bodyHit.distance)) {
    playerHit = headHit;
    isHeadshot = true;
  } else if (bodyHit) {
    playerHit = bodyHit;
  }

  if (playerHit) {
    return {
      hitPlayer: true,
      isHeadshot,
      distance: playerHit.distance,
      point: playerHit.point,
      normal: playerHit.normal,
      worldHit: null,
    };
  }

  return {
    hitPlayer: false,
    isHeadshot: false,
    distance: worldDist,
    point: worldHit ? worldHit.point : { x: ox + dx * maxDist, y: oy + dy * maxDist, z: oz + dz * maxDist },
    normal: worldHit ? worldHit.normal : { x: -dx, y: -dy, z: -dz },
    worldHit,
  };
}

/**
 * Check clear line of sight between two 3D points (returns true if unobstructed)
 */
export function hasLineOfSight(ax, ay, az, bx, by, bz) {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.01) return true;
  const hit = raycastWorld(ax, ay, az, dx / dist, dy / dist, dz / dist, dist - 0.05);
  return !hit;
}
