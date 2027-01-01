import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { WEAPONS, clamp } from '@shared/constants.js';

const AK47_GLB_URL = '/assets/models/ak47_viewmodel.glb';

export class WeaponView {
  constructor(vmCamera, worldCamera, maxAnisotropy = 4) {
    this.camera = vmCamera;
    this.worldCamera = worldCamera;
    this.maxAnisotropy = Math.min(8, maxAnisotropy || 4);
    this.root = new THREE.Group();
    this.camera.add(this.root);

    // Pre-allocated scratch vectors (zero per-frame GC allocations)
    this._scratchVec = new THREE.Vector3();

    this.rifleInfo = {
      loaded: false,
      error: null,
      triangles: 0,
      hasBaseColor: false,
      hasMetallicRoughness: false,
      meshNames: [],
    };

    // Slot 1 uses the supplied GLB exclusively (no procedural fallback).
    this.models = {
      rifle: this._createRifleSlot(),
      shotgun: this._buildShotgun(),
      pistol: this._buildPistol(),
    };

    for (const key of Object.keys(this.models)) {
      this.models[key].group.visible = false;
      this.models[key].group.traverse((obj) => {
        obj.frustumCulled = false;
      });
      this.root.add(this.models[key].group);
    }

    this.activeWeapon = 'rifle';
    this.models.rifle.group.visible = true;

    // Animation state (spring-damped sway, bob, recoil, ADS, reload, equip)
    this.swayX = 0;
    this.swayY = 0;
    this.swayVelX = 0;
    this.swayVelY = 0;
    this.swayRotX = 0;
    this.swayRotY = 0;
    this.bobTime = 0;
    this.bobWeight = 0;
    this.recoilZ = 0;
    this.recoilPitch = 0;
    this.recoilRoll = 0;
    this.adsAmount = 0;
    this.flashTimer = 0;
    this.reloadProgress = 0;
    this.reloading = false;
    this.reloadDuration = 1.5;
    this.reloadElapsed = 0;
    this.switchTimer = 0;
    this.switchDuration = 0.28;
    this.pendingModel = null;
    this.pumpTimer = 0;
    this.slideKick = 0;

    // CS2-style lower-center viewmodel framing poses (barrel aligned forward down -Z)
    this.poses = {
      rifle: {
        hipPos: new THREE.Vector3(0.145, -0.235, -0.415),
        adsPos: new THREE.Vector3(-0.012, -0.205, -0.42),
        hipRot: new THREE.Euler(0.015, 0.04, -0.015),
        muzzleLocal: new THREE.Vector3(0.002, 0.122, -0.455),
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

    this._loadAk47Viewmodel();
  }

  _createMuzzleFlash() {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffd275,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), mat);
    const fin1 = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.058), mat);
    const fin2 = fin1.clone();
    fin2.rotation.z = Math.PI / 2;
    const fin3 = fin1.clone();
    fin3.rotation.z = Math.PI / 4;
    const fin4 = fin1.clone();
    fin4.rotation.z = -Math.PI / 4;
    g.add(core, fin1, fin2, fin3, fin4);
    g.visible = false;
    g.traverse((o) => {
      o.frustumCulled = false;
    });
    return g;
  }

  _createRifleSlot() {
    const group = new THREE.Group();
    group.name = 'ak47_slot_root';

    const flash = this._createMuzzleFlash();
    // Exact AK-47 bore tip after 0.88 scale and +0.062 rad Y alignment
    flash.position.set(0.002, 0.122, -0.455);
    flash.scale.setScalar(1.05);
    group.add(flash);

    return { group, flash, gltfScene: null };
  }

  _loadAk47Viewmodel() {
    const loader = new GLTFLoader();
    loader.load(
      AK47_GLB_URL,
      (gltf) => {
        const model = gltf.scene;
        // Scale preserving exact supplied silhouette & proportions (~0.88m viewmodel length)
        // Align natural +3.5° right yaw in the GLB straight down -Z
        const scale = 0.88;
        model.scale.setScalar(scale);
        model.rotation.y = 0.062;

        let tris = 0;
        let hasBaseColor = false;
        let hasMR = false;
        const meshNames = [];

        model.traverse((obj) => {
          obj.frustumCulled = false;
          if (obj.isMesh) {
            obj.castShadow = false;
            obj.receiveShadow = false;
            meshNames.push(obj.name || 'mesh');
            if (obj.geometry?.index) {
              tris += Math.round(obj.geometry.index.count / 3);
            } else if (obj.geometry?.attributes?.position) {
              tris += Math.round(obj.geometry.attributes.position.count / 3);
            }
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const mat of mats) {
              if (!mat) continue;
              if (mat.map) {
                mat.map.colorSpace = THREE.SRGBColorSpace;
                mat.map.anisotropy = this.maxAnisotropy;
                mat.map.generateMipmaps = true;
                mat.map.needsUpdate = true;
                hasBaseColor = true;
              }
              if (mat.roughnessMap) {
                mat.roughnessMap.anisotropy = this.maxAnisotropy;
                mat.roughnessMap.needsUpdate = true;
                hasMR = true;
              }
              if (mat.metalnessMap) {
                mat.metalnessMap.anisotropy = this.maxAnisotropy;
                mat.metalnessMap.needsUpdate = true;
                hasMR = true;
              }
              if ('envMapIntensity' in mat) {
                mat.envMapIntensity = 0.72;
              }
              mat.needsUpdate = true;
            }
          }
        });

        this.models.rifle.gltfScene = model;
        this.models.rifle.group.add(model);

        this.rifleInfo = {
          loaded: true,
          error: null,
          triangles: tris,
          hasBaseColor,
          hasMetallicRoughness: hasMR,
          meshNames,
        };
      },
      undefined,
      (err) => {
        console.error('[WeaponView] Failed to load AK-47 GLB:', err);
        this.rifleInfo.error = err?.message || 'Failed to load ak47_viewmodel.glb';
      }
    );
  }

  _buildShotgun() {
    const group = new THREE.Group();
    const gunMetal = new THREE.MeshStandardMaterial({ color: 0x24272b, roughness: 0.34, metalness: 0.82 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x6f3e22, roughness: 0.62 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xd4a644, roughness: 0.35, metalness: 0.78 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.078, 0.28), gunMetal);
    group.add(body);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.56, 10), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.028, -0.38);
    group.add(barrel);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.44, 10), gunMetal);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, -0.008, -0.32);
    group.add(tube);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.056, 0.18), wood);
    pump.position.set(0, -0.01, -0.31);
    group.add(pump);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), brass);
    bead.position.set(0, 0.054, -0.62);
    group.add(bead);
    const rear = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.015, 0.02), gunMetal);
    rear.position.set(0, 0.046, 0.06);
    group.add(rear);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.09, 0.3), wood);
    stock.position.set(0, -0.032, 0.25);
    stock.rotation.x = -0.14;
    group.add(stock);
    for (let i = 0; i < 3; i++) {
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.045, 8), new THREE.MeshStandardMaterial({ color: 0xba2b25, roughness: 0.45 }));
      shell.position.set(-0.038, 0.0, -0.06 + i * 0.028);
      group.add(shell);
    }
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

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.038, 0.21), polymer);
    group.add(frame);
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.04, 0.21), gunMetal);
    slide.position.set(0, 0.036, 0);
    group.add(slide);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.045, 8), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.036, -0.12);
    group.add(barrel);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.12, 0.056), polymer);
    grip.position.set(0, -0.068, 0.065);
    grip.rotation.x = -0.22;
    group.add(grip);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.028, 0.048), gunMetal);
    mag.position.set(0, -0.128, 0.078);
    mag.rotation.x = -0.22;
    group.add(mag);
    const d1 = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 6, 6), dotMat);
    d1.position.set(-0.01, 0.06, 0.098);
    const d2 = d1.clone();
    d2.position.x = 0.01;
    const df = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.01, 0.008), new THREE.MeshBasicMaterial({ color: 0xff6b2b }));
    df.position.set(0, 0.06, -0.098);
    group.add(d1, d2, df);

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
    this.recoilZ = Math.min(0.16, this.recoilZ + w.recoilKick * 0.58);
    this.recoilPitch = Math.min(0.22, this.recoilPitch + w.recoilKick * 1.1);
    this.recoilRoll = clamp(this.recoilRoll + (Math.random() - 0.5) * 0.045, -0.06, 0.06);
    this.flashTimer = weaponId === 'shotgun' ? 0.075 : 0.055;
    if (weaponId === 'shotgun') {
      this.pumpTimer = 0.45;
    } else if (weaponId === 'pistol') {
      this.slideKick = 0.055;
    }
    const m = this.models[this.activeWeapon];
    if (m?.flash) {
      m.flash.visible = true;
      m.flash.rotation.z = Math.random() * Math.PI * 2;
      m.flash.scale.setScalar((weaponId === 'shotgun' ? 1.7 : weaponId === 'rifle' ? 1.15 : 0.85) * (0.88 + Math.random() * 0.3));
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
    this.swayVelX = clamp(this.swayVelX - dx * 0.0022, -0.25, 0.25);
    this.swayVelY = clamp(this.swayVelY + dy * 0.0018, -0.2, 0.2);
    this.swayRotY = clamp(this.swayRotY - dx * 0.0007, -0.075, 0.075);
    this.swayRotX = clamp(this.swayRotX - dy * 0.00055, -0.055, 0.055);
  }

  getMuzzleWorldPosition(out = new THREE.Vector3()) {
    const model = this.models[this.activeWeapon];
    if (model?.flash) {
      model.flash.getWorldPosition(this._scratchVec);
      // Convert from vmCamera local space to worldCamera world space so tracers emit from barrel tip
      this.camera.worldToLocal(this._scratchVec);
      out.copy(this._scratchVec);
      if (this.worldCamera) {
        this.worldCamera.localToWorld(out);
      }
      return out;
    }
    const pose = this.poses[this.activeWeapon] || this.poses.rifle;
    out.copy(pose.muzzleLocal);
    if (this.worldCamera) this.worldCamera.localToWorld(out);
    return out;
  }

  update(dt, { speed = 0, grounded = true, sprinting = false, ads = false, alive = true, timeSec = 0 }) {
    this.root.visible = alive;
    if (!alive) return;

    // Weapon switch equip pull-up / dip
    let switchDip = 0;
    let switchPitch = 0;
    if (this.switchTimer > 0) {
      this.switchTimer = Math.max(0, this.switchTimer - dt);
      const t = 1 - this.switchTimer / this.switchDuration;
      if (this.pendingModel && t >= 0.45) {
        this.models[this.activeWeapon].group.visible = false;
        this.activeWeapon = this.pendingModel;
        this.models[this.activeWeapon].group.visible = true;
        this.pendingModel = null;
      }
      const wave = Math.sin(t * Math.PI);
      switchDip = wave * 0.28;
      switchPitch = -wave * 0.45;
    }

    // Smooth ADS lerp
    const targetAds = ads && !this.reloading && !sprinting && this.switchTimer <= 0 ? 1 : 0;
    this.adsAmount += (targetAds - this.adsAmount) * Math.min(1, dt * 14);

    // Spring-damped mouse sway
    const stiffness = 120;
    const damping = 16;
    this.swayVelX += (-stiffness * this.swayX - damping * this.swayVelX) * dt;
    this.swayVelY += (-stiffness * this.swayY - damping * this.swayVelY) * dt;
    this.swayX = clamp(this.swayX + this.swayVelX * dt, -0.048, 0.048);
    this.swayY = clamp(this.swayY + this.swayVelY * dt, -0.036, 0.036);
    this.swayRotX += (0 - this.swayRotX) * Math.min(1, dt * 12);
    this.swayRotY += (0 - this.swayRotY) * Math.min(1, dt * 12);

    // Fast recoil recovery
    this.recoilZ += (0 - this.recoilZ) * Math.min(1, dt * 18);
    this.recoilPitch += (0 - this.recoilPitch) * Math.min(1, dt * 16);
    this.recoilRoll += (0 - this.recoilRoll) * Math.min(1, dt * 15);

    // Muzzle flash timer
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) {
        for (const k of Object.keys(this.models)) {
          if (this.models[k].flash) this.models[k].flash.visible = false;
        }
      }
    }

    // Reload dip / tilt animation
    let reloadDrop = 0;
    let reloadTilt = 0;
    let magDrop = 0;
    if (this.reloading) {
      this.reloadElapsed += dt;
      const p = clamp(this.reloadElapsed / this.reloadDuration, 0, 1);
      this.reloadProgress = p;
      const wave = Math.sin(p * Math.PI);
      reloadDrop = wave * 0.16;
      reloadTilt = wave * 0.58;
      magDrop = p > 0.18 && p < 0.78 ? Math.sin(((p - 0.18) / 0.6) * Math.PI) * 0.15 : 0;
      if (p >= 1) {
        this.reloading = false;
        this.reloadProgress = 0;
      }
    }

    // Shotgun pump rack & pistol slide animation (slots 2 & 3 unchanged)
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

    // Velocity-synced figure-eight bob (pauses smoothly while airborne)
    const targetBobWeight = grounded ? clamp(speed / 5.2, 0, 1.35) : 0;
    this.bobWeight += (targetBobWeight - this.bobWeight) * Math.min(1, dt * 10);
    if (grounded && speed > 0.25) {
      this.bobTime += dt * (sprinting ? 12.2 : 8.4) * Math.max(0.4, Math.min(1.3, speed / 5.4));
    }
    const bobAmp = 1 - this.adsAmount * 0.8;
    const bobX = Math.sin(this.bobTime) * 0.011 * this.bobWeight * bobAmp;
    const bobY = Math.sin(this.bobTime * 2) * 0.0085 * this.bobWeight * bobAmp;

    // Subtle idle breathing
    const idleX = Math.sin(timeSec * 1.25) * 0.0022 * bobAmp;
    const idleY = Math.cos(timeSec * 2.0) * 0.0026 * bobAmp;

    const pose = this.poses[this.activeWeapon] || this.poses.rifle;
    this.root.position.lerpVectors(pose.hipPos, pose.adsPos, this.adsAmount);
    this.root.position.x += this.swayX * bobAmp + bobX + idleX;
    this.root.position.y += this.swayY * bobAmp + bobY + idleY - switchDip - reloadDrop;
    this.root.position.z += this.recoilZ;

    const sprintYaw = sprinting && !this.reloading ? 0.28 * (1 - this.adsAmount) : 0;
    const sprintRoll = sprinting && !this.reloading ? -0.14 * (1 - this.adsAmount) : 0;
    this.root.rotation.set(
      pose.hipRot.x * (1 - this.adsAmount) + this.recoilPitch + switchPitch + reloadTilt * 0.28 + this.swayRotX * bobAmp,
      pose.hipRot.y * (1 - this.adsAmount) + sprintYaw + this.swayRotY * bobAmp,
      pose.hipRot.z * (1 - this.adsAmount) + reloadTilt * 0.58 + sprintRoll + this.recoilRoll - this.swayX * 1.8
    );
  }

  dispose() {
    this.camera.remove(this.root);
    this.root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m.map) m.map.dispose();
          if (m.roughnessMap) m.roughnessMap.dispose();
          if (m.metalnessMap) m.metalnessMap.dispose();
          m.dispose();
        }
      }
    });
  }
}
