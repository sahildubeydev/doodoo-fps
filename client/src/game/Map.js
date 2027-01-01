import * as THREE from 'three';
import {
  MAP_BOUNDS,
  SIDEWALKS,
  BUILDINGS,
  WALLS,
  VEHICLES,
  PROPS,
  WIRE_PAIRS,
  SIGN_POSTS,
} from '@shared/mapData.js';
import { TextureFactory } from './Textures.js';

export class GGMMap {
  constructor(scene, maxAnisotropy = 4) {
    this.scene = scene;
    this.tex = new TextureFactory(maxAnisotropy);
    this.group = new THREE.Group();
    this.foliageGroups = [];
    this.scene.add(this.group);
    this.build();
  }

  _addMesh(geo, mat, x, y, z, { castShadow = true, receiveShadow = true, rotY = 0 } = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rotY) m.rotation.y = rotY;
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    this.group.add(m);
    return m;
  }

  build() {
    this._buildGroundAndRoads();
    this._buildSidewalksAndKerbs();
    this._buildBuildings();
    this._buildWalls();
    this._buildVehicles();
    this._buildProps();
    this._buildWiresAndSigns();
    this._buildBackdropSkyline();
    this._buildEndBoundaryGates();
  }

  _buildGroundAndRoads() {
    // Extended dusty ground plane outside playable arena
    const outerGeo = new THREE.PlaneGeometry(240, 240);
    outerGeo.rotateX(-Math.PI / 2);
    const outerMat = new THREE.MeshStandardMaterial({
      color: 0xbda788,
      roughness: 0.96,
      metalness: 0.0,
    });
    const outer = new THREE.Mesh(outerGeo, outerMat);
    outer.position.y = -0.02;
    outer.receiveShadow = true;
    this.group.add(outer);

    // Main asphalt road surface covering arena floor
    const roadGeo = new THREE.PlaneGeometry(
      MAP_BOUNDS.maxX - MAP_BOUNDS.minX + 2,
      MAP_BOUNDS.maxZ - MAP_BOUNDS.minZ + 2
    );
    roadGeo.rotateX(-Math.PI / 2);
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.tex.getRoadAsphalt(4, 3),
      roughness: 0.9,
      metalness: 0.04,
    });
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.position.y = 0;
    road.receiveShadow = true;
    this.group.add(road);

    // Dashed centerline markings on main street
    const dashGeo = new THREE.PlaneGeometry(36, 0.55);
    dashGeo.rotateX(-Math.PI / 2);
    const dashMat = new THREE.MeshStandardMaterial({
      map: this.tex.getRoadCenterLines(),
      transparent: true,
      roughness: 0.85,
      depthWrite: false,
    });
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.position.set(0, 0.012, 0);
    dash.receiveShadow = true;
    this.group.add(dash);

    // Subtle zebra crossing stripes near both spawn entrances
    const zebraMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.88 });
    const stripeGeo = new THREE.PlaneGeometry(1.1, 0.55);
    stripeGeo.rotateX(-Math.PI / 2);
    for (const zx of [-14.2, 14.2]) {
      for (let i = -3; i <= 3; i++) {
        const s = new THREE.Mesh(stripeGeo, zebraMat);
        s.position.set(zx, 0.014, i * 1.15);
        s.receiveShadow = true;
        this.group.add(s);
      }
    }
  }

  _buildSidewalksAndKerbs() {
    const kerbMat = new THREE.MeshStandardMaterial({
      map: this.tex.getKerbStripe(10),
      roughness: 0.82,
    });

    for (const sw of SIDEWALKS) {
      const geo = new THREE.BoxGeometry(sw.w, sw.h, sw.d);
      const mat = new THREE.MeshStandardMaterial({
        map: this.tex.getPaverSidewalk(Math.max(1, Math.round(sw.w / 3)), Math.max(1, Math.round(sw.d / 3))),
        roughness: 0.88,
      });
      this._addMesh(geo, mat, sw.x, sw.y + sw.h / 2, sw.z, { castShadow: false, receiveShadow: true });
    }

    // Yellow/black painted curb edge along main street sidewalks
    const curbGeo = new THREE.BoxGeometry(36.8, 0.16, 0.14);
    this._addMesh(curbGeo, kerbMat, 0, 0.08, -4.5, { castShadow: false });
    this._addMesh(curbGeo, kerbMat, 0, 0.08, 4.5, { castShadow: false });
  }

  _buildBuildings() {
    const winMat = new THREE.MeshStandardMaterial({
      map: this.tex.getWindowTexture(),
      roughness: 0.3,
      metalness: 0.45,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.72, metalness: 0.35 });
    const acMat = new THREE.MeshStandardMaterial({ color: 0xd8d6cf, roughness: 0.6, metalness: 0.25 });

    for (const b of BUILDINGS) {
      const wallMat = new THREE.MeshStandardMaterial({
        map: this.tex.getStuccoWall(b.wallColor || '#dfd1b8', Math.max(1, Math.round(b.w / 4)), Math.max(1, Math.round(b.h / 3))),
        roughness: 0.86,
      });
      const trimMat = new THREE.MeshStandardMaterial({ color: b.trimColor || '#8d5524', roughness: 0.78 });

      // Solid main body (EXACT collider bounds)
      this._addMesh(new THREE.BoxGeometry(b.w, b.h, b.d), wallMat, b.x, b.y + b.h / 2, b.z);

      // Rooftop parapet trim
      const parapetH = 0.55;
      const cornice = new THREE.BoxGeometry(b.w + 0.18, 0.24, b.d + 0.18);
      this._addMesh(cornice, trimMat, b.x, b.maxY - 0.12, b.z);
      this._addMesh(
        new THREE.BoxGeometry(b.w + 0.06, parapetH, b.d + 0.06),
        trimMat,
        b.x,
        b.maxY + parapetH / 2,
        b.z,
        { castShadow: true }
      );

      // Mid-level horizontal molding for 2-story buildings
      if (b.h > 5) {
        this._addMesh(
          new THREE.BoxGeometry(b.w + 0.14, 0.22, b.d + 0.14),
          trimMat,
          b.x,
          b.y + 3.85,
          b.z
        );
      }

      const faceDir = b.signFace === 'north' ? -1 : 1;
      const faceZ = b.z + faceDir * (b.d / 2 + 0.04);

      // Painted signboard
      if (b.signText) {
        const signW = Math.min(b.w - 0.6, b.style === 'chai' || b.style === 'medical' ? 3.8 : 5.6);
        const signH = b.style === 'chai' || b.style === 'medical' ? 0.92 : 1.05;
        const signY = b.style === 'house' ? 2.95 : b.h > 5 ? 3.45 : b.h - 0.68;
        const signTex = this.tex.getSign(b.signText, b.signSub || '', b.signBg || '#1b4965', b.signFg || '#ffcf56');
        const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45, metalness: 0.1 });
        const sign = this._addMesh(new THREE.BoxGeometry(signW, signH, 0.1), signMat, b.x, signY, faceZ + faceDir * 0.06);
        if (faceDir < 0) sign.rotation.y = Math.PI;
      }

      // Commercial shop shutters & sloped awnings
      if (b.style === 'shop') {
        const shutterMat = new THREE.MeshStandardMaterial({
          map: this.tex.getShutter(b.accentColor || '#4d5c66'),
          roughness: 0.52,
          metalness: 0.55,
        });
        for (let i = 0; i < (b.shutterCount || 2); i++) {
          const offset = (i - 0.5) * 4.1;
          this._addMesh(new THREE.BoxGeometry(3.2, 2.55, 0.08), shutterMat, b.x + offset, 1.38, faceZ, { castShadow: false });
          // Also shutters on the back (alley side) so North alley feels alive!
          this._addMesh(new THREE.BoxGeometry(3.0, 2.45, 0.08), shutterMat, b.x + offset, 1.34, b.z - faceDir * (b.d / 2 + 0.04), { castShadow: false });
        }

        // Sloped striped awning over shopfronts
        const awningMat = new THREE.MeshStandardMaterial({
          map: this.tex.getStripedAwning(b.awningColor || '#1f6f78'),
          roughness: 0.85,
          side: THREE.DoubleSide,
        });
        const awn = new THREE.Mesh(new THREE.PlaneGeometry(b.w - 0.4, 1.25), awningMat);
        awn.position.set(b.x, 2.75, b.z + faceDir * (b.d / 2 + 0.56));
        awn.rotation.x = faceDir > 0 ? -Math.PI / 2 + 0.42 : Math.PI / 2 - 0.42;
        awn.castShadow = true;
        this.group.add(awn);
      }

      // Chai stall details
      if (b.style === 'chai') {
        const counterMat = new THREE.MeshStandardMaterial({ color: 0x7a4a2a, roughness: 0.82 });
        this._addMesh(new THREE.BoxGeometry(3.6, 0.95, 0.55), counterMat, b.x, 0.5, faceZ + 0.28);
        // Steel chai kettle
        const steel = new THREE.MeshStandardMaterial({ color: 0xd0d5dc, roughness: 0.25, metalness: 0.85 });
        this._addMesh(new THREE.CylinderGeometry(0.14, 0.17, 0.28, 10), steel, b.x - 0.7, 1.12, faceZ + 0.28);
        // Blue plastic stools
        const stoolMat = new THREE.MeshStandardMaterial({ color: 0x1d68b0, roughness: 0.5 });
        for (const sx of [-1.2, 0.0, 1.2]) {
          this._addMesh(new THREE.BoxGeometry(0.32, 0.44, 0.32), stoolMat, b.x + sx, 0.28, faceZ + 0.95);
        }
        // Awning canopy
        const awnMat = new THREE.MeshStandardMaterial({
          map: this.tex.getStripedAwning(b.awningColor || '#d95d24'),
          roughness: 0.82,
          side: THREE.DoubleSide,
        });
        const awn = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.35), awnMat);
        awn.position.set(b.x, 2.38, faceZ + 0.62);
        awn.rotation.x = -Math.PI / 2 + 0.38;
        awn.castShadow = true;
        this.group.add(awn);
      }

      // Medical kiosk details
      if (b.style === 'medical') {
        const crossMat = new THREE.MeshStandardMaterial({ color: 0xd63636, roughness: 0.4 });
        this._addMesh(new THREE.BoxGeometry(0.65, 0.2, 0.08), crossMat, b.x - 1.55, 1.85, faceZ - 0.04);
        this._addMesh(new THREE.BoxGeometry(0.2, 0.65, 0.08), crossMat, b.x - 1.55, 1.85, faceZ - 0.04);
        const glassMat = new THREE.MeshStandardMaterial({ color: 0x8fb8c9, roughness: 0.2, metalness: 0.5 });
        this._addMesh(new THREE.BoxGeometry(2.2, 1.2, 0.06), glassMat, b.x + 0.35, 1.45, faceZ - 0.02);
      }

      // Residential balconies & grills
      if (b.hasBalcony) {
        const railMat = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.55, metalness: 0.6 });
        this._addMesh(new THREE.BoxGeometry(b.w - 1.2, 0.16, 0.9), trimMat, b.x, 4.02, b.z + faceDir * (b.d / 2 + 0.44));
        this._addMesh(new THREE.BoxGeometry(b.w - 1.2, 0.85, 0.08), railMat, b.x, 4.5, b.z + faceDir * (b.d / 2 + 0.84));
        // Boundary gate accent on ground floor
        this._addMesh(new THREE.BoxGeometry(2.6, 2.2, 0.08), darkMat, b.x, 1.2, faceZ, { castShadow: false });
      }

      // Upper story windows on both front and back faces
      if (b.h >= 6) {
        const winCols = b.w > 12 ? 4 : 3;
        const stepX = b.w / (winCols + 0.6);
        for (let floorY = 5.4; floorY < b.h - 1.0; floorY += 3.2) {
          for (let c = 0; c < winCols; c++) {
            const wx = b.x - ((winCols - 1) * stepX) / 2 + c * stepX;
            this._addMesh(new THREE.BoxGeometry(1.35, 1.45, 0.09), winMat, wx, floorY, faceZ, { castShadow: false });
            if (b.type === 'building') {
              this._addMesh(new THREE.BoxGeometry(1.35, 1.45, 0.09), winMat, wx, floorY, b.z - faceDir * (b.d / 2 + 0.04), { castShadow: false });
            }
          }
        }
        // AC outdoor unit mounted cleanly on facade
        this._addMesh(new THREE.BoxGeometry(0.72, 0.5, 0.3), acMat, b.x + b.w * 0.28, 4.85, faceZ + faceDir * 0.12);
      }

      // Rooftop Sintex-style water tank (iconic Indian neighborhood silhouette!)
      if (b.hasTank) {
        const tankMat = new THREE.MeshStandardMaterial({ color: b.tankColor || '#1c2530', roughness: 0.45 });
        const tankX = b.x + (b.x < 0 ? -1.8 : 1.8);
        this._addMesh(new THREE.CylinderGeometry(0.68, 0.72, 1.45, 12), tankMat, tankX, b.maxY + 0.9, b.z);
        this._addMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.14, 10), tankMat, tankX, b.maxY + 1.68, b.z);
        // Stairhead mumty room
        this._addMesh(new THREE.BoxGeometry(2.2, 1.6, 1.8), wallMat, b.x + (b.x < 0 ? 1.8 : -1.8), b.maxY + 0.85, b.z);
      }
    }
  }

  _buildWalls() {
    const barrierMat = new THREE.MeshStandardMaterial({
      map: this.tex.getJerseyBarrier(),
      roughness: 0.88,
    });
    for (const w of WALLS) {
      if (w.type === 'jersey_barrier') {
        this._addMesh(new THREE.BoxGeometry(w.w, w.h, w.d), barrierMat, w.x, w.y + w.h / 2, w.z);
        continue;
      }
      const wallMat = new THREE.MeshStandardMaterial({
        map: this.tex.getStuccoWall(w.color || '#d6cab6', 1, 1),
        roughness: 0.86,
      });
      this._addMesh(new THREE.BoxGeometry(w.w, w.h, w.d), wallMat, w.x, w.y + w.h / 2, w.z);

      // Top cap molding
      const capMat = new THREE.MeshStandardMaterial({ color: w.capColor || '#8d5524', roughness: 0.72 });
      this._addMesh(new THREE.BoxGeometry(w.w + 0.1, 0.14, w.d + 0.1), capMat, w.x, w.maxY + 0.04, w.z);

      if (w.gateText) {
        const plaqueTex = this.tex.getSign(w.gateText, 'SECTOR 29 • GURUGRAM', w.capColor || '#8d5524', '#f7f1e3');
        const plaqueMat = new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.55 });
        this._addMesh(new THREE.BoxGeometry(0.06, 0.62, 2.3), plaqueMat, w.x - Math.sign(w.x) * (w.w / 2 + 0.03), 1.62, w.z, { castShadow: false });
      }

      if (w.type === 'planter') {
        // Lush green bushes sitting on planter wall
        const bushMat = new THREE.MeshStandardMaterial({ color: 0x3b6e3c, roughness: 0.88 });
        for (let i = -1; i <= 1; i++) {
          const b = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), bushMat);
          b.position.set(w.x, w.maxY + 0.25, w.z + i * 0.72);
          b.scale.set(0.85, 0.65, 0.95);
          b.castShadow = true;
          this.group.add(b);
        }
      }
    }
  }

  _buildVehicles() {
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.9 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xbac0c8, roughness: 0.35, metalness: 0.75 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x263544, roughness: 0.18, metalness: 0.6 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xf4f0d8, emissive: 0x5c5338, roughness: 0.2 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0xb92b27, emissive: 0x420b0a, roughness: 0.3 });

    for (const v of VEHICLES) {
      const g = new THREE.Group();
      g.position.set(v.x, v.y, v.z);

      if (v.type === 'car') {
        const bodyMat = new THREE.MeshStandardMaterial({ color: v.color, roughness: 0.34, metalness: 0.32 });
        // Lower chassis
        const lower = new THREE.Mesh(new THREE.BoxGeometry(v.w, 0.68, v.d), bodyMat);
        lower.position.y = 0.54;
        lower.castShadow = true;
        lower.receiveShadow = true;
        g.add(lower);
        // Cabin roof
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(v.w * 0.56, 0.62, v.d * 0.88), bodyMat);
        cabin.position.set(-0.18, 1.18, 0);
        cabin.castShadow = true;
        g.add(cabin);
        // Windows
        const wind = new THREE.Mesh(new THREE.BoxGeometry(v.w * 0.59, 0.44, v.d * 0.9), glassMat);
        wind.position.set(-0.18, 1.14, 0);
        g.add(wind);
        // Wheels
        const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
        wheelGeo.rotateX(Math.PI / 2);
        for (const wx of [-v.w * 0.31, v.w * 0.31]) {
          for (const wz of [-v.d * 0.46, v.d * 0.46]) {
            const wheel = new THREE.Mesh(wheelGeo, tireMat);
            wheel.position.set(wx, 0.32, wz);
            wheel.castShadow = true;
            g.add(wheel);
            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.24, 10), rimMat);
            rim.rotation.x = Math.PI / 2;
            rim.position.set(wx, 0.32, wz);
            g.add(rim);
          }
        }
        // Lights & HR-26 license plates
        const plateMat = new THREE.MeshStandardMaterial({ map: this.tex.getNumberPlate(v.plate || 'HR 26 DK 4821'), roughness: 0.4 });
        const pf = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.48), plateMat);
        pf.position.set(v.w / 2 + 0.01, 0.42, 0);
        g.add(pf);
        const pb = pf.clone();
        pb.position.x = -v.w / 2 - 0.01;
        g.add(pb);

        for (const lz of [-v.d * 0.34, v.d * 0.34]) {
          const hl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.26), headMat);
          hl.position.set(v.w / 2 + 0.01, 0.62, lz);
          g.add(hl);
          const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.26), tailMat);
          tl.position.set(-v.w / 2 - 0.01, 0.62, lz);
          g.add(tl);
        }
      } else if (v.type === 'auto') {
        const greenMat = new THREE.MeshStandardMaterial({ color: v.color || '#1b6f47', roughness: 0.45, metalness: 0.25 });
        const yellowMat = new THREE.MeshStandardMaterial({ color: v.topColor || '#f4c531', roughness: 0.68 });
        // Base & rear body
        const base = new THREE.Mesh(new THREE.BoxGeometry(v.w * 0.92, 0.56, v.d * 0.94), greenMat);
        base.position.y = 0.54;
        base.castShadow = true;
        g.add(base);
        // Back wall & roof
        const rear = new THREE.Mesh(new THREE.BoxGeometry(v.w * 0.42, 0.72, v.d * 0.9), yellowMat);
        rear.position.set(-v.w * 0.24, 1.15, 0);
        rear.castShadow = true;
        g.add(rear);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(v.w * 0.92, 0.22, v.d * 0.96), yellowMat);
        roof.position.set(0, 1.56, 0);
        roof.castShadow = true;
        g.add(roof);
        // Front apron + windshield
        const apron = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.95, v.d * 0.78), greenMat);
        apron.position.set(v.w * 0.36, 0.85, 0);
        g.add(apron);
        const wind = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, v.d * 0.78), glassMat);
        wind.position.set(v.w * 0.34, 1.25, 0);
        g.add(wind);
        // Round yellow headlight
        const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 10), headMat);
        hl.rotation.z = Math.PI / 2;
        hl.position.set(v.w * 0.52, 0.76, 0);
        g.add(hl);
        // Three wheels
        const wGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.18, 10);
        wGeo.rotateX(Math.PI / 2);
        const wf = new THREE.Mesh(wGeo, tireMat);
        wf.position.set(v.w * 0.38, 0.24, 0);
        g.add(wf);
        for (const wz of [-v.d * 0.42, v.d * 0.42]) {
          const wr = new THREE.Mesh(wGeo, tireMat);
          wr.position.set(-v.w * 0.3, 0.24, wz);
          g.add(wr);
        }
        // Commercial yellow HR-55 plate
        const plateMat = new THREE.MeshStandardMaterial({ map: this.tex.getNumberPlate(v.plate || 'HR 55 AA 2901', '#f6c90e'), roughness: 0.4 });
        const pf = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.13, 0.4), plateMat);
        pf.position.set(v.w * 0.53, 0.46, 0);
        g.add(pf);
      } else if (v.type === 'scooter') {
        const scMat = new THREE.MeshStandardMaterial({ color: v.color, roughness: 0.36, metalness: 0.3 });
        const seatMat = new THREE.MeshStandardMaterial({ color: v.seat || '#26211e', roughness: 0.8 });
        // Floorboard + rear body
        const deck = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.2, 0.44), tireMat);
        deck.position.y = 0.26;
        g.add(deck);
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.45, 0.48), scMat);
        body.position.set(-0.28, 0.54, 0);
        body.castShadow = true;
        g.add(body);
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.38), seatMat);
        seat.position.set(-0.25, 0.78, 0);
        g.add(seat);
        const apron = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.74, 0.42), scMat);
        apron.position.set(0.42, 0.62, 0);
        apron.rotation.z = 0.18;
        apron.castShadow = true;
        g.add(apron);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.68), tireMat);
        bar.position.set(0.38, 1.04, 0);
        g.add(bar);
        const wheelGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.12, 10);
        wheelGeo.rotateX(Math.PI / 2);
        const w1 = new THREE.Mesh(wheelGeo, tireMat);
        w1.position.set(0.54, 0.22, 0);
        const w2 = new THREE.Mesh(wheelGeo, tireMat);
        w2.position.set(-0.52, 0.22, 0);
        g.add(w1, w2);
      }

      this.group.add(g);
    }
  }

  _buildProps() {
    const woodMat = new THREE.MeshStandardMaterial({ map: this.tex.getWoodCrate(), roughness: 0.85 });
    const metalMat = new THREE.MeshStandardMaterial({ map: this.tex.getMetalCrate(), roughness: 0.55, metalness: 0.45 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x7b7e82, roughness: 0.76, metalness: 0.2 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4230, roughness: 0.94 });
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x3b6e39, roughness: 0.88 });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x4d8444, roughness: 0.86 });
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xffe49e, emissive: 0xffb84d, emissiveIntensity: 0.55 });

    for (const p of PROPS) {
      if (p.type === 'wood_crate') {
        this._addMesh(new THREE.BoxGeometry(p.w, p.h, p.d), woodMat, p.x, p.y + p.h / 2, p.z);
      } else if (p.type === 'metal_crate') {
        this._addMesh(new THREE.BoxGeometry(p.w, p.h, p.d), metalMat, p.x, p.y + p.h / 2, p.z);
      } else if (p.type === 'dustbin') {
        const bm = new THREE.MeshStandardMaterial({ color: p.color || '#1b6ca8', roughness: 0.55 });
        this._addMesh(new THREE.CylinderGeometry(0.28, 0.23, p.h * 0.82, 10), bm, p.x, p.y + p.h * 0.41, p.z);
        this._addMesh(new THREE.CylinderGeometry(0.31, 0.3, 0.14, 10), bm, p.x, p.y + p.h * 0.88, p.z);
      } else if (p.type === 'stall_cart') {
        const cartWood = new THREE.MeshStandardMaterial({ color: 0x6f4a2d, roughness: 0.9 });
        this._addMesh(new THREE.BoxGeometry(p.w, 0.52, p.d), cartWood, p.x, 0.72, p.z);
        // Fruit piles
        const fruits = [0xd64531, 0xeb8e1d, 0x3f8a36];
        fruits.forEach((fc, idx) => {
          const fm = new THREE.MeshStandardMaterial({ color: fc, roughness: 0.7 });
          this._addMesh(new THREE.BoxGeometry(0.55, 0.18, 0.72), fm, p.x - 0.65 + idx * 0.65, 1.07, p.z);
        });
        // Four slender corner posts + canopy
        for (const cx of [-p.w / 2 + 0.08, p.w / 2 - 0.08]) {
          for (const cz of [-p.d / 2 + 0.08, p.d / 2 - 0.08]) {
            this._addMesh(new THREE.BoxGeometry(0.06, 1.8, 0.06), cartWood, p.x + cx, 1.1, p.z + cz);
          }
        }
        const cMat = new THREE.MeshStandardMaterial({ map: this.tex.getStripedAwning(p.canopyColor || '#c94a38'), roughness: 0.85, side: THREE.DoubleSide });
        const roof = this._addMesh(new THREE.BoxGeometry(p.w + 0.3, 0.08, p.d + 0.3), cMat, p.x, 2.02, p.z);
        roof.rotation.z = 0.06;
        // Wheels
        const wg = new THREE.CylinderGeometry(0.28, 0.28, 0.09, 10);
        wg.rotateX(Math.PI / 2);
        const wm = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.9 });
        this._addMesh(wg, wm, p.x - 0.7, 0.28, p.z + p.d / 2);
        this._addMesh(wg, wm, p.x + 0.7, 0.28, p.z + p.d / 2);
      } else if (p.type === 'pole') {
        this._addMesh(new THREE.BoxGeometry(0.24, p.h, 0.24), poleMat, p.x, p.y + p.h / 2, p.z);
        // Horizontal cross arm
        this._addMesh(new THREE.BoxGeometry(1.3, 0.1, 0.12), poleMat, p.x, p.y + p.h - 0.75, p.z);
        // Streetlight arm extending toward main road
        const roadDir = p.z < 0 ? 1 : -1;
        this._addMesh(new THREE.BoxGeometry(0.08, 0.08, 1.35), poleMat, p.x, p.y + p.h - 1.5, p.z + roadDir * 0.65);
        this._addMesh(new THREE.BoxGeometry(0.24, 0.1, 0.42), lampMat, p.x, p.y + p.h - 1.56, p.z + roadDir * 1.2, { castShadow: false });
      } else if (p.type === 'tree') {
        // Textured trunk
        this._addMesh(new THREE.CylinderGeometry(0.18, 0.26, p.h, 8), trunkMat, p.x, p.y + p.h / 2, p.z);
        // Concrete tree pit curb
        const pitMat = new THREE.MeshStandardMaterial({ color: 0x998e7c, roughness: 0.9 });
        this._addMesh(new THREE.BoxGeometry(1.15, 0.24, 1.15), pitMat, p.x, p.y + 0.12, p.z, { castShadow: false });

        // Lush layered neem canopy (visual only)
        const s = p.canopyScale || 1.1;
        const canopy = new THREE.Group();
        canopy.position.set(p.x, p.y + p.h + 0.8 * s, p.z);
        const blobs = [
          [0, 0.55, 0, 1.45, leafMat1],
          [-0.95, 0.1, 0.45, 1.05, leafMat2],
          [0.9, 0.15, -0.35, 1.1, leafMat1],
          [0.25, -0.1, 0.85, 0.95, leafMat2],
          [-0.35, 0.25, -0.82, 0.9, leafMat2],
        ];
        for (const [bx, by, bz, br, mat] of blobs) {
          const m = new THREE.Mesh(new THREE.DodecahedronGeometry(br * s, 1), mat);
          m.position.set(bx * s, by * s, bz * s);
          m.scale.set(1.0, 0.78, 1.0);
          m.castShadow = true;
          canopy.add(m);
        }
        this.group.add(canopy);
        this.foliageGroups.push({ group: canopy, phase: p.x * 0.7 + p.z * 0.4 });
      }
    }
  }

  _buildWiresAndSigns() {
    const wireMat = new THREE.LineBasicMaterial({ color: 0x1b1d20, transparent: true, opacity: 0.82 });
    for (const wp of WIRE_PAIRS) {
      const pts = [];
      const a = new THREE.Vector3(...wp.from);
      const b = new THREE.Vector3(...wp.to);
      const segs = 10;
      const sag = Math.min(0.9, a.distanceTo(b) * 0.045);
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const pt = new THREE.Vector3().lerpVectors(a, b, t);
        pt.y -= Math.sin(t * Math.PI) * sag;
        pts.push(pt);
      }
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      this.group.add(new THREE.Line(lineGeo, wireMat));
    }

    const postMat = new THREE.MeshStandardMaterial({ color: 0x5c6166, roughness: 0.6, metalness: 0.5 });
    for (const sp of SIGN_POSTS) {
      const g = new THREE.Group();
      g.position.set(sp.x, 0.14, sp.z);
      g.rotation.y = sp.rotY;
      const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 8), postMat);
      p1.position.set(-0.8, 1.8, 0);
      const p2 = p1.clone();
      p2.position.x = 0.8;
      const boardTex = this.tex.getDirectionBoard(sp.line1, sp.line2);
      const boardMat = new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.35 });
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.95, 0.08), boardMat);
      board.position.set(0, 3.25, 0);
      board.castShadow = true;
      g.add(p1, p2, board);
      this.group.add(g);
    }
  }

  _buildEndBoundaryGates() {
    // Architectural compound gates & boundary walls enclosing West and East arena edges cleanly
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.tex.getStuccoWall('#d6c6ad', 5, 1),
      roughness: 0.88,
    });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x8f4f32, roughness: 0.72 });
    const gateMat = new THREE.MeshStandardMaterial({ color: 0x222830, roughness: 0.5, metalness: 0.6 });

    for (const side of [-1, 1]) {
      const x = side * 24.15;
      // Full compound wall closing street ends
      this._addMesh(new THREE.BoxGeometry(0.5, 3.4, 42), wallMat, x, 1.7, 0);
      this._addMesh(new THREE.BoxGeometry(0.66, 0.22, 42), capMat, x, 3.48, 0);
      // Heavy ornamental iron gate centered on main road
      this._addMesh(new THREE.BoxGeometry(0.18, 2.8, 6.2), gateMat, x - side * 0.25, 1.4, 0, { castShadow: false });
      // Sector pillars
      for (const pz of [-3.3, 3.3]) {
        this._addMesh(new THREE.BoxGeometry(0.85, 3.9, 0.85), wallMat, x - side * 0.1, 1.95, pz);
        this._addMesh(new THREE.BoxGeometry(1.0, 0.26, 1.0), capMat, x - side * 0.1, 4.02, pz);
      }
      // Subtle team-coded painted strip on spawn end walls (Saffron West vs Teal East)
      const badgeColor = side < 0 ? 0xff6b2b : 0x24b4a5;
      const bannerMat = new THREE.MeshStandardMaterial({ color: badgeColor, roughness: 0.5 });
      this._addMesh(new THREE.BoxGeometry(0.08, 0.42, 6.4), bannerMat, x - side * 0.3, 3.05, 0, { castShadow: false });
    }
  }

  _buildBackdropSkyline() {
    // Low-poly Gurugram high-rise apartment & office towers around the horizon
    const colors = [0xbcc4cc, 0xd4c6b4, 0xa8b5c2, 0xcabaa5, 0x9aa9b8];
    const towerDefs = [
      [-42, 26, -34, 14, 12],
      [-24, 34, -40, 12, 12],
      [2, 44, -46, 16, 14],
      [28, 30, -38, 13, 12],
      [48, 24, -30, 14, 12],
      [-46, 28, 10, 12, 14],
      [-42, 22, 34, 15, 12],
      [-10, 32, 44, 16, 12],
      [20, 38, 42, 14, 13],
      [46, 26, 28, 13, 12],
      [48, 34, -4, 14, 16],
    ];
    for (let i = 0; i < towerDefs.length; i++) {
      const [x, h, z, w, d] = towerDefs[i];
      const mat = new THREE.MeshStandardMaterial({
        color: colors[i % colors.length],
        roughness: 0.85,
        metalness: 0.08,
      });
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, h / 2, z);
      m.castShadow = false;
      m.receiveShadow = false;
      this.group.add(m);
    }
  }

  update(timeSec) {
    // Subtle breeze sway on neem tree canopies
    for (let i = 0; i < this.foliageGroups.length; i++) {
      const f = this.foliageGroups[i];
      f.group.rotation.z = Math.sin(timeSec * 0.9 + f.phase) * 0.02;
      f.group.rotation.x = Math.cos(timeSec * 0.65 + f.phase) * 0.015;
    }
  }

  dispose() {
    this.tex.dispose();
    this.scene.remove(this.group);
    this.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
