import * as THREE from 'three';
import {
  MATCH_STATES,
  NETWORK_CONFIG,
  PHYSICS,
  WEAPONS,
  WEAPON_ORDER,
  clamp,
  lerpAngle,
} from '@shared/constants.js';
import { hasLineOfSight } from '@shared/collision.js';
import { GameScene } from './Scene.js';
import { GGMMap } from './Map.js';
import { FPSCamera } from './Camera.js';
import { FPSControls } from './Controls.js';
import { ClientPhysics } from './Physics.js';
import { WeaponView } from './Weapons.js';
import { RemotePlayerModel } from './Player.js';
import { SoundEngine } from './Audio.js';
import { EffectsManager } from './Effects.js';

export class DooDooGame {
  constructor(canvas, socketClient, ui, settings) {
    this.canvas = canvas;
    this.socket = socketClient;
    this.ui = ui;
    this.settings = { ...settings };

    this.gameScene = new GameScene(canvas, this.settings);
    this.scene = this.gameScene.scene;
    const maxAniso = this.gameScene.renderer.capabilities.getMaxAnisotropy();
    this.map = new GGMMap(this.scene, maxAniso);

    this.fpsCamera = new FPSCamera(window.innerWidth, window.innerHeight);
    this.scene.add(this.fpsCamera.camera);

    this.weapons = new WeaponView(this.gameScene.vmCamera, this.fpsCamera.camera, maxAniso);
    this.effects = new EffectsManager(this.scene);
    this.audio = new SoundEngine(this.settings);
    this.physics = new ClientPhysics();

    this.controls = new FPSControls(canvas, {
      sensitivity: this.settings.sensitivity,
      onEscape: () => this._handleEscape(),
      onReload: () => this._tryReload(),
      onSwitchWeapon: (wid) => this._trySwitchWeapon(wid),
      onLookSway: (dx, dy) => this.weapons.addLookSway(dx, dy),
      onPointerLockChange: (locked, wasLocked) => {
        if (!locked && wasLocked && this.mode === 'playing' && !this.ui.isPauseOpen() && !this.ui.isModalOpen()) {
          this.setPaused(true);
        }
      },
    });

    // Session & match state
    this.mode = 'menu'; // menu | lobby | countdown | playing | results
    this.paused = false;
    this.myId = null;
    this.mySlot = null;
    this.roomCode = null;
    this.latestMe = null;
    this.latestOpp = null;
    this.remoteModel = null;
    this.oppSnapshots = []; // timestamped snapshots for smooth interpolation
    this.matchElapsedMs = 0;
    this.lastKillerText = '';

    // Networking & local weapon timers
    this.inputSeq = 0;
    this.inputSendAccum = 0;
    this.localNextFireAt = 0;
    this.shootInFlight = false;
    this.localReloading = false;
    this.activeWeapon = 'rifle';
    this.footstepTimer = 0;
    this.crosshairSpread = 5;

    // Frame timing & FPS measurement
    this.rafId = null;
    this.lastFrameTime = performance.now();
    this.elapsedSec = 0;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.currentFps = 60;

    this._onResize = () => {
      const { width, height } = this.gameScene.resize();
      this.fpsCamera.setAspect(width, height);
    };
    window.addEventListener('resize', this._onResize);

    // Unlock Web Audio on first user interaction
    this._unlockAudio = () => this.audio.unlock();
    window.addEventListener('pointerdown', this._unlockAudio, { passive: true });
    window.addEventListener('keydown', this._unlockAudio, { passive: true });

    this._bindSocketEvents();
    this._startLoop();
  }

