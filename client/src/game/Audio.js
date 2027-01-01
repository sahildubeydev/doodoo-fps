// Procedural Web Audio API sound engine for DooDoo FPS
// Zero external asset failures, instant loading, independent channel mixing & mute.

export class SoundEngine {
  constructor(initialSettings = {}) {
    this.ctx = null;
    this.noiseBuffer = null;
    this.muted = !!initialSettings.muted;
    this.volumes = {
      master: initialSettings.masterVolume ?? 0.75,
      weapons: initialSettings.weaponsVolume ?? 0.85,
      environment: initialSettings.environmentVolume ?? 0.35,
      movement: initialSettings.movementVolume ?? 0.65,
      ui: initialSettings.uiVolume ?? 0.6,
    };
    this.buses = {};
    this.ambientStarted = false;
    this.ambientTimer = null;
    this.lastShotTs = 0;
  }

  unlock() {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this._buildBuses();
        this._buildNoiseBuffer();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this.ambientStarted && this.ctx.state === 'running') {
        this._startAmbience();
      }
    } catch {
      // Ignore audio failures in headless/restricted browsers
    }
  }

  _buildBuses() {
    this.buses.master = this.ctx.createGain();
    this.buses.master.connect(this.ctx.destination);
    for (const name of ['weapons', 'environment', 'movement', 'ui']) {
      const g = this.ctx.createGain();
      g.connect(this.buses.master);
      this.buses[name] = g;
    }
    this.applyVolumes();
  }

  _buildNoiseBuffer() {
    const length = this.ctx.sampleRate * 1.2;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  updateSettings(settings = {}) {
    if (settings.muted !== undefined) this.muted = !!settings.muted;
    if (settings.masterVolume !== undefined) this.volumes.master = settings.masterVolume;
    if (settings.weaponsVolume !== undefined) this.volumes.weapons = settings.weaponsVolume;
    if (settings.environmentVolume !== undefined) this.volumes.environment = settings.environmentVolume;
    if (settings.movementVolume !== undefined) this.volumes.movement = settings.movementVolume;
    if (settings.uiVolume !== undefined) this.volumes.ui = settings.uiVolume;
    this.applyVolumes();
  }

  applyVolumes() {
    if (!this.buses.master) return;
    const t = this.ctx.currentTime;
    this.buses.master.gain.setTargetAtTime(this.muted ? 0 : this.volumes.master, t, 0.02);
    for (const name of ['weapons', 'environment', 'movement', 'ui']) {
      this.buses[name].gain.setTargetAtTime(this.volumes[name], t, 0.02);
    }
  }

  _ready() {
    return this.ctx && this.ctx.state === 'running' && this.noiseBuffer;
  }

  _makeNoise(duration, filterType, freq, q = 1, gainVal = 0.4, bus = 'weapons', startDelay = 0) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime + startDelay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, t);
    filter.Q.setValueAtTime(q, t);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(gainVal, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.buses[bus]);
    src.start(t, Math.random() * 0.4, duration + 0.05);
  }

  _makeTone(type, startFreq, endFreq, duration, gainVal = 0.3, bus = 'weapons', startDelay = 0) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime + startDelay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(gainVal, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(this.buses[bus]);
    osc.start(t);
    osc.stop(t + duration + 0.03);
  }

  playShot(weaponId, distance = 0) {
    if (!this._ready()) return;
    const now = performance.now();
    if (distance === 0 && now - this.lastShotTs < 35) return;
    if (distance === 0) this.lastShotTs = now;

    const atten = distance <= 1 ? 1 : Math.max(0.12, 1 / (1 + distance * 0.08));

    if (weaponId === 'rifle') {
      this._makeTone('sawtooth', 210, 52, 0.095, 0.42 * atten, 'weapons');
      this._makeNoise(0.11, 'bandpass', 1750, 0.75, 0.55 * atten, 'weapons');
      this._makeNoise(0.045, 'highpass', 3600, 0.9, 0.25 * atten, 'weapons');
    } else if (weaponId === 'shotgun') {
      this._makeTone('triangle', 145, 32, 0.22, 0.68 * atten, 'weapons');
      this._makeNoise(0.28, 'lowpass', 2200, 0.6, 0.78 * atten, 'weapons');
      this._makeNoise(0.12, 'bandpass', 950, 1.2, 0.45 * atten, 'weapons');
      // Pump rack mechanical chik-chak
      if (distance < 6) {
        this._makeNoise(0.05, 'bandpass', 2600, 2.5, 0.16 * atten, 'weapons', 0.26);
        this._makeNoise(0.05, 'bandpass', 1900, 2.4, 0.18 * atten, 'weapons', 0.36);
      }
    } else {
      // Pistol — crisp tight snap
      this._makeTone('triangle', 320, 78, 0.075, 0.34 * atten, 'weapons');
      this._makeNoise(0.085, 'bandpass', 2600, 1.1, 0.42 * atten, 'weapons');
    }
  }

  playReload(weaponId) {
    if (!this._ready()) return;
    if (weaponId === 'shotgun') {
      this._makeNoise(0.06, 'bandpass', 2100, 3.0, 0.22, 'weapons', 0.1);
      this._makeNoise(0.06, 'bandpass', 1800, 3.0, 0.22, 'weapons', 0.45);
      this._makeNoise(0.06, 'bandpass', 2400, 2.5, 0.25, 'weapons', 0.85);
      this._makeTone('square', 420, 180, 0.05, 0.1, 'weapons', 1.2);
    } else {
      // Mag out -> mag in -> rack
      this._makeNoise(0.05, 'bandpass', 1800, 3.2, 0.2, 'weapons', 0.08);
      this._makeTone('triangle', 260, 120, 0.045, 0.14, 'weapons', 0.45);
      this._makeNoise(0.06, 'highpass', 2200, 2.4, 0.22, 'weapons', 0.8);
      this._makeNoise(0.07, 'bandpass', 3000, 2.0, 0.24, 'weapons', 1.0);
    }
  }

  playSwitch() {
    if (!this._ready()) return;
    this._makeNoise(0.06, 'bandpass', 1600, 1.8, 0.14, 'movement');
    this._makeTone('triangle', 480, 300, 0.04, 0.08, 'movement', 0.04);
  }

  playImpact(surface = 'wall') {
    if (!this._ready()) return;
    if (surface === 'car' || surface === 'metal_crate' || surface === 'pole') {
      this._makeTone('sine', 1650 + Math.random() * 450, 900, 0.09, 0.12, 'weapons');
      this._makeNoise(0.05, 'highpass', 3200, 1.4, 0.14, 'weapons');
    } else {
      this._makeNoise(0.06, 'bandpass', 1100 + Math.random() * 350, 1.2, 0.14, 'weapons');
    }
  }

  playHitMarker(isHeadshot = false) {
    if (!this._ready()) return;
    if (isHeadshot) {
      this._makeTone('sine', 1500, 1180, 0.065, 0.24, 'weapons');
      this._makeTone('sine', 2100, 1750, 0.09, 0.22, 'weapons', 0.045);
    } else {
      this._makeTone('triangle', 1200, 620, 0.05, 0.2, 'weapons');
    }
  }

  playFootstep(sprinting = false) {
    if (!this._ready()) return;
    const freq = 320 + Math.random() * 140;
    this._makeNoise(0.055, 'lowpass', freq, 1.2, sprinting ? 0.16 : 0.09, 'movement');
  }

  playJump() {
    if (!this._ready()) return;
    this._makeTone('sine', 140, 210, 0.08, 0.12, 'movement');
  }

  playLand(intensity = 0.5) {
    if (!this._ready()) return;
    const g = Math.min(0.28, 0.09 + intensity * 0.16);
    this._makeTone('sine', 110, 42, 0.1, g, 'movement');
    this._makeNoise(0.065, 'lowpass', 360, 0.9, g * 0.7, 'movement');
  }

  playDamage() {
    if (!this._ready()) return;
    this._makeTone('sawtooth', 165, 58, 0.13, 0.26, 'movement');
    this._makeNoise(0.09, 'lowpass', 520, 1.0, 0.22, 'movement');
  }

  playKill() {
    if (!this._ready()) return;
    this._makeTone('triangle', 660, 660, 0.08, 0.18, 'ui', 0);
    this._makeTone('triangle', 880, 990, 0.18, 0.22, 'ui', 0.07);
  }

  playDeath() {
    if (!this._ready()) return;
    this._makeTone('sawtooth', 260, 65, 0.45, 0.22, 'movement');
  }

  playRespawn() {
    if (!this._ready()) return;
    this._makeTone('sine', 330, 660, 0.25, 0.14, 'ui');
  }

  playCountdown(sec) {
    if (!this._ready()) return;
    if (sec > 0) {
      this._makeTone('sine', 520, 490, 0.11, 0.18, 'ui');
    } else {
      this._makeTone('triangle', 780, 1040, 0.26, 0.24, 'ui');
    }
  }

  playVictory() {
    if (!this._ready()) return;
    [523, 659, 784, 1046].forEach((f, i) => {
      this._makeTone('triangle', f, f, 0.28, 0.16, 'ui', i * 0.09);
    });
  }

  playDefeat() {
    if (!this._ready()) return;
    [330, 293, 246, 196].forEach((f, i) => {
      this._makeTone('sawtooth', f, f * 0.96, 0.3, 0.11, 'ui', i * 0.11);
    });
  }

  playUI(type = 'click') {
    if (!this._ready()) return;
    if (type === 'hover') {
      this._makeTone('sine', 680, 740, 0.03, 0.04, 'ui');
    } else if (type === 'error') {
      this._makeTone('sawtooth', 220, 175, 0.12, 0.1, 'ui');
    } else {
      this._makeTone('triangle', 540, 380, 0.055, 0.11, 'ui');
    }
  }

  _startAmbience() {
    if (this.ambientStarted || !this._ready()) return;
    this.ambientStarted = true;

    // Subtle warm Gurugram distant traffic / breeze bed
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    const g = this.ctx.createGain();
    g.gain.value = 0.09;
    src.connect(lp);
    lp.connect(g);
    g.connect(this.buses.environment);
    src.start();

    // Occasional faint distant horn or bird chirp for Indian neighborhood flavor
    this.ambientTimer = setInterval(() => {
      if (!this._ready() || this.muted || this.volumes.environment < 0.05) return;
      const r = Math.random();
      if (r < 0.35) {
        // Distant afternoon bird chirp
        const f = 2200 + Math.random() * 800;
        this._makeTone('sine', f, f * 1.18, 0.08, 0.018, 'environment', 0);
        this._makeTone('sine', f * 1.12, f * 0.94, 0.07, 0.015, 'environment', 0.11);
      } else if (r < 0.55) {
        // Soft distant traffic double-horn (classic Delhi-NCR feel!)
        this._makeTone('triangle', 415, 412, 0.16, 0.016, 'environment', 0);
        this._makeTone('triangle', 415, 410, 0.2, 0.015, 'environment', 0.24);
      }
    }, 6500);
  }

  dispose() {
    if (this.ambientTimer) {
      clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
