import { PHYSICS, clamp, normalizeAngle } from '@shared/constants.js';

export class FPSControls {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.enabled = false;
    this.pointerLocked = false;
    this.sensitivity = callbacks.sensitivity ?? 0.0022;

    this.keys = new Set();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.pendingShootSemi = false;
    this.pendingJump = false;

    this.yaw = -Math.PI / 2;
    this.pitch = 0;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onMouseMove = this._onMouseMove.bind(this);
    this._onMouseDown = this._onMouseDown.bind(this);
    this._onMouseUp = this._onMouseUp.bind(this);
    this._onContextMenu = (e) => {
      if (this.enabled) e.preventDefault();
    };
    this._onPointerLockChange = this._onPointerLockChange.bind(this);
    this._onPointerLockError = () => {
      // Headless or restricted browsers may reject pointer lock
      this.pointerLocked = false;
    };
    this._onBlur = () => {
      this.keys.clear();
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousemove', this._onMouseMove);
    this.canvas.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('contextmenu', this._onContextMenu);
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    document.addEventListener('pointerlockerror', this._onPointerLockError);
    window.addEventListener('blur', this._onBlur);
  }

  setEnabled(flag) {
    this.enabled = !!flag;
    if (!this.enabled) {
      this.keys.clear();
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.pendingShootSemi = false;
      this.pendingJump = false;
    }
  }

  setSensitivity(val) {
    this.sensitivity = clamp(Number(val) || 0.0022, 0.0005, 0.009);
  }

  setAngles(yaw, pitch) {
    this.yaw = normalizeAngle(yaw);
    this.pitch = clamp(pitch, PHYSICS.MIN_PITCH, PHYSICS.MAX_PITCH);
  }

  requestPointerLock() {
    try {
      if (this.canvas.requestPointerLock) {
        const res = this.canvas.requestPointerLock();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch {
      // Ignore pointer lock rejection
    }
  }

  exitPointerLock() {
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {
      // Ignore
    }
  }

  _onPointerLockChange() {
    const locked = document.pointerLockElement === this.canvas;
    const wasLocked = this.pointerLocked;
    this.pointerLocked = locked;
    if (this.callbacks.onPointerLockChange) {
      this.callbacks.onPointerLockChange(locked, wasLocked);
    }
    if (!locked) {
      this.keys.clear();
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
    }
  }

  _onKeyDown(e) {
    // Allow ESC to toggle pause even when pointer lock isn't active
    if (e.code === 'Escape') {
      if (this.callbacks.onEscape) this.callbacks.onEscape();
      return;
    }

    if (!this.enabled) return;

    // Ignore typing inside input fields
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }

    if (!e.repeat) {
      if (e.code === 'Space') this.pendingJump = true;
      if (e.code === 'KeyR' && this.callbacks.onReload) this.callbacks.onReload();
      if (e.code === 'Digit1' && this.callbacks.onSwitchWeapon) this.callbacks.onSwitchWeapon('rifle');
      if (e.code === 'Digit2' && this.callbacks.onSwitchWeapon) this.callbacks.onSwitchWeapon('shotgun');
      if (e.code === 'Digit3' && this.callbacks.onSwitchWeapon) this.callbacks.onSwitchWeapon('pistol');
    }

    this.keys.add(e.code);
  }

  _onKeyUp(e) {
    this.keys.delete(e.code);
  }

  _onMouseMove(e) {
    if (!this.enabled) return;
    if (!this.pointerLocked) return;
    const dx = e.movementX || 0;
    const dy = e.movementY || 0;
    this.yaw = normalizeAngle(this.yaw - dx * this.sensitivity);
    this.pitch = clamp(this.pitch - dy * this.sensitivity, PHYSICS.MIN_PITCH, PHYSICS.MAX_PITCH);
    if (this.callbacks.onLookSway) {
      this.callbacks.onLookSway(dx, dy);
    }
  }

  _onMouseDown(e) {
    if (!this.enabled) return;
    if (!this.pointerLocked) {
      this.requestPointerLock();
    }
    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.pendingShootSemi = true;
    } else if (e.button === 2) {
      this.mouseDownRight = true;
    }
  }

  _onMouseUp(e) {
    if (e.button === 0) this.mouseDownLeft = false;
    if (e.button === 2) this.mouseDownRight = false;
  }

  sampleInput() {
    const jump = this.pendingJump || this.keys.has('Space');
    this.pendingJump = false;
    return {
      forward: this.keys.has('KeyW') || this.keys.has('ArrowUp'),
      backward: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
      left: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
      right: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
      jump,
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      crouch: this.keys.has('KeyC'),
      ads: this.mouseDownRight,
      yaw: this.yaw,
      pitch: this.pitch,
    };
  }

  consumeSemiFire() {
    if (this.pendingShootSemi) {
      this.pendingShootSemi = false;
      return true;
    }
    return false;
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousemove', this._onMouseMove);
    this.canvas.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('contextmenu', this._onContextMenu);
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
    document.removeEventListener('pointerlockerror', this._onPointerLockError);
    window.removeEventListener('blur', this._onBlur);
  }
}