  _bindSocketEvents() {
    this.socket.on('connection_change', ({ connected }) => {
      this.ui.menu.setConnection(connected);
      if (!connected && this.mode !== 'menu') {
        this.ui.toast('Connection lost — trying to reconnect...');
      } else if (connected && this.socket.session?.reconnectToken && this.roomCode) {
        this.socket.reconnectRoom(this.socket.session.code, this.socket.session.reconnectToken).then((res) => {
          if (res.ok) {
            this.ui.toast('Reconnected to match!');
            this._applyRoomState(res);
          }
        });
      }
    });

    this.socket.on('connection_error', () => {
      if (this.mode === 'menu') {
        this.ui.menu.setConnection(false);
      }
    });

    this.socket.on('ping_update', ({ pingMs }) => {
      if (this.mode === 'playing' || this.mode === 'countdown') {
        this.ui.hud.pingEl.textContent = `${pingMs} ms`;
      }
    });

    this.socket.on('lobby_update', (lobby) => {
      if (!this.roomCode || lobby.code !== this.roomCode) return;
      this.ui.lobby.update(lobby, this.myId);
    });

    this.socket.on('opponent_joined', ({ name }) => {
      this.audio.playUI('click');
      this.ui.toast(`${name} joined the lobby.`);
    });

    this.socket.on('opponent_left', ({ name }) => {
      this.ui.toast(`${name} left the room.`);
    });

    this.socket.on('opponent_disconnected', ({ name }) => {
      this.ui.toast(`${name} disconnected — waiting 25s for reconnect.`);
    });

    this.socket.on('opponent_reconnected', ({ name }) => {
      this.ui.toast(`${name} reconnected!`);
    });

    this.socket.on('match_countdown', (payload) => {
      this.mode = 'countdown';
      this.paused = false;
      this.lastKillerText = '';
      this.oppSnapshots = [];
      this._ingestPlayers(payload.players, performance.now());
      if (this.latestMe) {
        this.physics.reset(this.latestMe);
        this.controls.setAngles(this.latestMe.yaw, 0);
        this.fpsCamera.setAngles(this.latestMe.yaw, 0);
        this.activeWeapon = this.latestMe.activeWeapon || 'rifle';
        this.weapons.switchWeapon(this.activeWeapon, 150);
      }
      this.controls.setEnabled(true);
      this.audio.playCountdown(payload.seconds);
      this.ui.showCountdown(payload.seconds);
    });

    this.socket.on('countdown_tick', ({ seconds }) => {
      this.audio.playCountdown(seconds);
      this.ui.showCountdown(seconds);
    });

    this.socket.on('countdown_cancelled', ({ reason }) => {
      this.mode = 'lobby';
      this.controls.setEnabled(false);
      this.controls.exitPointerLock();
      this.ui.hideCountdown();
      this.ui.toast(reason || 'Countdown cancelled.');
      this.ui.lobby.show();
    });

    this.socket.on('match_started', (payload) => {
      this.mode = 'playing';
      this.paused = false;
      this.matchElapsedMs = 0;
      this.lastKillerText = '';
      this.localNextFireAt = 0;
      this.localReloading = false;
      this._ingestPlayers(payload.players, performance.now());
      if (this.latestMe) {
        this.physics.reset(this.latestMe);
        this.controls.setAngles(this.latestMe.yaw, 0);
        this.fpsCamera.setAngles(this.latestMe.yaw, 0);
      }
      this.audio.playCountdown(0);
      this.ui.showPlaying();
      this.controls.setEnabled(true);
      this.controls.requestPointerLock();
    });

    this.socket.on('state_snapshot', (snap) => {
      if (this.mode !== 'playing' && this.mode !== 'countdown') return;
      this.matchElapsedMs = snap.elapsedMs || 0;
      this._ingestPlayers(snap.players, performance.now());
      if (this.latestMe && this.latestMe.alive) {
        this.physics.reconcile(this.latestMe, NETWORK_CONFIG.MAX_POSITION_DESYNC);
      }
      if (this.latestMe) {
        this.activeWeapon = this.latestMe.activeWeapon || this.activeWeapon;
        this.localReloading = !!this.latestMe.reloading;
      }
    });

    this.socket.on('shot_fired', (evt) => {
      const isMe = evt.shooterId === this.myId;
      const weapon = WEAPONS[evt.weaponId] || WEAPONS.rifle;
      const startPos = new THREE.Vector3(evt.ox, evt.oy, evt.oz);

      if (isMe) {
        this.weapons.getMuzzleWorldPosition(startPos);
        this.weapons.triggerFire(evt.weaponId);
        this.fpsCamera.addRecoil(evt.weaponId);
        this.audio.playShot(evt.weaponId, 0);
        this.crosshairSpread = Math.min(22, this.crosshairSpread + (evt.weaponId === 'shotgun' ? 9 : 4.2));
        const right = new THREE.Vector3(Math.cos(this.controls.yaw), 0, -Math.sin(this.controls.yaw));
        this.effects.spawnCasing(startPos, right);
        if (this.latestMe) {
          this.latestMe.ammo[evt.weaponId] = evt.ammoRemaining;
        }
      } else {
        if (this.remoteModel) {
          this.remoteModel.triggerShootFlash();
          this.remoteModel.getMuzzleWorldPos(startPos);
        }
        const dist = this.latestMe
          ? Math.hypot(evt.ox - this.physics.state.x, evt.oz - this.physics.state.z)
          : 10;
        this.audio.playShot(evt.weaponId, dist);
      }

      if (Array.isArray(evt.tracers)) {
        for (let i = 0; i < evt.tracers.length; i++) {
          const t = evt.tracers[i];
          const end = { x: t.ex, y: t.ey, z: t.ez };
          this.effects.spawnTracer(startPos, end, weapon.tracerColor);
          if (t.surface && t.surface !== 'sky') {
            this.effects.spawnImpact(end, { x: t.nx, y: t.ny, z: t.nz }, t.surface);
            if (!t.hitPlayer && i === 0) {
              this.audio.playImpact(t.surface);
            }
          }
        }
      }
    });

    this.socket.on('reload_started', (evt) => {
      if (evt.playerId === this.myId) {
        this.localReloading = true;
        this.weapons.triggerReload(evt.durationMs);
        this.audio.playReload(evt.weaponId);
      }
    });

    this.socket.on('reload_complete', (evt) => {
      if (evt.playerId === this.myId) {
        this.localReloading = false;
        if (this.latestMe) this.latestMe.ammo[evt.weaponId] = evt.ammo;
      }
    });

    this.socket.on('weapon_switched', (evt) => {
      if (evt.playerId === this.myId) {
        this.activeWeapon = evt.weaponId;
        this.localReloading = false;
        this.weapons.switchWeapon(evt.weaponId, evt.switchTimeMs);
        this.audio.playSwitch();
      }
    });

    this.socket.on('player_hit', (evt) => {
      if (evt.attackerId === this.myId) {
        this.ui.hud.triggerHitMarker(evt.headshot);
        this.audio.playHitMarker(evt.headshot);
        if (this.remoteModel) this.remoteModel.triggerHitFlash();
      } else if (evt.victimId === this.myId) {
        this.ui.hud.triggerDamageFlash();
        this.fpsCamera.addDamageShake();
        this.audio.playDamage();
        if (this.latestMe) this.latestMe.health = evt.victimHealth;
      }
    });

    this.socket.on('shot_blocked_shield', (evt) => {
      if (evt.attackerId === this.myId) {
        this.ui.toast('Target has spawn protection');
      }
    });

    this.socket.on('player_killed', (evt) => {
      this.ui.hud.addKillFeed(evt);
      if (evt.killerId === this.myId) {
        this.audio.playKill();
      } else if (evt.victimId === this.myId) {
        this.audio.playDeath();
        const w = WEAPONS[evt.weaponId]?.shortName || evt.weaponId;
        this.lastKillerText = `Eliminated by ${evt.killerName} [${w}]`;
        this.weapons.cancelReload();
        this.localReloading = false;
      }
    });

    this.socket.on('player_respawned', (evt) => {
      if (evt.playerId === this.myId) {
        this.latestMe = evt.player;
        this.physics.reset(evt.player);
        this.controls.setAngles(evt.player.yaw, 0);
        this.fpsCamera.setAngles(evt.player.yaw, 0);
        this.activeWeapon = evt.player.activeWeapon || 'rifle';
        this.weapons.switchWeapon(this.activeWeapon, 150);
        this.localReloading = false;
        this.lastKillerText = '';
        this.audio.playRespawn();
      } else {
        this.latestOpp = evt.player;
      }
    });

    this.socket.on('match_ended', (payload) => {
      this.mode = 'results';
      this.paused = false;
      this.controls.setEnabled(false);
      this.controls.exitPointerLock();
      this.ui.showResults(payload, this.myId);
      if (payload.winnerId === this.myId) this.audio.playVictory();
      else if (payload.winnerId !== null) this.audio.playDefeat();
    });

    this.socket.on('rematch_update', (payload) => {
      this.ui.results.updateRematch(payload, this.myId);
    });
  }

