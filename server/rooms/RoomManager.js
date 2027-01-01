import crypto from 'crypto';
import { BOT_DIFFICULTIES, MATCH_RULES, MATCH_STATES } from '../../shared/constants.js';
import { PlayerState } from '../game/PlayerState.js';
import { GameSimulation } from '../game/GameSimulation.js';
import { BotController } from '../game/BotController.js';

export class Room {
  constructor(code, io) {
    this.code = code;
    this.io = io;
    this.createdAt = Date.now();
    this.lastActivityAt = Date.now();
    this.players = new Map(); // playerId -> PlayerState
    this.simulation = new GameSimulation(this, (event, payload, targetSocketId) => {
      if (targetSocketId) {
        io.to(targetSocketId).emit(event, payload);
      } else {
        io.to(this.code).emit(event, payload);
      }
    });
    this.simulation.startLoop();
  }

  addPlayer({ name, socketId, isBot = false, difficulty = null }) {
    if (this.players.size >= MATCH_RULES.MAX_PLAYERS) {
      return { error: 'room_full' };
    }
    const existingSlots = new Set(Array.from(this.players.values()).map((p) => p.slot));
    const slot = existingSlots.has('p1') ? 'p2' : 'p1';
    const id = crypto.randomUUID();
    const reconnectToken = crypto.randomBytes(16).toString('hex');
    const player = new PlayerState({ id, slot, name, socketId, reconnectToken, isBot, difficulty });
    this.players.set(id, player);
    this.lastActivityAt = Date.now();
    return { player };
  }

  addBot(difficulty = 'medium') {
    const cfg = BOT_DIFFICULTIES[difficulty] || BOT_DIFFICULTIES.medium;
    const res = this.addPlayer({
      name: cfg.name,
      socketId: null,
      isBot: true,
      difficulty: cfg.id,
    });
    if (res.error) return res;
    const controller = new BotController(this.simulation, res.player, cfg.id);
    this.simulation.attachBotController(controller);
    return res;
  }

  hasHumansConnected() {
    for (const p of this.players.values()) {
      if (!p.isBot && p.connected) return true;
    }
    return false;
  }

  hasHumans() {
    for (const p of this.players.values()) {
      if (!p.isBot) return true;
    }
    return false;
  }

  getPlayerBySocket(socketId) {
    if (!socketId) return null;
    for (const p of this.players.values()) {
      if (p.socketId === socketId) return p;
    }
    return null;
  }

  getPlayerByToken(token) {
    if (!token) return null;
    for (const p of this.players.values()) {
      if (p.reconnectToken === token) return p;
    }
    return null;
  }

  removePlayer(playerId) {
    this.players.delete(playerId);
    this.lastActivityAt = Date.now();
    // If match was active or counting down and someone explicitly left, end/reset match cleanly
    if (this.simulation.state === MATCH_STATES.COUNTDOWN) {
      this.simulation.abortCountdown();
    } else if (this.simulation.state === MATCH_STATES.PLAYING) {
      const remaining = Array.from(this.players.values())[0];
      if (remaining && !remaining.isBot) {
        this.simulation.endMatch(remaining.id, 'opponent_left');
      } else {
        this.simulation.state = MATCH_STATES.WAITING;
      }
    } else if (this.simulation.state === MATCH_STATES.ENDED) {
      this.simulation.state = MATCH_STATES.WAITING;
      for (const p of this.players.values()) {
        p.rematchRequested = false;
        p.ready = p.isBot;
      }
    }
  }

  toLobbyState() {
    const players = Array.from(this.players.values()).sort((a, b) => (a.slot === 'p1' ? -1 : 1));
    return {
      code: this.code,
      matchState: this.simulation.state,
      killsToWin: MATCH_RULES.KILLS_TO_WIN,
      isBotMatch: players.some((p) => p.isBot),
      players: players.map((p) => ({
        id: p.id,
        slot: p.slot,
        name: p.name,
        isBot: p.isBot,
        difficulty: p.difficulty,
        connected: p.connected,
        ready: p.ready,
        kills: p.kills,
      })),
    };
  }

  dispose() {
    this.simulation.stopLoop();
  }
}

export class RoomManager {
  constructor(io) {
    this.io = io;
    this.rooms = new Map(); // code -> Room
    this.socketToRoom = new Map(); // socketId -> { code, playerId }
    this.cleanupTimer = setInterval(() => this.cleanup(), 30 * 1000);
  }

