import * as THREE from 'three';

export class EffectsManager {
  constructor(scene) {
    this.scene = scene;
    this.tracers = [];
    this.particles = [];
    this.casings = [];

    this.particleGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
    this.casingGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.032, 5);
    this.casingMat = new THREE.MeshStandardMaterial({ color: 0xd9a838, roughness: 0.3, metalness: 0.85 });
  }

  spawnTracer(start, end, color = 0xffd27d) {
    const pts = [
      new THREE.Vector3(start.x, start.y, start.z),
      new THREE.Vector3(end.x, end.y, end.z),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.085, maxLife: 0.085 });
  }

  spawnImpact(point, normal, surface = 'wall') {
    const isPlayer = surface === 'player';
    const isMetal = surface === 'car' || surface === 'metal_crate' || surface === 'pole';
    const color = isPlayer ? 0xe03131 : isMetal ? 0xffd43b : surface === 'wood_crate' ? 0xa47144 : 0xd2c4ad;
    const count = isPlayer ? 8 : isMetal ? 7 : 5;

    const nx = normal?.x || 0;
    const ny = normal?.y || 1;
    const nz = normal?.z || 0;

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(point.x, point.y, point.z);
      const speed = isPlayer ? 2.5 + Math.random() * 2.5 : 1.8 + Math.random() * 3.0;
      const vx = nx * speed * 0.7 + (Math.random() - 0.5) * speed;
      const vy = ny * speed * 0.7 + (Math.random() - 0.2) * speed;
      const vz = nz * speed * 0.7 + (Math.random() - 0.5) * speed;
      mesh.scale.setScalar(isPlayer ? 1.15 : 0.85 + Math.random() * 0.6);
      this.scene.add(mesh);
      this.particles.push({ mesh, vx, vy, vz, life: 0.28 + Math.random() * 0.16, maxLife: 0.44 });
    }
  }

  spawnCasing(origin, rightVec) {
    if (this.casings.length > 18) return;
    const mesh = new THREE.Mesh(this.casingGeo, this.casingMat);
    mesh.position.set(origin.x, origin.y, origin.z);
    this.scene.add(mesh);
    this.casings.push({
      mesh,
      vx: rightVec.x * (1.8 + Math.random() * 0.8) + (Math.random() - 0.5) * 0.5,
      vy: 1.6 + Math.random() * 0.8,
      vz: rightVec.z * (1.8 + Math.random() * 0.8) + (Math.random() - 0.5) * 0.5,
      rx: Math.random() * 14,
      rz: Math.random() * 14,
      life: 0.9,
    });
  }

  update(dt) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        tr.line.material.dispose();
        this.tracers.splice(i, 1);
      } else {
        tr.line.material.opacity = tr.life / tr.maxLife;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      } else {
        p.vy -= 14 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y = Math.max(0.02, p.mesh.position.y + p.vy * dt);
        p.mesh.position.z += p.vz * dt;
        p.mesh.material.opacity = p.life / p.maxLife;
      }
    }

    for (let i = this.casings.length - 1; i >= 0; i--) {
      const c = this.casings[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.scene.remove(c.mesh);
        this.casings.splice(i, 1);
      } else {
        c.vy -= 16 * dt;
        c.mesh.position.x += c.vx * dt;
        c.mesh.position.y += c.vy * dt;
        c.mesh.position.z += c.vz * dt;
        if (c.mesh.position.y < 0.02) {
          c.mesh.position.y = 0.02;
          c.vy = -c.vy * 0.35;
          c.vx *= 0.6;
          c.vz *= 0.6;
        }
        c.mesh.rotation.x += c.rx * dt;
        c.mesh.rotation.z += c.rz * dt;
      }
    }
  }

  dispose() {
    for (const tr of this.tracers) {
      this.scene.remove(tr.line);
      tr.line.geometry.dispose();
      tr.line.material.dispose();
    }
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      p.mesh.material.dispose();
    }
    for (const c of this.casings) {
      this.scene.remove(c.mesh);
    }
    this.particleGeo.dispose();
    this.casingGeo.dispose();
    this.casingMat.dispose();
    this.tracers = [];
    this.particles = [];
    this.casings = [];
  }
}