  _ingestPlayers(players, nowMs) {
    if (!Array.isArray(players)) return;
    for (const p of players) {
      if (p.id === this.myId) {
        this.latestMe = p;
      } else {
        this.latestOpp = p;
        this._ensureRemoteModel(p);
        this.oppSnapshots.push({ time: nowMs, state: p });
        if (this.oppSnapshots.length > NETWORK_CONFIG.SNAPSHOT_HISTORY_SIZE) {
          this.oppSnapshots.shift();
        }
      }
    }
  }

  _ensureRemoteModel(opp) {
    if (!this.remoteModel || this.remoteModel.slot !== opp.slot) {
      if (this.remoteModel) this.remoteModel.dispose();
      this.remoteModel = new RemotePlayerModel(this.scene, { slot: opp.slot, name: opp.name });
    } else {
      this.remoteModel.setName(opp.name);
    }
  }

  _getInterpolatedOpponent(nowMs) {
    const snaps = this.oppSnapshots;
    if (snaps.length === 0) return this.latestOpp;
    const renderTime = nowMs - NETWORK_CONFIG.INTERPOLATION_DELAY_MS;
    if (snaps.length === 1 || renderTime <= snaps[0].time) return snaps[0].state;
    const last = snaps[snaps.length - 1];
    if (renderTime >= last.time) return last.state;

    for (let i = 0; i < snaps.length - 1; i++) {
      const a = snaps[i];
      const b = snaps[i + 1];
      if (renderTime >= a.time && renderTime <= b.time) {
        const span = Math.max(1, b.time - a.time);
        const t = clamp((renderTime - a.time) / span, 0, 1);
        return {
          ...b.state,
          x: a.state.x + (b.state.x - a.state.x) * t,
          y: a.state.y + (b.state.y - a.state.y) * t,
          z: a.state.z + (b.state.z - a.state.z) * t,
          yaw: lerpAngle(a.state.yaw, b.state.yaw, t),
          pitch: a.state.pitch + (b.state.pitch - a.state.pitch) * t,
        };
      }
    }
    return last.state;
  }

