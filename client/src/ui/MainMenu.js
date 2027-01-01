export class MainMenuView {
  constructor(handlers) {
    this.handlers = handlers;
    this.el = document.createElement('section');
    this.el.className = 'screen screen--backdrop active';
    this.el.id = 'screen-menu';
    this.el.innerHTML = `
      <div class="menu-shell">
        <div class="menu-panel">
          <div class="brand">
            <svg class="brand-mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
              <rect width="64" height="64" rx="14" fill="#141820" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>
              <path d="M32 10L52 21V43L32 54L12 43V21L32 10Z" stroke="#FF6B2B" stroke-width="2.8"/>
              <circle cx="32" cy="32" r="9" stroke="#F4F5F7" stroke-width="2.8"/>
              <line x1="32" y1="16" x2="32" y2="23" stroke="#FF6B2B" stroke-width="2.8" stroke-linecap="round"/>
              <line x1="32" y1="41" x2="32" y2="48" stroke="#FF6B2B" stroke-width="2.8" stroke-linecap="round"/>
              <line x1="16" y1="32" x2="23" y2="32" stroke="#FF6B2B" stroke-width="2.8" stroke-linecap="round"/>
              <line x1="41" y1="32" x2="48" y2="32" stroke="#FF6B2B" stroke-width="2.8" stroke-linecap="round"/>
              <circle cx="32" cy="32" r="2.2" fill="#FF6B2B"/>
            </svg>
            <div class="brand-text">
              <h1>DooDoo</h1>
              <div class="subtitle">1v1 Arena • Sector GGM</div>
            </div>
          </div>

          <div class="field">
            <label for="player-name-input">Callsign</label>
            <input id="player-name-input" class="input" type="text" maxlength="18" placeholder="Enter your name" value="Striker" />
          </div>

          <button id="btn-create-room" class="btn btn--primary btn--lg" type="button">
            Create Private Room
          </button>

          <div class="ai-row">
            <select id="bot-difficulty-select" class="input ai-select" aria-label="AI Difficulty">
              <option value="easy">Easy AI</option>
              <option value="medium" selected>Medium AI</option>
              <option value="hard">Hard AI</option>
            </select>
            <button id="btn-play-ai" class="btn btn--secondary" type="button">
              Play vs AI
            </button>
          </div>

          <div class="divider-line">or join a duel</div>

          <div class="field">
            <label for="join-code-input">6-Character Room Code</label>
            <div class="join-row">
              <input id="join-code-input" class="input input--code" type="text" maxlength="6" placeholder="ABC123" autocomplete="off" />
              <button id="btn-join-room" class="btn btn--secondary" type="button">Join Room</button>
            </div>
          </div>

          <div id="menu-error" class="inline-error" role="alert"></div>

          <div class="menu-footer-actions">
            <button id="btn-open-settings" class="btn btn--ghost" type="button">Settings</button>
            <button id="btn-open-help" class="btn btn--ghost" type="button">How to Play</button>
          </div>

          <div class="conn-status">
            <span id="menu-conn-dot" class="conn-dot">Connecting...</span>
            <span>First to 5 Kills</span>
          </div>
        </div>

        <div class="menu-badge-col">
          <div class="map-chip">
            <div class="map-chip-label">Active Map</div>
            <div class="map-chip-name">GGM — Gurugram Block C</div>
            <div class="map-chip-meta">3 Lanes • Rifle • Shotgun • Pistol</div>
          </div>
        </div>
      </div>
    `;

    this.nameInput = this.el.querySelector('#player-name-input');
    this.codeInput = this.el.querySelector('#join-code-input');
    this.errorEl = this.el.querySelector('#menu-error');
    this.connDot = this.el.querySelector('#menu-conn-dot');
    this.createBtn = this.el.querySelector('#btn-create-room');
    this.playAiBtn = this.el.querySelector('#btn-play-ai');
    this.botDiffSelect = this.el.querySelector('#bot-difficulty-select');
    this.joinBtn = this.el.querySelector('#btn-join-room');

    try {
      const savedName = localStorage.getItem('doodoo_name');
      if (savedName) this.nameInput.value = savedName;
      const savedDiff = localStorage.getItem('doodoo_bot_diff');
      if (savedDiff && ['easy', 'medium', 'hard'].includes(savedDiff)) {
        this.botDiffSelect.value = savedDiff;
      }
    } catch {
      // ignore
    }

    this.botDiffSelect.addEventListener('change', () => {
      try {
        localStorage.setItem('doodoo_bot_diff', this.botDiffSelect.value);
      } catch {
        // ignore
      }
    });

    this.codeInput.addEventListener('input', () => {
      this.codeInput.value = this.codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      this.setError('');
    });

    this.codeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this._handleJoin();
    });

    this.createBtn.addEventListener('click', () => {
      const name = this._getCleanName();
      this.setError('');
      this.handlers.onCreateRoom(name);
    });

    this.playAiBtn.addEventListener('click', () => {
      const name = this._getCleanName();
      this.setError('');
      this.handlers.onCreateBotRoom(name, this.botDiffSelect.value);
    });

    this.joinBtn.addEventListener('click', () => this._handleJoin());
    this.el.querySelector('#btn-open-settings').addEventListener('click', () => this.handlers.onOpenSettings());
    this.el.querySelector('#btn-open-help').addEventListener('click', () => this.handlers.onOpenHelp());
  }

  _getCleanName() {
    const clean = (this.nameInput.value || '').trim().slice(0, 18) || 'Player';
    try {
      localStorage.setItem('doodoo_name', clean);
    } catch {
      // ignore
    }
    return clean;
  }

  _handleJoin() {
    const code = this.codeInput.value.trim().toUpperCase();
    if (code.length !== 6) {
      this.setError('Enter the 6-character room code to join.');
      return;
    }
    this.setError('');
    this.handlers.onJoinRoom(code, this._getCleanName());
  }

  setConnection(connected) {
    this.connDot.classList.toggle('online', connected);
    this.connDot.textContent = connected ? 'Server Online' : 'Disconnected';
    this.createBtn.disabled = !connected;
    this.playAiBtn.disabled = !connected;
    this.joinBtn.disabled = !connected;
  }

  setBusy(busy) {
    this.createBtn.disabled = busy;
    this.playAiBtn.disabled = busy;
    this.joinBtn.disabled = busy;
  }

  setError(msg) {
    this.errorEl.textContent = msg || '';
    this.errorEl.classList.toggle('show', !!msg);
  }

  show() {
    this.el.classList.add('active');
  }

  hide() {
    this.el.classList.remove('active');
  }
}
