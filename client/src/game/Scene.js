import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export class GameScene {
  constructor(canvas, settings = {}) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();

    // Warm late-afternoon Gurugram atmospheric haze
    this.scene.fog = new THREE.FogExp2(0xdccbb0, 0.0095);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: (settings.graphicsQuality || 'high') !== 'low',
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;

    // Dedicated first-person viewmodel pass (prevents wall clipping & keeps crisp lighting)
    this.vmScene = new THREE.Scene();
    this.vmCamera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.01,
      10
    );
    this.vmScene.add(this.vmCamera);

    // Lightweight procedural environment map so gunmetal steel catches realistic reflections
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremGenerator.compileEquirectangularShader();
    this.vmEnvRT = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.vmScene.environment = this.vmEnvRT.texture;
    this.vmScene.environmentIntensity = 0.55;

    this._createSkyDome();
    this._createLights();
    this._createViewmodelLights();
    this.applyQuality(settings.graphicsQuality || 'high', settings.shadowQuality || 'medium');
    this.resize();
  }

  _createSkyDome() {
    const geo = new THREE.SphereGeometry(180, 24, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x4b7cb5) },
        uMidColor: { value: new THREE.Color(0x99b8cf) },
        uHorizonColor: { value: new THREE.Color(0xf2d1a0) },
        uSunDir: { value: new THREE.Vector3(0.55, 0.36, -0.75).normalize() },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
          col = mix(col, uTopColor, smoothstep(0.24, 0.85, h));
          float sunAmt = max(dot(dir, uSunDir), 0.0);
          col += vec3(1.0, 0.85, 0.56) * pow(sunAmt, 12.0) * 0.32;
          col += vec3(1.0, 0.96, 0.84) * pow(sunAmt, 240.0) * 1.1;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(geo, mat);
    this.scene.add(this.skyDome);
  }

  _createLights() {
    // Hemisphere sky/ground warm fill
    this.hemiLight = new THREE.HemisphereLight(0xe6f1ff, 0xb5956d, 1.28);
    this.scene.add(this.hemiLight);

    // Late-afternoon golden sun directional light
    this.sunLight = new THREE.DirectionalLight(0xffe5bd, 2.15);
    this.sunLight.position.set(34, 30, -38);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 115;
    const d = 32;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(this.sunLight);

    // Cool sky bounce fill so shady alleys have clear player readability
    this.fillLight = new THREE.DirectionalLight(0xb2d1ee, 0.72);
    this.fillLight.position.set(-28, 18, 26);
    this.scene.add(this.fillLight);
  }

  _createViewmodelLights() {
    // Balanced warm/cool lighting so black gloves, wood grain & gunmetal steel stay crisp everywhere
    this.vmHemi = new THREE.HemisphereLight(0xfff4e3, 0x80705e, 1.25);
    this.vmScene.add(this.vmHemi);

    this.vmKey = new THREE.DirectionalLight(0xffe7c4, 1.9);
    this.vmKey.position.set(1.8, 2.6, 1.6);
    this.vmScene.add(this.vmKey);

    this.vmRim = new THREE.DirectionalLight(0xa4ccff, 0.85);
    this.vmRim.position.set(-1.6, 1.1, -1.3);
    this.vmScene.add(this.vmRim);

    this.vmBounce = new THREE.DirectionalLight(0xf6e6cf, 0.62);
    this.vmBounce.position.set(0.3, -1.2, 1.8);
    this.vmScene.add(this.vmBounce);
  }

  applyQuality(graphicsQuality = 'high', shadowQuality = 'medium') {
    const dpr = window.devicePixelRatio || 1;
    if (graphicsQuality === 'low') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.0));
      this.scene.fog.density = 0.011;
    } else if (graphicsQuality === 'medium') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.scene.fog.density = 0.0095;
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 2.0));
      this.scene.fog.density = 0.009;
    }

    if (shadowQuality === 'off') {
      this.sunLight.castShadow = false;
      this.renderer.shadowMap.enabled = false;
    } else {
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      const size = shadowQuality === 'high' ? 2048 : shadowQuality === 'medium' ? 1024 : 512;
      if (this.sunLight.shadow.mapSize.x !== size) {
        this.sunLight.shadow.mapSize.set(size, size);
        if (this.sunLight.shadow.map) {
          this.sunLight.shadow.map.dispose();
          this.sunLight.shadow.map = null;
        }
      }
    }
    this.renderer.shadowMap.needsUpdate = true;
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.vmCamera.aspect = w / Math.max(1, h);
    this.vmCamera.updateProjectionMatrix();
    return { width: w, height: h };
  }

  render(camera) {
    this.renderer.clear();
    this.renderer.render(this.scene, camera);
    this.renderer.clearDepth();
    this.renderer.render(this.vmScene, this.vmCamera);
  }

  dispose() {
    this.skyDome.geometry.dispose();
    this.skyDome.material.dispose();
    if (this.vmEnvRT) this.vmEnvRT.dispose();
    if (this.pmremGenerator) this.pmremGenerator.dispose();
    this.renderer.dispose();
  }
}