  _applyRoomState(res) {
    this.myId = res.playerId;
    this.mySlot = res.slot;
    this.roomCode = res.code;
    this.socket.saveSession({
      code: res.code,
      reconnectToken: res.reconnectToken,
    });

    if (res.matchState === MATCH_STATES.PLAYING) {
      this.mode = 'playing';
      this._ingestPlayers(res.players, performance.now());
      if (this.latestMe) {
        this.physics.reset(this.latestMe);
        this.controls.setAngles(this.latestMe.yaw, this.latestMe.pitch || 0);
      }
      this.ui.showPlaying();
      this.controls.setEnabled(true);
    } else {
      this.mode = 'lobby';
      this.ui.showLobby(res.lobby, this.myId);
    }
  }

  // ==================== UI ACTION HANDLERS ====================
  async createRoom(name) {
    this.audio.unlock();
    this.audio.playUI('click');
    this.ui.menu.setBusy(true);
    const res = await this.socket.createRoom(name);
    this.ui.menu.setBusy(false);
    if (!res.ok) {
      this.audio.playUI('error');
      this.ui.menu.setError(res.message || 'Could not create room.');
      return;
    }
    this._applyRoomState(res);
  }

  async createBotRoom(name, difficulty = 'medium') {
    this.audio.unlock();
    this.audio.playUI('click');
    this.ui.menu.setBusy(true);
    const res = await this.socket.createBotRoom(name, difficulty);
    this.ui.menu.setBusy(false);
    if (!res.ok) {
      this.audio.playUI('error');
      this.ui.menu.setError(res.message || 'Could not start AI match.');
      return;
    }
    this._applyRoomState(res);
  }

  async joinRoom(code, name) {
    this.audio.unlock();
    this.audio.playUI('click');
    this.ui.menu.setBusy(true);
    const res = await this.socket.joinRoom(code, name);
    this.ui.menu.setBusy(false);
    if (!res.ok) {
      this.audio.playUI('error');
      this.ui.menu.setError(res.message || 'Could not join room.');
      return;
    }
    this._applyRoomState(res);
  }

  async toggleReady(ready) {
    this.audio.unlock();
    this.audio.playUI('click');
    await this.socket.setReady(ready);
  }

  async leaveRoom() {
    this.audio.playUI('click');
    await this.socket.leaveRoom();
    this.roomCode = null;
    this.myId = null;
    this.latestMe = null;
    this.latestOpp = null;
    this.oppSnapshots = [];
    if (this.remoteModel) {
      this.remoteModel.dispose();
      this.remoteModel = null;
    }
    this.mode = 'menu';
    this.paused = false;
    this.controls.setEnabled(false);
    this.controls.exitPointerLock();
    this.ui.showMenu();
  }

