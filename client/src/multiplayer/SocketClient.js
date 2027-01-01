import { io } from 'socket.io-client';

const SESSION_KEY = 'doodoo_session_v1';

function resolveServerUrl() {
  const fromRuntime =
    typeof window !== 'undefined' && window.__DOODOO_CONFIG__?.serverUrl
      ? String(window.__DOODOO_CONFIG__.serverUrl)
      : '';
  const fromEnv =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_SERVER_URL
      ? String(import.meta.env.VITE_SERVER_URL)
      : '';
  const raw = (fromRuntime || fromEnv).trim().replace(/\/+$/, '');
  return raw || undefined;
}

export class SocketClient {
  constructor() {
    this.socket = null;
    this.serverUrl = resolveServerUrl();
    this.connected = false;
    this.pingMs = 0;
    this.pingTimer = null;
    this.listeners = new Map();
    this.session = this._loadSession();
  }

  _loadSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  saveSession(session) {
    this.session = session;
    try {
      if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore storage failures
    }
  }

  connect() {
    if (this.socket) return this.socket;
    const opts = {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 12,
      reconnectionDelay: 600,
      reconnectionDelayMax: 4000,
      timeout: 15000,
      withCredentials: true,
    };
    this.socket = this.serverUrl ? io(this.serverUrl, opts) : io(opts);

    this.socket.on('connect', () => {
      this.connected = true;
      this._emitLocal('connection_change', { connected: true });
      this._startPing();
    });

    this.socket.on('disconnect', (reason) => {
      this.connected = false;
      this._stopPing();
      this._emitLocal('connection_change', { connected: false, reason });
    });

    this.socket.on('connect_error', (err) => {
      this.connected = false;
      this._emitLocal('connection_error', { message: err?.message || 'Unable to reach game server.' });
    });

    const forwardedEvents = [
      'lobby_update',
      'opponent_joined',
      'opponent_left',
      'opponent_disconnected',
      'opponent_reconnected',
      'match_countdown',
      'countdown_tick',
      'countdown_cancelled',
      'match_started',
      'state_snapshot',
      'shot_fired',
      'shot_blocked_shield',
      'reload_started',
      'reload_complete',
      'weapon_switched',
      'player_hit',
      'player_killed',
      'player_respawned',
      'match_ended',
      'rematch_update',
    ];
    for (const evt of forwardedEvents) {
      this.socket.on(evt, (data) => this._emitLocal(evt, data));
    }
    return this.socket;
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(fn);
    return () => this.listeners.get(event)?.delete(fn);
  }

  _emitLocal(event, payload) {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) fn(payload);
  }

  _startPing() {
    this._stopPing();
    const doPing = () => {
      if (!this.socket?.connected) return;
      const sent = performance.now();
      this.socket.emit('ping_check', sent, (res) => {
        if (res && typeof res.clientTs === 'number') {
          this.pingMs = Math.max(0, Math.round(performance.now() - res.clientTs));
          this._emitLocal('ping_update', { pingMs: this.pingMs });
        }
      });
    };
    doPing();
    this.pingTimer = setInterval(doPing, 2500);
  }

  _stopPing() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  _emitAck(event, payload, timeoutMs = 5000) {
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, message: 'Not connected to server.' });
        return;
      }
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve({ ok: false, message: 'Server timed out.' });
        }
      }, timeoutMs);
      this.socket.emit(event, payload, (res) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(res || { ok: false });
        }
      });
    });
  }

  createRoom(name) {
    return this._emitAck('create_room', { name });
  }

  createBotRoom(name, difficulty = 'medium') {
    return this._emitAck('create_bot_room', { name, difficulty });
  }

  joinRoom(code, name) {
    return this._emitAck('join_room', { code, name });
  }

  reconnectRoom(code, reconnectToken) {
    return this._emitAck('reconnect_room', { code, reconnectToken });
  }

  setReady(ready) {
    return this._emitAck('set_ready', { ready });
  }

  leaveRoom() {
    this.saveSession(null);
    return this._emitAck('leave_room', {});
  }

  sendInput(input) {
    if (this.socket?.connected) {
      this.socket.emit('player_input', input);
    }
  }

  shoot(payload) {
    return this._emitAck('shoot', payload, 1500);
  }

  reload() {
    return this._emitAck('reload', {}, 1500);
  }

  switchWeapon(weaponId) {
    return this._emitAck('switch_weapon', { weaponId }, 1500);
  }

  requestRematch() {
    return this._emitAck('request_rematch', {}, 2500);
  }

  disconnect() {
    this._stopPing();
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }
}
