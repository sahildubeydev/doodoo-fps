import * as THREE from 'three';
import { PHYSICS, lerpAngle } from '@shared/constants.js';

export class RemotePlayerModel {
  constructor(scene, { slot = 'p2', name = 'Opponent' } = {}) {
    this.scene = scene;
    this.slot = slot;
    this.name = name;

    // Distinct high-readability team color schemes: P1 Saffron/Navy vs P2 Teal/Charcoal
    const isP1 = slot === 'p1';
    const vestColor = isP1 ? 0xe86125 : 0x1ba39c;
    const uniformColor = isP1 ? 0x223042 : 0x2b2d34;
    const helmetColor = isP1 ? 0x3b2a22 : 0x1e383b;
    const skinColor = 0xc69065;

    this.root = new THREE.Group();
    this.root.rotation.order = 'YXZ';

    this.bodyPivot = new THREE.Group();
    this.root.add(this.bodyPivot);

    const uniformMat = new THREE.MeshStandardMaterial({ color: uniformColor, roughness: 0.78 });
    const vestMat = new THREE.MeshStandardMaterial({ color: vestColor, roughness: 0.56, metalness: 0.15 });
    const helmetMat = new THREE.MeshStandardMaterial({ color: helmetColor, roughness: 0.45, metalness: 0.25 });
    const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.72 });
    const visorMat = new THREE.MeshStandardMaterial({ color: 0x11151a, roughness: 0.18, metalness: 0.85 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x181a1d, roughness: 0.85 });
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.35, metalness: 0.78 });

    this.hitMaterials = [uniformMat, vestMat, helmetMat, skinMat];

    // Torso
    this.torso = new THREE.Group();
    this.torso.position.set(0, 0.92, 0);
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.28), uniformMat);
    chest.position.y = 0.24;
    chest.castShadow = true;
    chest.receiveShadow = true;
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.32), vestMat);
    vest.position.y = 0.26;
    vest.castShadow = true;
    this.torso.add(chest, vest);
    this.bodyPivot.add(this.torso);

    // Head + tactical helmet & visor (matches PHYSICS.HEAD_RADIUS hitbox!)
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.56, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), skinMat);
    head.position.y = 0.14;
    head.castShadow = true;
    const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.35), helmetMat);
    helmet.position.set(0, 0.24, 0.01);
    helmet.castShadow = true;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.06), visorMat);
    visor.position.set(0, 0.16, -0.155);
    this.headGroup.add(head, helmet, visor);
    this.torso.add(this.headGroup);

    // Right arm holding 3rd-person weapon
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.3, 0.42, 0);
    const rUpper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 0.16), uniformMat);
    rUpper.position.set(0, -0.14, -0.12);
    rUpper.rotation.x = Math.PI / 2 - 0.18;
    rUpper.castShadow = true;
    const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), skinMat);
    rHand.position.set(0, -0.1, -0.34);

    // Simple 3rd-person weapon silhouettes switched by weaponId
    this.weaponMesh = new THREE.Group();
    this.weaponMesh.position.set(-0.04, -0.06, -0.45);
    this.wRifle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.62), gunMat);
    this.wShotgun = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.68), gunMat);
    this.wPistol = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.24), gunMat);
    this.weaponMesh.add(this.wRifle, this.wShotgun, this.wPistol);

    this.flash = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshBasicMaterial({ color: 0xffd275, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending })
    );
    this.flash.position.set(0, 0.02, -0.38);
    this.flash.visible = false;
    this.weaponMesh.add(this.flash);

    this.rightArm.add(rUpper, rHand, this.weaponMesh);
    this.torso.add(this.rightArm);

    // Left support arm
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.3, 0.42, 0);
    const lUpper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 0.16), uniformMat);
    lUpper.position.set(0.04, -0.14, -0.14);
    lUpper.rotation.set(Math.PI / 2 - 0.18, -0.25, 0);
    lUpper.castShadow = true;
    this.leftArm.add(lUpper);
    this.torso.add(this.leftArm);

    // Legs
    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.13, 0.88, 0);
    const lLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.72, 0.2), uniformMat);
    lLegMesh.position.y = -0.36;
    lLegMesh.castShadow = true;
    const lBoot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.28), bootMat);
    lBoot.position.set(0, -0.8, -0.04);
    this.leftLeg.add(lLegMesh, lBoot);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.13, 0.88, 0);
    const rLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.72, 0.2), uniformMat);
    rLegMesh.position.y = -0.36;
    rLegMesh.castShadow = true;
    const rBoot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.28), bootMat);
    rBoot.position.set(0, -0.8, -0.04);
    this.rightLeg.add(rLegMesh, rBoot);
    this.bodyPivot.add(this.leftLeg, this.rightLeg);

    // Spawn protection shimmer ring
    this.shieldMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 1.9, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: isP1 ? 0xff9b54 : 0x52e5d9,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.shieldMesh.position.y = 0.95;
    this.shieldMesh.visible = false;
    this.root.add(this.shieldMesh);

    // World nameplate sprite (only shown with LOS)
    this.nameSprite = this._createNameSprite(name, isP1 ? '#ff8b4d' : '#43d9cb');
    this.nameSprite.position.set(0, 2.25, 0);
    this.root.add(this.nameSprite);

    // Smooth visual state
    this.walkCycle = 0;
    this.currentYaw = 0;
    this.hitFlashTimer = 0;
    this.shootFlashTimer = 0;
    this.deathTilt = 0;
    this.respawnScale = 1;
    this.lastAlive = true;

    this.scene.add(this.root);
    this.setWeapon('rifle');
  }

  _createNameSprite(name, accent) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(12, 15, 20, 0.72)';
    ctx.beginPath();
    ctx.roundRect(18, 12, 220, 40, 8);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillRect(24, 22, 6, 20);
    ctx.fillStyle = '#f5f6f8';
    ctx.font = '700 22px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name.slice(0, 14), 132, 33);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.5, 0.375, 1);
    return sprite;
  }

  setName(name) {
    if (name === this.name) return;
    this.name = name;
    this.root.remove(this.nameSprite);
    this.nameSprite.material.map.dispose();
    this.nameSprite.material.dispose();
    this.nameSprite = this._createNameSprite(name, this.slot === 'p1' ? '#ff8b4d' : '#43d9cb');
    this.nameSprite.position.set(0, 2.25, 0);
    this.root.add(this.nameSprite);
  }

  setWeapon(weaponId) {
    this.wRifle.visible = weaponId === 'rifle';
    this.wShotgun.visible = weaponId === 'shotgun';
    this.wPistol.visible = weaponId === 'pistol';
  }

  triggerHitFlash() {
    this.hitFlashTimer = 0.14;
  }

  triggerShootFlash() {
    this.shootFlashTimer = 0.065;
    this.flash.visible = true;
    this.flash.rotation.z = Math.random() * Math.PI * 2;
  }

  update(dt, state, hasLOS = false) {
    if (!state) {
      this.root.visible = false;
      return;
    }
    this.root.visible = true;

    this.root.position.set(state.x, state.y, state.z);
    this.currentYaw = lerpAngle(this.currentYaw, state.yaw || 0, Math.min(1, dt * 18));
    this.root.rotation.y = this.currentYaw;

    this.setWeapon(state.activeWeapon || 'rifle');
    this.nameSprite.visible = !!state.alive && hasLOS;
    this.shieldMesh.visible = !!state.alive && !!state.spawnProtected;

    // Detect respawn animation trigger
    if (state.alive && !this.lastAlive) {
      this.deathTilt = 0;
      this.respawnScale = 0.65;
    }
    this.lastAlive = !!state.alive;

    if (!state.alive) {
      this.deathTilt = Math.min(Math.PI / 2 - 0.1, this.deathTilt + dt * 5.2);
      this.bodyPivot.rotation.x = -this.deathTilt;
      this.bodyPivot.position.y = Math.sin(this.deathTilt) * 0.18;
      this.shieldMesh.visible = false;
      this.flash.visible = false;
      return;
    }

    this.respawnScale += (1 - this.respawnScale) * Math.min(1, dt * 10);
    this.bodyPivot.scale.setScalar(this.respawnScale);
    this.bodyPivot.rotation.x = 0;

    // Crouch vs stand pose
    const targetCrouchY = state.crouched ? -0.44 : 0;
    this.torso.position.y += (0.92 + targetCrouchY - this.torso.position.y) * Math.min(1, dt * 14);
    this.leftLeg.position.y = 0.88 + targetCrouchY * 0.48;
    this.rightLeg.position.y = 0.88 + targetCrouchY * 0.48;
    this.nameSprite.position.y = state.crouched ? 1.65 : 2.25;

    // Aim pitch
    const pitch = state.pitch || 0;
    this.headGroup.rotation.x = pitch * 0.65;
    this.rightArm.rotation.x = pitch * 0.55;
    this.leftArm.rotation.x = pitch * 0.55;

    // Walk / run / jump animation
    const speed = Math.hypot(state.vx || 0, state.vz || 0);
    if (!state.grounded) {
      this.leftLeg.rotation.x = 0.42;
      this.rightLeg.rotation.x = -0.35;
    } else if (speed > 0.25) {
      this.walkCycle += dt * (state.sprinting ? 14 : 9.5) * Math.min(1.4, speed / 5.0);
      const swing = Math.sin(this.walkCycle) * (state.sprinting ? 0.68 : 0.46);
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.bodyPivot.position.y = Math.abs(Math.cos(this.walkCycle)) * 0.04;
    } else {
      this.leftLeg.rotation.x *= 0.82;
      this.rightLeg.rotation.x *= 0.82;
      this.bodyPivot.position.y = Math.sin(performance.now() * 0.0028) * 0.014;
    }

    // Hit flash emissive pulse
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      const intensity = (this.hitFlashTimer / 0.14) * 0.65;
      for (const m of this.hitMaterials) {
        m.emissive.setRGB(intensity, intensity * 0.12, intensity * 0.08);
      }
    } else {
      for (const m of this.hitMaterials) {
        m.emissive.setRGB(0, 0, 0);
      }
    }

    // Muzzle flash timer
    if (this.shootFlashTimer > 0) {
      this.shootFlashTimer -= dt;
      if (this.shootFlashTimer <= 0) this.flash.visible = false;
    }
  }

  getMuzzleWorldPos(out = new THREE.Vector3()) {
    return this.flash.getWorldPosition(out);
  }

  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (obj.material.map) obj.material.map.dispose();
        obj.material.dispose();
      }
    });
  }
}