  async requestRematch() {
    this.audio.playUI('click');
    await this.socket.requestRematch();
  }

  setPaused(flag) {
    if (this.mode !== 'playing' && this.mode !== 'countdown') return;
    this.paused = !!flag;
    this.ui.showPause(this.paused);
    if (this.paused) {
      this.controls.setEnabled(false);
      this.controls.exitPointerLock();
    } else {
      this.controls.setEnabled(true);
      this.controls.requestPointerLock();
    }
  }

  _handleEscape() {
    if (this.ui.settings.el.classList.contains('active')) {
      this.ui.settings.hide();
      return;
    }
    if (this.ui.helpEl.classList.contains('active')) {
      this.ui.helpEl.classList.remove('active');
      return;
    }
    if (this.mode === 'playing' || this.mode === 'countdown') {
      this.setPaused(!this.paused);
    }
  }

  applySettings(next) {
    this.settings = { ...next };
    this.controls.setSensitivity(next.sensitivity);
    this.audio.updateSettings(next);
    this.gameScene.applyQuality(next.graphicsQuality, next.shadowQuality);
  }

  toggleMute() {
    this.settings.muted = !this.settings.muted;
    this.ui.settings.settings.muted = this.settings.muted;
    this.ui.settings.syncUI();
    this.ui.hud.applySettings(this.settings);
    this.audio.updateSettings(this.settings);
  }

  // ==================== WEAPON ACTIONS ====================
  _tryReload() {
    if (this.mode !== 'playing' || this.paused) return;
    if (!this.latestMe?.alive || this.localReloading) return;
    const w = WEAPONS[this.activeWeapon];
    if (!w) return;
    if ((this.latestMe.ammo?.[this.activeWeapon] ?? 0) >= w.magazineSize) return;
    this.socket.reload();
  }

  _trySwitchWeapon(weaponId) {
    if ((this.mode !== 'playing' && this.mode !== 'countdown') || this.paused) return;
    if (!WEAPON_ORDER.includes(weaponId) || weaponId === this.activeWeapon) return;
    if (!this.latestMe?.alive) return;
    this.socket.switchWeapon(weaponId);
  }

  _tryShoot(isAds) {
    if (this.mode !== 'playing' || this.paused) return;
    if (!this.latestMe?.alive || this.localReloading || this.shootInFlight) return;

    const now = performance.now();
    if (now < this.localNextFireAt) return;

    const w = WEAPONS[this.activeWeapon] || WEAPONS.rifle;
    const curAmmo = this.latestMe.ammo?.[this.activeWeapon] ?? 0;
    if (curAmmo <= 0) {
      this._tryReload();
      return;
    }

    this.shootInFlight = true;
    this.localNextFireAt = now + w.fireRateMs;
    this.socket
      .shoot({
        weaponId: this.activeWeapon,
        yaw: this.controls.yaw,
        pitch: this.controls.pitch,
        ads: isAds,
      })
      .then((res) => {
        this.shootInFlight = false;
        if (!res?.ok && res?.reason === 'empty') {
          this._tryReload();
        }
      });
  }

