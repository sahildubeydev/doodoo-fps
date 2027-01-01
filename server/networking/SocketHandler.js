import { MATCH_STATES } from '../../shared/constants.js';

function sanitizeName(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[<>&"'`]/g, '').trim().slice(0, 18);
}

const ERROR_MESSAGES = {
  invalid_code: 'Enter a valid 6-character room code.',
  room_not_found: 'Room not found or expired. Double-check the code.',
  room_full: 'This room is already full (2/2 players).',
  invalid_token: 'Reconnection session expired.',
};

export function registerSocketHandlers(io, roomManager) {
  io.on('connection', (socket) => {
    const ackSafe = (cb, payload) => {
      if (typeof cb === 'function') cb(payload);
    };

    socket.on('create_room', (payload, cb) => {
      try {
        const name = sanitizeName(payload?.name) || 'Player 1';
        const { room, player } = roomManager.createRoom({ name, socketId: socket.id });
        socket.join(room.code);
        ackSafe(cb, {
          ok: true,
          code: room.code,
          playerId: player.id,
          slot: player.slot,
          reconnectToken: player.reconnectToken,
          lobby: room.toLobbyState(),
        });
        io.to(room.code).emit('lobby_update', room.toLobbyState());
      } catch (err) {
        console.error('[create_room]', err);
        ackSafe(cb, { ok: false, error: 'server_error', message: 'Failed to create room.' });
      }
    });

    socket.on('create_bot_room', (payload, cb) => {
      try {
        const name = sanitizeName(payload?.name) || 'Player';
        const diff = ['easy', 'medium', 'hard'].includes(payload?.difficulty) ? payload.difficulty : 'medium';
        const { room, player } = roomManager.createBotRoom({ name, difficulty: diff, socketId: socket.id });
        socket.join(room.code);
        ackSafe(cb, {
          ok: true,
          code: room.code,
          playerId: player.id,
          slot: player.slot,
          reconnectToken: player.reconnectToken,
          isBotMatch: true,
          difficulty: diff,
          lobby: room.toLobbyState(),
        });
        io.to(room.code).emit('lobby_update', room.toLobbyState());
        // Delay one tick so the ack sets playerId/roomCode on the client before match_countdown
        setImmediate(() => {
          if (room.players.size === 2 && room.hasHumansConnected()) {
            room.simulation.maybeStartCountdown();
          }
        });
      } catch (err) {
        console.error('[create_bot_room]', err);
        ackSafe(cb, { ok: false, error: 'server_error', message: 'Failed to start AI match.' });
      }
    });

    socket.on('join_room', (payload, cb) => {
      try {
        const code = payload?.code;
        const name = sanitizeName(payload?.name) || 'Player 2';
        const res = roomManager.joinRoom({ code, name, socketId: socket.id });
        if (res.error) {
          ackSafe(cb, {
            ok: false,
            error: res.error,
            message: ERROR_MESSAGES[res.error] || 'Could not join room.',
          });
          return;
        }
        const { room, player } = res;
        socket.join(room.code);
        ackSafe(cb, {
          ok: true,
          code: room.code,
          playerId: player.id,
          slot: player.slot,
          reconnectToken: player.reconnectToken,
          lobby: room.toLobbyState(),
        });
        io.to(room.code).emit('lobby_update', room.toLobbyState());
        socket.to(room.code).emit('opponent_joined', { name: player.name, slot: player.slot });
      } catch (err) {
        console.error('[join_room]', err);
        ackSafe(cb, { ok: false, error: 'server_error', message: 'Failed to join room.' });
      }
    });

    socket.on('reconnect_room', (payload, cb) => {
      const res = roomManager.reconnectPlayer({
        code: payload?.code,
        reconnectToken: payload?.reconnectToken,
        socketId: socket.id,
      });
      if (res.error) {
        ackSafe(cb, { ok: false, error: res.error, message: ERROR_MESSAGES[res.error] || 'Could not reconnect.' });
        return;
      }
      const { room, player } = res;
      socket.join(room.code);
      const now = Date.now();
      ackSafe(cb, {
        ok: true,
        code: room.code,
        playerId: player.id,
        slot: player.slot,
        reconnectToken: player.reconnectToken,
        lobby: room.toLobbyState(),
        matchState: room.simulation.state,
        players: room.simulation.getPlayers().map((p) => p.toPublicState(now)),
      });
      socket.to(room.code).emit('opponent_reconnected', { playerId: player.id, name: player.name });
      io.to(room.code).emit('lobby_update', room.toLobbyState());
    });

    socket.on('set_ready', (payload, cb) => {
      const ctx = roomManager.getContextBySocket(socket.id);
      if (!ctx) return ackSafe(cb, { ok: false, error: 'not_in_room' });
      const { room, player } = ctx;
      if (room.simulation.state === MATCH_STATES.PLAYING) {
        return ackSafe(cb, { ok: false, error: 'match_in_progress' });
      }
      player.ready = !!payload?.ready;
      io.to(room.code).emit('lobby_update', room.toLobbyState());

      if (player.ready) {
        room.simulation.maybeStartCountdown();
      } else if (room.simulation.state === MATCH_STATES.COUNTDOWN) {
        room.simulation.abortCountdown();
      }
      ackSafe(cb, { ok: true, ready: player.ready });
    });

    socket.on('player_input', (payload) => {
      const ctx = roomManager.getContextBySocket(socket.id);
      if (!ctx) return;
      ctx.room.simulation.queueInput(ctx.player, payload);
    });

    socket.on('shoot', (payload, cb) => {
      try {
        const ctx = roomManager.getContextBySocket(socket.id);
        if (!ctx) return ackSafe(cb, { ok: false, reason: 'not_in_room' });
        const res = ctx.room.simulation.handleShoot(ctx.player, payload);
        ackSafe(cb, res);
      } catch (err) {
        console.error('[shoot]', err);
        ackSafe(cb, { ok: false, reason: 'server_error' });
      }
    });

    socket.on('reload', (payloadOrCb, maybeCb) => {
      const cb = typeof payloadOrCb === 'function' ? payloadOrCb : maybeCb;
      const ctx = roomManager.getContextBySocket(socket.id);
      if (!ctx) return ackSafe(cb, { ok: false });
      const ok = ctx.room.simulation.handleReload(ctx.player);
      ackSafe(cb, { ok });
    });

    socket.on('switch_weapon', (payload, cb) => {
      const ctx = roomManager.getContextBySocket(socket.id);
      if (!ctx) return ackSafe(cb, { ok: false });
      const ok = ctx.room.simulation.handleSwitchWeapon(ctx.player, payload?.weaponId);
      ackSafe(cb, { ok, weaponId: ctx.player.activeWeapon });
    });

    socket.on('request_rematch', (payloadOrCb, maybeCb) => {
      const cb = typeof payloadOrCb === 'function' ? payloadOrCb : maybeCb;
      const ctx = roomManager.getContextBySocket(socket.id);
      if (!ctx) return ackSafe(cb, { ok: false });
      const ok = ctx.room.simulation.handleRematchRequest(ctx.player);
      ackSafe(cb, { ok });
    });

    socket.on('leave_room', (payloadOrCb, maybeCb) => {
      const cb = typeof payloadOrCb === 'function' ? payloadOrCb : maybeCb;
      const ctx = roomManager.leaveRoom(socket.id);
      if (ctx) {
        socket.leave(ctx.room.code);
        if (!ctx.roomDeleted) {
          io.to(ctx.room.code).emit('opponent_left', {
            playerId: ctx.player.id,
            name: ctx.player.name,
          });
          io.to(ctx.room.code).emit('lobby_update', ctx.room.toLobbyState());
        }
      }
      ackSafe(cb, { ok: true });
    });

    socket.on('ping_check', (clientTs, cb) => {
      ackSafe(cb, { clientTs, serverTs: Date.now() });
    });

    socket.on('disconnect', () => {
      const ctx = roomManager.handleDisconnect(socket.id);
      if (ctx) {
        io.to(ctx.room.code).emit('opponent_disconnected', {
          playerId: ctx.player.id,
          name: ctx.player.name,
          graceMs: 25000,
        });
        io.to(ctx.room.code).emit('lobby_update', ctx.room.toLobbyState());
      }
    });
  });
}
