import assert from 'assert';
import { BOT_WAYPOINTS } from '../server/game/BotController.js';
import { MOVEMENT_COLLIDERS } from '../shared/mapData.js';
import { PHYSICS } from '../shared/constants.js';

const r = PHYSICS.PLAYER_RADIUS;
const wpMap = new Map(BOT_WAYPOINTS.map((w) => [w.id, w]));

function blockersAt(x, z) {
  return MOVEMENT_COLLIDERS.filter(
    (b) =>
      b.maxY > PHYSICS.STEP_HEIGHT + 0.14 &&
      b.minY < PHYSICS.STAND_HEIGHT &&
      x + r > b.minX &&
      x - r < b.maxX &&
      z + r > b.minZ &&
      z - r < b.maxZ
  );
}

let errors = 0;
for (const w of BOT_WAYPOINTS) {
  const hits = blockersAt(w.x, w.z);
  if (hits.length) {
    console.error(`[FAIL] Waypoint ${w.id} (${w.x}, ${w.z}) blocked by: ${hits.map((h) => h.id).join(', ')}`);
    errors += 1;
  }
  for (const nid of w.neighbors) {
    const n = wpMap.get(nid);
    if (!n) {
      console.error(`[FAIL] Waypoint ${w.id} references missing neighbor ${nid}`);
      errors += 1;
      continue;
    }
    const steps = Math.ceil(Math.hypot(n.x - w.x, n.z - w.z) / 0.35);
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const eh = blockersAt(w.x + (n.x - w.x) * t, w.z + (n.z - w.z) * t);
      if (eh.length) {
        console.error(`[FAIL] Edge ${w.id} -> ${nid} blocked by: ${eh.map((h) => h.id).join(', ')}`);
        errors += 1;
        break;
      }
    }
  }
}

const visited = new Set(['w_spawn']);
const queue = ['w_spawn'];
while (queue.length > 0) {
  const cur = wpMap.get(queue.shift());
  for (const nid of cur.neighbors) {
    if (!visited.has(nid)) {
      visited.add(nid);
      queue.push(nid);
    }
  }
}

assert.strictEqual(errors, 0, `Waypoint graph has ${errors} collision/edge error(s)`);
assert.strictEqual(visited.size, BOT_WAYPOINTS.length, `Only ${visited.size}/${BOT_WAYPOINTS.length} waypoints reachable from w_spawn`);
console.log(`[PASS] Waypoints validated: ${BOT_WAYPOINTS.length}/${BOT_WAYPOINTS.length} reachable, 0 errors`);
