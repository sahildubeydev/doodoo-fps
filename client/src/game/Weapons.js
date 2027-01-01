import * as THREE from 'three';
import { WEAPONS, clamp } from '@shared/constants.js';

export class WeaponView {
  constructor(camera) {
    this.camera = camera;
    this.root = new THREE.Group();
    // Attach directly to FPS camera
    this.camera.add(this.root);

    this.models = {
      rifle: this._buildRifle(),
      shotgun: this._buildShotgun(),
      pistol: this._buildPistol(),
    };

    for (const key of Object.keys(this.models)) {
      this.models[key].group.visible = false;
      this.root.add(this.models[key].group);
    }

    this.activeWeapon = 'rifle';
    this.models.rifle.group.visible = true;

    // Animation state
    this.swayX = 0;
    this.swayY = 0;
    this.bobTime = 0;
    this.recoilZ = 0;
    this.recoilPitch = 0;
    this.adsAmount = 0;
    this.flashTimer = 0;
    this.reloadProgress = 0; // 0 = not reloading, 0..1
    this.reloading = false;
    this.reloadDuration = 1.5;
    this.reloadElapsed = 0;
    this.switchTimer = 0;
    this.switchDuration = 0.28;
    this.pendingModel = null;
    this.pumpTimer = 0;
    this.slideKick = 0;

    // Hip & ADS local rest transforms per weapon
    this.poses = {
      rifle: {
        hipPos: new THREE.Vector3(0.24, -0.23, -0.44),
        adsPos: new THREE.Vector3(0.0, -0.155, -0.32),
        hipRot: new THREE.Euler(0, 0.03, 0),
        muzzleLocal: new THREE.Vector3(0, 0.035, -0.58),
      },
      shotgun: {
        hipPos: new THREE.Vector3(0.25, -0.24, -0.42),
        adsPos: new THREE.Vector3(0.0, -0.16, -0.32),
        hipRot: new THREE.Euler(0, 0.025, 0),
        muzzleLocal: new THREE.Vector3(0, 0.04, -0.64),
      },
      pistol: {
        hipPos: new THREE.Vector3(0.22, -0.21, -0.34),
        adsPos: new THREE.Vector3(0.0, -0.135, -0.26),
        hipRot: new THREE.Euler(0, 0.02, 0),
        muzzleLocal: new THREE.Vector3(0, 0.048, -0.24),
      },
    };
  }

