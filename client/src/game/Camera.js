import * as THREE from 'three';
import { DEFAULT_FOV, PHYSICS, WEAPONS, clamp } from '@shared/constants.js';

export class FPSCamera {
  constructor(width = window.innerWidth, height = window.innerHeight) {
    this.camera = new THREE.PerspectiveCamera(DEFAULT_FOV, width / Math.max(1, height), 0.08, 280);
    this.camera.rotation.order = 'YXZ';

    this.yaw = -Math.PI / 2;
    this.pitch = 0;
    this.eyeHeight = PHYSICS.STAND_EYE_HEIGHT;
    this.recoilPitchOffset = 0;
    this.recoilYawOffset = 0;
    this.shakeTimer = 0;
    this.shakeAmp = 0;
    this.bobTimer = 0;
    this.currentFov = DEFAULT_FOV;
    this.menuOrbitAngle = 0;
  }

  setAspect(width, height) {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  setAngles(yaw, pitch) {
    this.yaw = yaw;
    this.pitch = clamp(pitch, PHYSICS.MIN_PITCH, PHYSICS.MAX_PITCH);
  }

  addRecoil(weaponId) {
    const w = WEAPONS[weaponId] || WEAPONS.rifle;
    this.recoilPitchOffset = clamp(this.recoilPitchOffset + w.recoilPitch, 0, 0.16);
    this.recoilYawOffset += (Math.random() - 0.5) * w.recoilYaw;
    this.shakeTimer = Math.max(this.shakeTimer, weaponId === 'shotgun' ? 0.14 : 0.06);
    this.shakeAmp = Math.max(this.shakeAmp, weaponId === 'shotgun' ? 0.035 : 0.012);
  }

  addDamageShake() {
    this.shakeTimer = Math.max(this.shakeTimer, 0.18);
    this.shakeAmp = Math.max(this.shakeAmp, 0.04);
  }

  updateMenuOrbit(dt) {
    this.menuOrbitAngle += dt * 0.11;
    const r = 18.5;
    const cx = Math.cos(this.menuOrbitAngle) * r;
    const cz = Math.sin(this.menuOrbitAngle) * 11.5 - 1.5;
    const cy = 6.2 + Math.sin(this.menuOrbitAngle * 1.4) * 1.2;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(0, 1.8, -0.5);
    if (Math.abs(this.currentFov - 62) > 0.2) {
      this.currentFov += (62 - this.currentFov) * Math.min(1, dt * 4);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
  }

  updateFirstPerson(dt, { x, y, z, targetEyeHeight, speed, grounded, sprinting, ads, activeWeapon, alive }) {
    // Smooth crouch camera height transition
    this.eyeHeight += (targetEyeHeight - this.eyeHeight) * Math.min(1, dt * 14);

    // Decay recoil kick
    this.recoilPitchOffset += (0 - this.recoilPitchOffset) * Math.min(1, dt * 12);
    this.recoilYawOffset += (0 - this.recoilYawOffset) * Math.min(1, dt * 14);

    // Head bob when moving on ground
    let bobY = 0;
    let bobX = 0;
    if (alive && grounded && speed > 0.5) {
      const rate = sprinting ? 13 : 9;
      this.bobTimer += dt * rate * Math.min(1.2, speed / 5.5);
      const amp = ads ? 0.012 : sprinting ? 0.048 : 0.028;
      bobY = Math.sin(this.bobTimer * 2) * amp;
      bobX = Math.cos(this.bobTimer) * amp * 0.65;
    }

    // Impact shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const f = this.shakeTimer / 0.14;
      shakeX = (Math.random() - 0.5) * this.shakeAmp * f;
      shakeY = (Math.random() - 0.5) * this.shakeAmp * f;
    } else {
      this.shakeAmp = 0;
    }

    // Smooth ADS & sprint FOV
    const weapon = WEAPONS[activeWeapon] || WEAPONS.rifle;
    const goalFov = ads && alive ? weapon.adsFov : sprinting && alive ? DEFAULT_FOV + 4.5 : DEFAULT_FOV;
    if (Math.abs(this.currentFov - goalFov) > 0.05) {
      this.currentFov += (goalFov - this.currentFov) * Math.min(1, dt * 14);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    if (!alive) {
      // Dramatic low death angle looking slightly skyward
      this.camera.position.set(x, y + 0.55, z);
      this.camera.rotation.set(clamp(this.pitch * 0.3 + 0.25, -0.4, 0.8), this.yaw, 0.35);
      return;
    }

    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    this.camera.position.set(
      x + rightX * bobX,
      y + this.eyeHeight + bobY,
      z + rightZ * bobX
    );

    const effPitch = clamp(this.pitch + this.recoilPitchOffset + shakeY, PHYSICS.MIN_PITCH, PHYSICS.MAX_PITCH);
    const effYaw = this.yaw + this.recoilYawOffset + shakeX;
    this.camera.rotation.set(effPitch, effYaw, 0);
  }
}
