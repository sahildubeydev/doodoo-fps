export class LobbyView {
  constructor(handlers) {
    this.handlers = handlers;
    this.code = '';
    this.myReady = false;
    this.el = document.createElement('section');
    this.el.className = 'screen screen--dim';
    this.el.id = 'screen-lobby';
    this.el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Private Duel Lobby</h2>
            <div class="card-sub">Map: GGM (Gurugram Block C) • First to 5 kills</div>
          </div>
          <button id="btn-lobby-settings" class="btn btn--ghost" type="button">Settings</button>
        </div>

        <div class="code-box">
          <div>
            <div class="code-label">Share Room Code</div>
            <div id="lobby-room-code" class="code-value">------</div>
          </div>
          <button id="btn-copy-code" class="btn btn--secondary" type="button">Copy Code</button>
        </div>

        <div id="lobby-slots" class="player-slots"></div>

        <div id="lobby-status-msg" class="card-sub" style="text-align:center;">Waiting for opponent to join...</div>

        <div class="lobby-actions">
          <button id="btn-leave-lobby" class="btn btn--danger" type="button">Leave Room</button>
          <button id="btn-toggle-ready" class="btn btn--primary" type="button">Ready Up</button>
        </div>
      </div>
    `;

    this.codeEl = this.el.querySelector('#lobby-room-code');
    this.copyBtn = this.el.querySelector('#btn-copy-code');
    this.slotsEl = this.el.querySelector('#lobby-slots');
    this.statusEl = this.el.querySelector('#lobby-status-msg');
    this.readyBtn = this.el.querySelector('#btn-toggle-ready');

    this.copyBtn.addEventListener('click', async () => {
      if (!this.code) return;
      try {
        await navigator.clipboard.writeText(this.code);
      } catch {
        // fallback ignored
      }
      this.copyBtn.textContent = 'Copied!';
      setTimeout(() => {
        this.copyBtn.textContent = 'Copy Code';
      }, 1500);
    });

    this.el.querySelector('#btn-leave-lobby').addEventListener('click', () => this.handlers.onLeave());
    this.el.querySelector('#btn-lobby-settings').addEventListener('click', () => this.handlers.onOpenSettings());
    this.readyBtn.addEventListener('click', () => {
      this.handlers.onToggleReady(!this.myReady);
    });
  }

  update(lobby, myId) {
    if (!lobby) return;
    this.code = lobby.code;
    this.codeEl.textContent = lobby.code;

    const p1 = lobby.players.find((p) => p.slot === 'p1');
    const p2 = lobby.players.find((p) => p.slot === 'p2');
    const me = lobby.players.find((p) => p.id === myId);
    this.myReady = !!me?.ready;

    this.slotsEl.innerHTML = [
      this._renderSlot('p1', 'Player 1', p1, myId),
      this._renderSlot('p2', 'Player 2', p2, myId),
    ].join('');

    const bothHere = !!(p1 && p2);
    const bothReady = !!(p1?.ready && p2?.ready);

    this.readyBtn.disabled = !bothHere;
    if (this.myReady) {
      this.readyBtn.textContent = 'Cancel Ready';
      this.readyBtn.className = 'btn btn--secondary';
    } else {
      this.readyBtn.textContent = 'Ready Up';
      this.readyBtn.className = 'btn btn--primary';
    }

    if (!bothHere) {
      this.statusEl.textContent = 'Waiting for opponent to join with your room code...';
    } else if (bothReady) {
      this.statusEl.textContent = 'Both players ready — starting match!';
    } else {
      this.statusEl.textContent = 'Both players must click Ready Up to start.';
    }
  }

  _renderSlot(slot, label, player, myId) {
    if (!player) {
      return `
        <div class="slot-card ${slot} empty">
          <div class="slot-top"><span>${label}</span><span>Empty</span></div>
          <div class="slot-name" style="color:var(--text-dim);">Waiting...</div>
          <span class="status-tag">Open Slot</span>
        </div>
      `;
    }
    const isMe = player.id === myId;
    const tagClass = !player.connected ? 'offline' : player.ready ? 'ready' : '';
    const tagText = !player.connected ? 'Disconnected' : player.ready ? 'Ready' : 'Not Ready';
    return `
      <div class="slot-card ${slot}">
        <div class="slot-top"><span>${label}</span><span>${isMe ? 'YOU' : 'OPPONENT'}</span></div>
        <div class="slot-name">${this._escape(player.name)}</div>
        <span class="status-tag ${tagClass}">${tagText}</span>
      </div>
    `;
  }

  _escape(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  show() {
    this.el.classList.add('active');
  }

  hide() {
    this.el.classList.remove('active');
  }
}