  _createMuzzleFlash() {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffd275,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), mat);
    const fin1 = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.065), mat);
    const fin2 = fin1.clone();
    fin2.rotation.z = Math.PI / 2;
    const fin3 = fin1.clone();
    fin3.rotation.z = Math.PI / 4;
    const fin4 = fin1.clone();
    fin4.rotation.z = -Math.PI / 4;
    g.add(core, fin1, fin2, fin3, fin4);
    g.visible = false;
    return g;
  }

  _buildRifle() {
    const group = new THREE.Group();
    const gunMetal = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.36, metalness: 0.78 });
    const polymer = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.72, metalness: 0.15 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x7b4c2d, roughness: 0.65, metalness: 0.05 });
    const accent = new THREE.MeshStandardMaterial({ color: 0xff6b2b, roughness: 0.4, metalness: 0.25 });
    const sightGlass = new THREE.MeshBasicMaterial({ color: 0x3ef0a5, transparent: true, opacity: 0.32, side: THREE.DoubleSide });

    // Receiver
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.075, 0.36), gunMetal);
    group.add(body);
    // Upper dust cover
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.025, 0.32), polymer);
    top.position.set(0, 0.044, 0.01);
    group.add(top);
    // Wood handguard (AK-inspired GGM look!)
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.056, 0.2), wood);
    guard.position.set(0, 0.002, -0.25);
    group.add(guard);
    // Barrel
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.32, 8), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.022, -0.44);
    group.add(barrel);
    // Gas tube
    const gas = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.2, 8), gunMetal);
    gas.rotation.x = Math.PI / 2;
    gas.position.set(0, 0.048, -0.28);
    group.add(gas);
    // Muzzle brake
    const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.055, 8), gunMetal);
    brake.rotation.x = Math.PI / 2;
    brake.position.set(0, 0.022, -0.58);
    group.add(brake);
    // Curved mag (movable during reload)
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.14, 0.064), polymer);
    mag.position.set(0, -0.092, -0.08);
    mag.rotation.x = 0.26;
    group.add(mag);
    // Pistol grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.11, 0.048), wood);
    grip.position.set(0, -0.075, 0.11);
    grip.rotation.x = -0.32;
    group.add(grip);
    // Stock
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.07, 0.24), wood);
    stock.position.set(0, -0.022, 0.28);
    stock.rotation.x = -0.08;
    group.add(stock);
    // Accent tactical stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.01, 0.1), accent);
    stripe.position.set(0, 0.012, -0.04);
    group.add(stripe);
    // Reflex sight housing
    const opticBase = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.016, 0.075), polymer);
    opticBase.position.set(0, 0.062, 0.02);
    const opticFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.036, 0.045), polymer);
    opticFrameL.position.set(-0.02, 0.082, 0.02);
    const opticFrameR = opticFrameL.clone();
    opticFrameR.position.x = 0.02;
    const opticLens = new THREE.Mesh(new THREE.PlaneGeometry(0.034, 0.03), sightGlass);
    opticLens.position.set(0, 0.082, 0.02);
    const redDot = new THREE.Mesh(new THREE.CircleGeometry(0.0028, 8), new THREE.MeshBasicMaterial({ color: 0xff5a2c }));
    redDot.position.set(0, 0.082, 0.019);
    group.add(opticBase, opticFrameL, opticFrameR, opticLens, redDot);

    // Front iron post
    const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.036, 0.016), gunMetal);
    frontPost.position.set(0, 0.048, -0.52);
    group.add(frontPost);

    // First-person forearms angled naturally from lower corners
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc28e67, roughness: 0.78 });
    const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.048, 0.075), skinMat);
    leftHand.position.set(-0.024, -0.036, -0.22);
    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.068, 0.34), sleeveMat);
    leftArm.position.set(-0.135, -0.105, -0.09);
    leftArm.rotation.set(0.24, -0.62, 0.14);
    const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.055, 0.068), skinMat);
    rightHand.position.set(0.02, -0.068, 0.11);
    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.072, 0.28), sleeveMat);
    rightArm.position.set(0.088, -0.125, 0.23);
    rightArm.rotation.set(0.28, 0.28, -0.1);
    group.add(leftHand, leftArm, rightHand, rightArm);

    const flash = this._createMuzzleFlash();
    flash.position.set(0, 0.024, -0.64);
    flash.scale.setScalar(1.0);
    group.add(flash);

    return { group, mag, flash, magRestY: -0.092 };
  }

  _buildShotgun() {
    const group = new THREE.Group();
    const gunMetal = new THREE.MeshStandardMaterial({ color: 0x24272b, roughness: 0.34, metalness: 0.82 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x6f3e22, roughness: 0.62 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xd4a644, roughness: 0.35, metalness: 0.78 });

    // Receiver
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.078, 0.28), gunMetal);
    group.add(body);
    // Heavy barrel
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.56, 10), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.028, -0.38);
    group.add(barrel);
    // Under-barrel shell tube
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.44, 10), gunMetal);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, -0.008, -0.32);
    group.add(tube);
    // Pump forend (animates back and forth!)
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.056, 0.18), wood);
    pump.position.set(0, -0.01, -0.31);
    group.add(pump);
    // Brass front bead sight
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), brass);
    bead.position.set(0, 0.054, -0.62);
    group.add(bead);
    // Rear notch
    const rear = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.015, 0.02), gunMetal);
    rear.position.set(0, 0.046, 0.06);
    group.add(rear);
    // Stock
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.09, 0.3), wood);
    stock.position.set(0, -0.032, 0.25);
    stock.rotation.x = -0.14;
    group.add(stock);
    // Side shell saddle accents
    for (let i = 0; i < 3; i++) {
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.045, 8), new THREE.MeshStandardMaterial({ color: 0xba2b25, roughness: 0.45 }));
      shell.position.set(-0.038, 0.0, -0.06 + i * 0.028);
      group.add(shell);
    }
    // Forearms
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc28e67, roughness: 0.78 });
    const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.048, 0.09), skinMat);
    leftHand.position.set(-0.018, -0.032, -0.3);
    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.072, 0.34), sleeveMat);
    leftArm.position.set(-0.088, -0.115, -0.14);
    leftArm.rotation.set(0.32, -0.25, 0.14);
    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.072, 0.26), sleeveMat);
    rightArm.position.set(0.075, -0.125, 0.2);
    rightArm.rotation.set(0.28, 0.2, -0.1);
    group.add(leftHand, leftArm, rightArm);

    const flash = this._createMuzzleFlash();
    flash.position.set(0, 0.032, -0.7);
    flash.scale.setScalar(1.65);
    group.add(flash);

    return { group, pump, pumpRestZ: -0.31, flash };
  }

  _buildPistol() {
    const group = new THREE.Group();
    const gunMetal = new THREE.MeshStandardMaterial({ color: 0x2e343d, roughness: 0.32, metalness: 0.8 });
    const polymer = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.72, metalness: 0.15 });
    const dotMat = new THREE.MeshBasicMaterial({ color: 0x4dff9e });

    // Lower frame
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.038, 0.21), polymer);
    group.add(frame);
    // Moving slide
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.04, 0.21), gunMetal);
    slide.position.set(0, 0.036, 0);
    group.add(slide);
    // Barrel tip
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.045, 8), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.036, -0.12);
    group.add(barrel);
    // Grip + mag base
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.12, 0.056), polymer);
    grip.position.set(0, -0.068, 0.065);
    grip.rotation.x = -0.22;
    group.add(grip);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.028, 0.048), gunMetal);
    mag.position.set(0, -0.128, 0.078);
    mag.rotation.x = -0.22;
    group.add(mag);
    // Night sight dots
    const d1 = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 6, 6), dotMat);
    d1.position.set(-0.01, 0.06, 0.098);
    const d2 = d1.clone();
    d2.position.x = 0.01;
    const df = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.01, 0.008), new THREE.MeshBasicMaterial({ color: 0xff6b2b }));
    df.position.set(0, 0.06, -0.098);
    group.add(d1, d2, df);

    // Hands gripping pistol
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc28e67, roughness: 0.78 });
    const hands = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.072, 0.08), skinMat);
    hands.position.set(0, -0.065, 0.075);
    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.066, 0.24), sleeveMat);
    rightArm.position.set(0.05, -0.125, 0.21);
    rightArm.rotation.set(0.32, 0.16, 0);
    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.064, 0.24), sleeveMat);
    leftArm.position.set(-0.052, -0.128, 0.21);
    leftArm.rotation.set(0.32, -0.18, 0);
    group.add(hands, rightArm, leftArm);

    const flash = this._createMuzzleFlash();
    flash.position.set(0, 0.04, -0.18);
    flash.scale.setScalar(0.85);
    group.add(flash);

    return { group, slide, mag, magRestY: -0.128, slideRestZ: 0, flash };
  }

  switchWeapon(weaponId, durationMs = 300) {
    if (weaponId === this.activeWeapon && this.switchTimer <= 0) return;
    this.reloading = false;
    this.reloadProgress = 0;
    this.pendingModel = weaponId;
    this.switchDuration = Math.max(0.18, durationMs / 1000);
    this.switchTimer = this.switchDuration;
  }

  triggerFire(weaponId) {
    const w = WEAPONS[weaponId] || WEAPONS.rifle;
    this.recoilZ = Math.min(0.18, this.recoilZ + w.recoilKick * 0.55);
    this.recoilPitch = Math.min(0.24, this.recoilPitch + w.recoilKick * 1.15);
    this.flashTimer = weaponId === 'shotgun' ? 0.075 : 0.05;
    if (weaponId === 'shotgun') {
      this.pumpTimer = 0.45;
    } else if (weaponId === 'pistol') {
      this.slideKick = 0.055;
    }
    const m = this.models[this.activeWeapon];
    if (m?.flash) {
      m.flash.visible = true;
      m.flash.rotation.z = Math.random() * Math.PI * 2;
      m.flash.scale.setScalar((weaponId === 'shotgun' ? 1.7 : weaponId === 'rifle' ? 1.05 : 0.85) * (0.85 + Math.random() * 0.35));
    }
  }

  triggerReload(durationMs) {
    this.reloading = true;
    this.reloadDuration = Math.max(0.4, durationMs / 1000);
    this.reloadElapsed = 0;
  }

  cancelReload() {
    this.reloading = false;
    this.reloadElapsed = 0;
    this.reloadProgress = 0;
  }

  addLookSway(dx, dy) {
    this.swayX = clamp(this.swayX - dx * 0.00055, -0.045, 0.045);
    this.swayY = clamp(this.swayY + dy * 0.00045, -0.035, 0.035);
  }

  getMuzzleWorldPosition(out = new THREE.Vector3()) {
    const pose = this.poses[this.activeWeapon] || this.poses.rifle;
    const model = this.models[this.activeWeapon];
    if (model?.flash) {
      return model.flash.getWorldPosition(out);
    }
    out.copy(pose.muzzleLocal);
    this.root.localToWorld(out);
    return out;
  }

  update(dt, { speed = 0, grounded = true, sprinting = false, ads = false, alive = true, timeSec = 0 }) {
    this.root.visible = alive;
    if (!alive) return;

    // Weapon switching dip & swap
    let switchDip = 0;
    if (this.switchTimer > 0) {
      this.switchTimer = Math.max(0, this.switchTimer - dt);
      const t = 1 - this.switchTimer / this.switchDuration;
      if (this.pendingModel && t >= 0.45) {
        this.models[this.activeWeapon].group.visible = false;
        this.activeWeapon = this.pendingModel;
        this.models[this.activeWeapon].group.visible = true;
        this.pendingModel = null;
      }
      switchDip = Math.sin(t * Math.PI) * 0.28;
    }

    // Smooth ADS lerp
    const targetAds = ads && !this.reloading && !sprinting && this.switchTimer <= 0 ? 1 : 0;
    this.adsAmount += (targetAds - this.adsAmount) * Math.min(1, dt * 14);

    // Decay sway & recoil
    this.swayX += (0 - this.swayX) * Math.min(1, dt * 10);
    this.swayY += (0 - this.swayY) * Math.min(1, dt * 10);
    this.recoilZ += (0 - this.recoilZ) * Math.min(1, dt * 16);
    this.recoilPitch += (0 - this.recoilPitch) * Math.min(1, dt * 14);

    // Muzzle flash timer
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) {
        for (const k of Object.keys(this.models)) {
          if (this.models[k].flash) this.models[k].flash.visible = false;
        }
      }
    }

    // Reload animation
    let reloadDrop = 0;
    let reloadTilt = 0;
    let magDrop = 0;
    if (this.reloading) {
      this.reloadElapsed += dt;
      const p = clamp(this.reloadElapsed / this.reloadDuration, 0, 1);
      this.reloadProgress = p;
      const wave = Math.sin(p * Math.PI);
      reloadDrop = wave * 0.14;
      reloadTilt = wave * 0.55;
      magDrop = p > 0.18 && p < 0.78 ? Math.sin(((p - 0.18) / 0.6) * Math.PI) * 0.15 : 0;
      if (p >= 1) {
        this.reloading = false;
        this.reloadProgress = 0;
      }
    }

    // Shotgun pump rack & pistol slide animation
    const activeModel = this.models[this.activeWeapon];
    if (this.activeWeapon === 'shotgun' && activeModel.pump) {
      let pumpOff = 0;
      if (this.pumpTimer > 0) {
        this.pumpTimer = Math.max(0, this.pumpTimer - dt);
        const pt = 1 - this.pumpTimer / 0.45;
        if (pt > 0.25 && pt < 0.85) {
          pumpOff = Math.sin(((pt - 0.25) / 0.6) * Math.PI) * 0.12;
        }
      }
      activeModel.pump.position.z = activeModel.pumpRestZ + pumpOff;
    }
    if (this.activeWeapon === 'pistol' && activeModel.slide) {
      this.slideKick += (0 - this.slideKick) * Math.min(1, dt * 22);
      activeModel.slide.position.z = activeModel.slideRestZ + this.slideKick;
    }
    if (activeModel.mag && activeModel.magRestY !== undefined) {
      activeModel.mag.position.y = activeModel.magRestY - magDrop;
    }

    // Bobbing & idle breath
    const moveFactor = grounded ? clamp(speed / 5.5, 0, 1.35) : 0;
    this.bobTime += dt * (sprinting ? 12.5 : 8.5) * Math.max(0.25, moveFactor);
    const bobAmp = (1 - this.adsAmount * 0.78);
    const bobX = Math.sin(this.bobTime) * 0.012 * moveFactor * bobAmp;
    const bobY = Math.abs(Math.cos(this.bobTime)) * 0.014 * moveFactor * bobAmp;
    const idleX = Math.sin(timeSec * 1.4) * 0.0028 * bobAmp;
    const idleY = Math.cos(timeSec * 2.1) * 0.0024 * bobAmp;

    const pose = this.poses[this.activeWeapon] || this.poses.rifle;
    this.root.position.lerpVectors(pose.hipPos, pose.adsPos, this.adsAmount);
    this.root.position.x += this.swayX * bobAmp + bobX + idleX;
    this.root.position.y += this.swayY * bobAmp - bobY + idleY - switchDip - reloadDrop;
    this.root.position.z += this.recoilZ;

    const sprintYaw = sprinting && !this.reloading ? 0.36 * (1 - this.adsAmount) : 0;
    const sprintRoll = sprinting && !this.reloading ? -0.18 * (1 - this.adsAmount) : 0;
    this.root.rotation.set(
      pose.hipRot.x * (1 - this.adsAmount) + this.recoilPitch - switchDip * 0.8 + reloadTilt * 0.35,
      pose.hipRot.y * (1 - this.adsAmount) + sprintYaw,
      reloadTilt * 0.65 + sprintRoll - this.swayX * 2.2
    );
  }

  dispose() {
    this.camera.remove(this.root);
    this.root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