  // ==================== MAIN LOOP ====================
  _startLoop() {
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      this.rafId = requestAnimationFrame(tick);
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      this.elapsedSec += dt;

      // FPS counter smoothing
      this.fpsAccum += rawDt;
      this.fpsFrames += 1;
      if (this.fpsAccum >= 0.4) {
        this.currentFps = this.fpsFrames / this.fpsAccum;
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }

      this._update(dt, now);
      this.gameScene.render(this.fpsCamera.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _update(dt, nowMs) {
    this.map.update(this.elapsedSec);
    this.effects.update(dt);

    if (this.mode === 'menu' || this.mode === 'lobby' || this.mode === 'results') {
      this.weapons.root.visible = false;
      this.fpsCamera.updateMenuOrbit(dt);
      if (this.remoteModel) this.remoteModel.root.visible = false;
      return;
    }

    // Active match / countdown
    const alive = !!this.latestMe?.alive;
    const isPlaying = this.mode === 'playing';
    const inp = !this.paused && alive
      ? this.controls.sampleInput()
      : { forward: false, backward: false, left: false, right: false, jump: false, sprint: false, crouch: false, ads: false, yaw: this.controls.yaw, pitch: this.controls.pitch };

    // Movement prediction & server input sending
    if (alive && (isPlaying || this.mode === 'countdown')) {
      this.inputSeq += 1;
      const stepInp = this.mode === 'countdown'
        ? { ...inp, forward: false, backward: false, left: false, right: false, jump: false, sprint: false }
        : inp;
      const moveRes = this.physics.step(this.inputSeq, stepInp, dt, this.activeWeapon);

      if (moveRes.landed) {
        this.audio.playLand(clamp(moveRes.impactSpeed / 10, 0.2, 1));
      } else if (stepInp.jump && this.physics.state.vy > 7.2) {
        this.audio.playJump();
      }

      // Send input packets at up to 60Hz (or every frame if dt >= 16ms)
      this.inputSendAccum += dt;
      if (this.inputSendAccum >= 1 / NETWORK_CONFIG.CLIENT_INPUT_RATE) {
        this.inputSendAccum = 0;
        this.socket.sendInput({
          seq: this.inputSeq,
          dt,
          ...stepInp,
        });
      }

      // Footsteps
      const hSpeed = Math.hypot(this.physics.state.vx, this.physics.state.vz);
      if (this.physics.state.grounded && hSpeed > 1.2 && !this.physics.state.crouched) {
        this.footstepTimer -= dt;
        if (this.footstepTimer <= 0) {
          this.audio.playFootstep(this.physics.state.sprinting);
          this.footstepTimer = this.physics.state.sprinting ? 0.29 : 0.42;
        }
      } else {
        this.footstepTimer = 0.1;
      }

      // Shooting input
      if (isPlaying && !this.paused && this.controls.pointerLocked) {
        const w = WEAPONS[this.activeWeapon] || WEAPONS.rifle;
        const semiTriggered = this.controls.consumeSemiFire();
        if (w.mode === 'auto' ? this.controls.mouseDownLeft : semiTriggered) {
          this._tryShoot(inp.ads);
        }
      } else {
        this.controls.consumeSemiFire();
      }
    }

    // Update FPS camera
    const ps = this.physics.state;
    const hSpeed = Math.hypot(ps.vx, ps.vz);
    this.fpsCamera.setAngles(this.controls.yaw, this.controls.pitch);
    this.fpsCamera.updateFirstPerson(dt, {
      x: ps.x,
      y: ps.y,
      z: ps.z,
      targetEyeHeight: ps.eyeHeight,
      speed: hSpeed,
      grounded: ps.grounded,
      sprinting: ps.sprinting,
      ads: inp.ads,
      activeWeapon: this.activeWeapon,
      alive,
    });

    // Update local weapon viewmodel
    this.weapons.update(dt, {
      speed: hSpeed,
      grounded: ps.grounded,
      sprinting: ps.sprinting,
      ads: inp.ads,
      alive,
      timeSec: this.elapsedSec,
    });

    // Dynamic crosshair spread
    const baseGap = inp.ads ? 2.5 : this.activeWeapon === 'shotgun' ? 11 : 5;
    const targetGap = baseGap + clamp(hSpeed * 0.9, 0, 7);
    this.crosshairSpread += (targetGap - this.crosshairSpread) * Math.min(1, dt * 14);
    this.ui.hud.updateCrosshairSpread(this.crosshairSpread, !alive || this.paused);

    // Update remote opponent model with smooth interpolation + LOS check for nameplate
    const opp = this._getInterpolatedOpponent(nowMs);
    if (this.remoteModel && opp) {
      const oppLOS = alive && opp.alive
        ? hasLineOfSight(
            ps.x, ps.y + ps.eyeHeight, ps.z,
            opp.x, opp.y + PHYSICS.STAND_EYE_HEIGHT - 0.1, opp.z
          )
        : false;
      this.remoteModel.update(dt, opp, oppLOS);
    }

    // Update HUD
    this.ui.hud.updateState({
      me: this.latestMe,
      opponent: opp,
      elapsedMs: this.matchElapsedMs,
      fps: this.currentFps,
      pingMs: this.socket.pingMs,
      showLockHint: isPlaying && alive && !this.paused && !this.controls.pointerLocked,
      killerText: this.lastKillerText,
    });
  }

  dispose() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointerdown', this._unlockAudio);
    window.removeEventListener('keydown', this._unlockAudio);
    this.controls.dispose();
    this.weapons.dispose();
    if (this.remoteModel) this.remoteModel.dispose();
    this.effects.dispose();
    this.map.dispose();
    this.audio.dispose();
    this.gameScene.dispose();
  }
}