  generateCode() {
    const chars = MATCH_RULES.ROOM_CODE_CHARS;
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < MATCH_RULES.ROOM_CODE_LENGTH; i++) {
        code += chars[crypto.randomInt(0, chars.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('Failed to generate unique room code');
  }

  normalizeCode(raw) {
    if (typeof raw !== 'string') return '';
    return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  createRoom({ name, socketId }) {
    this.detachSocket(socketId);
    const code = this.generateCode();
    const room = new Room(code, this.io);
    const res = room.addPlayer({ name, socketId });
    this.rooms.set(code, room);
    this.socketToRoom.set(socketId, { code, playerId: res.player.id });
    return { room, player: res.player };
  }

  createBotRoom({ name, difficulty = 'medium', socketId }) {
    const { room, player } = this.createRoom({ name, socketId });
    const botRes = room.addBot(difficulty);
    player.ready = true;
    return { room, player, bot: botRes.player };
  }

  joinRoom({ code, name, socketId }) {
    const norm = this.normalizeCode(code);
    if (norm.length !== MATCH_RULES.ROOM_CODE_LENGTH) {
      return { error: 'invalid_code' };
    }
    const room = this.rooms.get(norm);
    if (!room) {
      return { error: 'room_not_found' };
    }
    if (room.players.size >= MATCH_RULES.MAX_PLAYERS) {
      return { error: 'room_full' };
    }
    this.detachSocket(socketId);
    const res = room.addPlayer({ name, socketId });
    if (res.error) return { error: res.error };
    this.socketToRoom.set(socketId, { code: room.code, playerId: res.player.id });
    return { room, player: res.player };
  }

  reconnectPlayer({ code, reconnectToken, socketId }) {
    const norm = this.normalizeCode(code);
    const room = this.rooms.get(norm);
    if (!room) return { error: 'room_not_found' };
    const player = room.getPlayerByToken(reconnectToken);
    if (!player) return { error: 'invalid_token' };

    if (player.socketId && player.socketId !== socketId) {
      this.socketToRoom.delete(player.socketId);
    }
    player.socketId = socketId;
    player.connected = true;
    player.disconnectedAt = 0;
    this.socketToRoom.set(socketId, { code: room.code, playerId: player.id });
    room.lastActivityAt = Date.now();
    return { room, player };
  }

  getContextBySocket(socketId) {
    const ref = this.socketToRoom.get(socketId);
    if (!ref) return null;
    const room = this.rooms.get(ref.code);
    if (!room) {
      this.socketToRoom.delete(socketId);
      return null;
    }
    const player = room.players.get(ref.playerId);
    if (!player) {
      this.socketToRoom.delete(socketId);
      return null;
    }
    return { room, player };
  }

  leaveRoom(socketId) {
    const ctx = this.getContextBySocket(socketId);
    if (!ctx) return null;
    const { room, player } = ctx;
    this.socketToRoom.delete(socketId);
    room.removePlayer(player.id);
    if (room.players.size === 0 || !room.hasHumans()) {
      room.dispose();
      this.rooms.delete(room.code);
    }
    return { room, player, roomDeleted: !this.rooms.has(room.code) };
  }

  detachSocket(socketId) {
    const existing = this.getContextBySocket(socketId);
    if (existing) {
      this.leaveRoom(socketId);
    }
  }

  handleDisconnect(socketId) {
    const ctx = this.getContextBySocket(socketId);
    if (!ctx) return null;
    const { room, player } = ctx;
    this.socketToRoom.delete(socketId);

    // If waiting in lobby (not active match), keep player slot reserved briefly for refresh
    player.connected = false;
    player.disconnectedAt = Date.now();
    player.ready = false;

    if (room.simulation.state === MATCH_STATES.COUNTDOWN) {
      room.simulation.abortCountdown();
    }

    // If all players are disconnected in waiting state, expire faster via cleanup
    return { room, player };
  }

  cleanup() {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      const players = Array.from(room.players.values());
      const anyHumanConnected = room.hasHumansConnected();

      // Remove disconnected lobby players past grace period
      if (room.simulation.state === MATCH_STATES.WAITING) {
        for (const p of players) {
          if (!p.isBot && !p.connected && p.disconnectedAt && now - p.disconnectedAt >= MATCH_RULES.DISCONNECT_GRACE_MS) {
            room.removePlayer(p.id);
          }
        }
      }

      const empty = room.players.size === 0 || !room.hasHumans();
      const stale = now - room.lastActivityAt > MATCH_RULES.ROOM_EXPIRE_MS;
      const abandoned = !anyHumanConnected && now - room.lastActivityAt > MATCH_RULES.DISCONNECT_GRACE_MS + 10000;
      if (empty || stale || abandoned) {
        room.dispose();
        this.rooms.delete(code);
      }
    }
  }

  stats() {
    let totalPlayers = 0;
    for (const room of this.rooms.values()) {
      totalPlayers += room.players.size;
    }
    return { rooms: this.rooms.size, players: totalPlayers };
  }

  dispose() {
    clearInterval(this.cleanupTimer);
    for (const room of this.rooms.values()) {
      room.dispose();
    }
    this.rooms.clear();
  }
}
