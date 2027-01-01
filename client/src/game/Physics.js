// Client-side physics prediction wrapper using exact shared collision logic
import { stepPlayerMovement } from '@shared/collision.js';
import { PHYSICS } from '@shared/constants.js';

export class ClientPhysics {
  constructor() {
    this.state = {
      x: -20.8,
      y: 0.14,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      grounded: true,
      crouched: false,
      sprinting: false,
      eyeHeight: PHYSICS.STAND_EYE_HEIGHT,
      activeWeapon: 'rifle',
    };
    this.history = []; // { seq, dt, input }
  }

  reset(playerState) {
    this.state = {
      x: playerState.x,
      y: playerState.y,
      z: playerState.z,
      vx: playerState.vx || 0,
      vy: playerState.vy || 0,
      vz: playerState.vz || 0,
      grounded: !!playerState.grounded,
      crouched: !!playerState.crouched,
      sprinting: !!playerState.sprinting,
      eyeHeight: playerState.crouched ? PHYSICS.CROUCH_EYE_HEIGHT : PHYSICS.STAND_EYE_HEIGHT,
      activeWeapon: playerState.activeWeapon || 'rifle',
    };
    this.history.length = 0;
  }

  step(seq, input, dt, activeWeapon) {
    this.state.activeWeapon = activeWeapon || this.state.activeWeapon;
    const next = stepPlayerMovement(this.state, input, dt);
    this.state = { ...this.state, ...next };
    this.history.push({ seq, dt, input: { ...input }, weapon: this.state.activeWeapon });
    if (this.history.length > 90) {
      this.history.shift();
    }
    return next;
  }

  reconcile(serverPlayer, maxDesync = 1.6) {
    if (!serverPlayer) return;
    const ackSeq = serverPlayer.lastInputSeq || 0;
    // Remove acknowledged inputs
    while (this.history.length > 0 && this.history[0].seq <= ackSeq) {
      this.history.shift();
    }

    // Re-simulate unacknowledged inputs starting from authoritative server state
    let sim = {
      x: serverPlayer.x,
      y: serverPlayer.y,
      z: serverPlayer.z,
      vx: serverPlayer.vx || 0,
      vy: serverPlayer.vy || 0,
      vz: serverPlayer.vz || 0,
      grounded: !!serverPlayer.grounded,
      crouched: !!serverPlayer.crouched,
      sprinting: !!serverPlayer.sprinting,
      eyeHeight: serverPlayer.crouched ? PHYSICS.CROUCH_EYE_HEIGHT : PHYSICS.STAND_EYE_HEIGHT,
      activeWeapon: serverPlayer.activeWeapon || this.state.activeWeapon,
    };

    for (let i = 0; i < this.history.length; i++) {
      const h = this.history[i];
      sim.activeWeapon = h.weapon;
      const moved = stepPlayerMovement(sim, h.input, h.dt);
      sim = { ...sim, ...moved };
    }

    const err = Math.hypot(sim.x - this.state.x, sim.y - this.state.y, sim.z - this.state.z);
    if (err > maxDesync) {
      // Hard snap on large desync (e.g. respawn or anti-cheat correction)
      this.state = sim;
    } else if (err > 0.02) {
      // Gentle smoothing to eliminate micro-jitter
      const blend = 0.25;
      this.state.x += (sim.x - this.state.x) * blend;
      this.state.y += (sim.y - this.state.y) * blend;
      this.state.z += (sim.z - this.state.z) * blend;
      this.state.vx = sim.vx;
      this.state.vy = sim.vy;
      this.state.vz = sim.vz;
      this.state.grounded = sim.grounded;
      this.state.crouched = sim.crouched;
      this.state.eyeHeight = sim.eyeHeight;
    }
  }
}
