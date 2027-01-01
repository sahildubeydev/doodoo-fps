import * as THREE from 'three';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function hash2d(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export class TextureFactory {
  constructor(maxAnisotropy = 4) {
    this.cache = new Map();
    this.maxAnisotropy = maxAnisotropy;
  }

  _finish(key, canvas, { repeatX = 1, repeatY = 1, srgb = true, wrap = true } = {}) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = Math.min(8, this.maxAnisotropy);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    if (wrap) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    this.cache.set(key, tex);
    return tex;
  }

  getRoadAsphalt(repeatX = 1, repeatY = 1) {
    const key = `asphalt_${repeatX}_${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const { canvas, ctx } = makeCanvas(512, 512);
    ctx.fillStyle = '#53565c';
    ctx.fillRect(0, 0, 512, 512);

    // Aggregate speckle
    for (let i = 0; i < 16000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = 58 + Math.floor(Math.random() * 48);
      ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
      ctx.fillRect(x, y, 2, 2);
    }
    // Subtle dusty tire sheen
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, 'rgba(182,158,125,0.22)');
    grad.addColorStop(0.14, 'rgba(0,0,0,0)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.04)');
    grad.addColorStop(0.86, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(182,158,125,0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Hairline cracks
    ctx.strokeStyle = 'rgba(24,25,28,0.5)';
    ctx.lineWidth = 1.5;
    for (let c = 0; c < 4; c++) {
      ctx.beginPath();
      let cx = Math.random() * 512;
      let cy = Math.random() * 512;
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 6; s++) {
        cx += (Math.random() - 0.5) * 45;
        cy += (Math.random() - 0.5) * 45;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
    return this._finish(key, canvas, { repeatX, repeatY });
  }

  getPaverSidewalk(repeatX = 1, repeatY = 1) {
    const key = `paver_${repeatX}_${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = '#9c9284';
    ctx.fillRect(0, 0, 256, 256);

    const cols = 4;
    const rows = 8;
    const cw = 256 / cols;
    const ch = 256 / rows;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw / 2);
      for (let c = -1; c <= cols; c++) {
        const isAccent = (r + c) % 3 === 0;
        const jitter = (hash2d(c + 10, r + 5) - 0.5) * 18;
        if (isAccent) {
          ctx.fillStyle = `rgb(${168 + jitter},${120 + jitter * 0.7},${98 + jitter * 0.6})`;
        } else {
          ctx.fillStyle = `rgb(${164 + jitter},${156 + jitter},${144 + jitter})`;
        }
        ctx.fillRect(c * cw + offset + 2, r * ch + 2, cw - 4, ch - 4);
      }
    }
    // Fine dusty grit
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = `rgba(90,75,58,${Math.random() * 0.14})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    return this._finish(key, canvas, { repeatX, repeatY });
  }

  getKerbStripe(repeatX = 8) {
    const key = `kerb_${repeatX}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const { canvas, ctx } = makeCanvas(256, 64);
    ctx.fillStyle = '#e6b422';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = '#25272b';
    ctx.fillRect(128, 0, 128, 64);
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = `rgba(60,50,40,${Math.random() * 0.16})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 64, 3, 2);
    }
    return this._finish(key, canvas, { repeatX, repeatY: 1 });
  }

  getStuccoWall(hexColor, repeatX = 2, repeatY = 2) {
    const key = `stucco_${hexColor}_${repeatX}_${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = hexColor;
    ctx.fillRect(0, 0, 256, 256);

    const base = new THREE.Color(hexColor);
    const br = Math.round(base.r * 255);
    const bg = Math.round(base.g * 255);
    const bb = Math.round(base.b * 255);

    // Fine natural Indian plaster grain (sharp even up close)
    for (let i = 0; i < 4200; i++) {
      const delta = (Math.random() - 0.5) * 18;
      ctx.fillStyle = `rgba(${Math.max(0, Math.min(255, br + delta))},${Math.max(0, Math.min(255, bg + delta))},${Math.max(0, Math.min(255, bb + delta))},0.22)`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 1 + Math.random() * 2);
    }

    // Monsoon weathering gradient at bottom
    const grime = ctx.createLinearGradient(0, 180, 0, 256);
    grime.addColorStop(0, 'rgba(72,62,48,0)');
    grime.addColorStop(1, 'rgba(72,62,48,0.28)');
    ctx.fillStyle = grime;
    ctx.fillRect(0, 180, 256, 76);

    // Subtle top cornice shadow
    const topShadow = ctx.createLinearGradient(0, 0, 0, 26);
    topShadow.addColorStop(0, 'rgba(30,25,20,0.22)');
    topShadow.addColorStop(1, 'rgba(30,25,20,0)');
    ctx.fillStyle = topShadow;
    ctx.fillRect(0, 0, 256, 26);

    return this._finish(key, canvas, { repeatX, repeatY });
  }

  getShutter(tint = '#5d6b73') {
    const key = `shutter_${tint}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 12) {
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(0, y, 256, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fillRect(0, y + 6, 256, 4);
    }
    // Lock handle bar
    ctx.fillStyle = '#2a2e33';
    ctx.fillRect(24, 210, 208, 10);
    ctx.fillStyle = '#181a1d';
    ctx.fillRect(114, 198, 28, 32);
    // Dust at bottom
    const g = ctx.createLinearGradient(0, 190, 0, 256);
    g.addColorStop(0, 'rgba(130,105,78,0)');
    g.addColorStop(1, 'rgba(130,105,78,0.32)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 190, 256, 66);
    return this._finish(key, canvas, { wrap: false });
  }

  getSign(title, subtitle = '', bg = '#1b4965', fg = '#ffcf56') {
    const key = `sign_${title}_${subtitle}_${bg}_${fg}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const { canvas, ctx } = makeCanvas(512, 128);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 128);

    // Crisp outer frame
    ctx.strokeStyle = fg;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);

    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = title.length > 20 ? 32 : 38;
    ctx.font = `800 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
    ctx.fillText(title, 256, subtitle ? 50 : 66);

    if (subtitle) {
      ctx.globalAlpha = 0.88;
      ctx.font = '600 18px "Inter", system-ui, sans-serif';
      ctx.fillText(subtitle, 256, 90);
      ctx.globalAlpha = 1;
    }
    return this._finish(key, canvas, { wrap: false });
  }

  getDirectionBoard(line1, line2) {
    const key = `dir_${line1}_${line2}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const { canvas, ctx } = makeCanvas(512, 192);
    ctx.fillStyle = '#0f6a43';
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = '#f2f5f3';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 492, 172);
    ctx.fillStyle = '#f8faf9';
    ctx.font = '700 30px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(line1, 256, 66);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(36, 98, 440, 3);
    ctx.fillStyle = '#f8faf9';
    ctx.fillText(line2, 256, 134);
    return this._finish(key, canvas, { wrap: false });
  }

  getWoodCrate() {
    const key = 'wood_crate';
    if (this.cache.has(key)) return this.cache.get(key);
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = '#a47144';
    ctx.fillRect(0, 0, 256, 256);

    // Horizontal planks
    for (let y = 0; y < 256; y += 42) {
      const d = (Math.random() - 0.5) * 18;
      ctx.fillStyle = `rgb(${164 + d},${113 + d * 0.7},${68 + d * 0.5})`;
      ctx.fillRect(0, y + 2, 256, 38);
      ctx.fillStyle = 'rgba(40,22,10,0.45)';
      ctx.fillRect(0, y, 256, 2);
    }
    // Diagonal brace
    ctx.strokeStyle = '#8b5a2f';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(20, 236);
    ctx.lineTo(236, 20);
    ctx.stroke();

    // Outer frame
    ctx.strokeStyle = '#734824';
    ctx.lineWidth = 28;
    ctx.strokeRect(0, 0, 256, 256);
    // Inner frame bevel
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, 220, 220);
    // Nails
    ctx.fillStyle = '#2d2d2d';
    const pts = [14, 242];
    for (const px of pts) {
      for (const py of pts) {
        ctx.beginPath();
        ctx.arc(px, py, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return this._finish(key, canvas, { wrap: false });
  }

  getMetalCrate() {
    const key = 'metal_crate';
    if (this.cache.has(key)) return this.cache.get(key);
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = '#4c5b5c';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 24; x < 236; x += 28) {
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fillRect(x, 22, 10, 212);
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      ctx.fillRect(x + 10, 22, 8, 212);
    }
    ctx.strokeStyle = '#333e3f';
    ctx.lineWidth = 24;
    ctx.strokeRect(0, 0, 256, 256);
    // Hazard stencil strip
    ctx.fillStyle = '#e09f3e';
    ctx.fillRect(46, 118, 164, 20);
    ctx.fillStyle = '#222628';
    ctx.font = '700 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('GGM • CARGO 12', 128, 132);
    // Rivets
    ctx.fillStyle = '#222829';
    for (let r = 20; r <= 236; r += 36) {
      ctx.fillRect(10, r, 5, 5);
      ctx.fillRect(241, r, 5, 5);
    }
    return this._finish(key, canvas, { wrap: false });
  }

  getJerseyBarrier() {
    const key = 'jersey_barrier';
    if (this.cache.has(key)) return this.cache.get(key);
    const { canvas, ctx } = makeCanvas(256, 128);
    ctx.fillStyle = '#c8c0b0';
    ctx.fillRect(0, 0, 256, 128);
    // Yellow/black painted hazard stripe band across upper half
    for (let x = -64; x < 320; x += 64) {
      ctx.fillStyle = '#f2b705';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 32, 0);
      ctx.lineTo(x + 12, 68);
      ctx.lineTo(x - 20, 68);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#1f2326';
      ctx.beginPath();
      ctx.moveTo(x + 32, 0);
      ctx.lineTo(x + 64, 0);
      ctx.lineTo(x + 44, 68);
      ctx.lineTo(x + 12, 68);
      ctx.closePath();
      ctx.fill();
    }
    // Dusty concrete base
    for (let i = 0; i < 800; i++) {
      ctx.fillStyle = `rgba(90,82,70,${Math.random() * 0.22})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 128, 3, 2);
    }
    return this._finish(key, canvas, { wrap: false });
  }

  getNumberPlate(text, bg = '#f5f5f2') {
    const key = `plate_${text}_${bg}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const { canvas, ctx } = makeCanvas(256, 64);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#1b1d20';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 56);
    ctx.fillStyle = '#1442a6';
    ctx.fillRect(6, 6, 28, 52);
    ctx.fillStyle = '#fff';
    ctx.font = '700 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('IND', 20, 38);
    ctx.fillStyle = '#15171a';
    ctx.font = '800 26px "JetBrains Mono", monospace';
    ctx.fillText(text, 142, 41);
    return this._finish(key, canvas, { wrap: false });
  }

  getStripedAwning(color) {
    const key = `awning_${color}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const { canvas, ctx } = makeCanvas(256, 128);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = 'rgba(255,248,236,0.78)';
    for (let x = 0; x < 256; x += 64) {
      ctx.fillRect(x, 0, 28, 128);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, 108, 256, 20);
    return this._finish(key, canvas, { repeatX: 2, repeatY: 1 });
  }

  getWindowTexture() {
    const key = 'window_pane';
    if (this.cache.has(key)) return this.cache.get(key);
    const { canvas, ctx } = makeCanvas(128, 128);
    const grad = ctx.createLinearGradient(0, 0, 128, 128);
    grad.addColorStop(0, '#3a5469');
    grad.addColorStop(0.45, '#597a91');
    grad.addColorStop(0.55, '#2b3d4d');
    grad.addColorStop(1, '#1d2833');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    // Security grill lines (classic North Indian window grills)
    ctx.strokeStyle = 'rgba(25,28,32,0.8)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 120, 120);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 0);
    ctx.lineTo(64, 128);
    ctx.moveTo(0, 64);
    ctx.lineTo(128, 64);
    ctx.moveTo(32, 0);
    ctx.lineTo(32, 128);
    ctx.moveTo(96, 0);
    ctx.lineTo(96, 128);
    ctx.stroke();
    return this._finish(key, canvas, { wrap: false });
  }

  getRoadCenterLines() {
    const key = 'road_dash';
    if (this.cache.has(key)) return this.cache.get(key);
    const { canvas, ctx } = makeCanvas(256, 32);
    ctx.clearRect(0, 0, 256, 32);
    ctx.fillStyle = 'rgba(240,232,208,0.72)';
    ctx.fillRect(16, 10, 118, 12);
    return this._finish(key, canvas, { repeatX: 12, repeatY: 1 });
  }

  dispose() {
    for (const tex of this.cache.values()) {
      tex.dispose();
    }
    this.cache.clear();
  }
}
