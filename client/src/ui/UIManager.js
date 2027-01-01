import { MainMenuView } from './MainMenu.js';
import { LobbyView } from './Lobby.js';
import { HUDView } from './HUD.js';
import { SettingsView } from './Settings.js';
import { ResultsView } from './Results.js';

export class UIManager {
  constructor(root, settings, handlers) {
    this.root = root;
    this.handlers = handlers;

    this.menu = new MainMenuView({
      onCreateRoom: (name) => handlers.onCreateRoom(name),
      onCreateBotRoom: (name, difficulty) => handlers.onCreateBotRoom(name, difficulty),
      onJoinRoom: (code, name) => handlers.onJoinRoom(code, name),
      onOpenSettings: () => this.openSettings(),
      onOpenHelp: () => this.openHelp(),
    });

    this.lobby = new LobbyView({
      onLeave: () => handlers.onLeaveRoom(),
      onToggleReady: (ready) => handlers.onToggleReady(ready),
      onOpenSettings: () => this.openSettings(),
    });

    this.hud = new HUDView({
      onToggleMute: () => handlers.onToggleMute(),
      onPause: () => handlers.onPause(),
    });
    this.hud.applySettings(settings);

    this.settings = new SettingsView(settings, (next) => {
      this.hud.applySettings(next);
      handlers.onSettingsChange(next);
    });

    this.results = new ResultsView({
      onLeave: () => handlers.onLeaveRoom(),
      onRematch: () => handlers.onRematch(),
    });

    this.countdownEl = document.createElement('div');
    this.countdownEl.className = 'countdown-banner';
    this.countdownEl.innerHTML = `<div id="cd-num" class="countdown-num">3</div><div class="countdown-label">Match Starting</div>`;

    this.pauseEl = document.createElement('section');
    this.pauseEl.className = 'screen screen--dim';
    this.pauseEl.id = 'screen-pause';
    this.pauseEl.style.zIndex = '35';
    this.pauseEl.innerHTML = `
      <div class="card card--sm">
        <div class="card-header">
          <div>
            <h2 class="card-title">Paused</h2>
            <div class="card-sub">Match continues live on server</div>
          </div>
        </div>
        <div class="pause-actions">
          <button id="btn-pause-resume" class="btn btn--primary" type="button">Resume Match</button>
          <div class="btn-link-row">
            <button id="btn-pause-settings" class="btn btn--secondary" type="button">Settings</button>
            <button id="btn-pause-help" class="btn btn--secondary" type="button">Controls</button>
          </div>
          <button id="btn-pause-leave" class="btn btn--danger" type="button">Leave Match</button>
        </div>
      </div>
    `;
    this.pauseEl.querySelector('#btn-pause-resume').addEventListener('click', () => handlers.onResume());
    this.pauseEl.querySelector('#btn-pause-settings').addEventListener('click', () => this.openSettings());
    this.pauseEl.querySelector('#btn-pause-help').addEventListener('click', () => this.openHelp());
    this.pauseEl.querySelector('#btn-pause-leave').addEventListener('click', () => handlers.onLeaveRoom());

    this.helpEl = document.createElement('section');
    this.helpEl.className = 'screen screen--dim';
    this.helpEl.id = 'screen-help';
    this.helpEl.style.zIndex = '45';
    this.helpEl.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">How to Play</h2>
            <div class="card-sub">Server-authoritative 1v1 combat — first to 5 kills wins</div>
          </div>
          <button id="btn-close-help" class="btn btn--ghost" type="button">Close</button>
        </div>
        <div class="keys-grid">
          <div class="key-row"><span>Move</span><span class="kbd">W A S D</span></div>
          <div class="key-row"><span>Look / Aim</span><span class="kbd">Mouse</span></div>
          <div class="key-row"><span>Shoot</span><span class="kbd">Left Click</span></div>
          <div class="key-row"><span>Aim Down Sights</span><span class="kbd">Right Click</span></div>
          <div class="key-row"><span>Jump</span><span class="kbd">Space</span></div>
          <div class="key-row"><span>Sprint</span><span class="kbd">Shift</span></div>
          <div class="key-row"><span>Crouch</span><span class="kbd">C</span></div>
          <div class="key-row"><span>Reload</span><span class="kbd">R</span></div>
          <div class="key-row"><span>Automatic Rifle</span><span class="kbd">1</span></div>
          <div class="key-row"><span>Pump Shotgun</span><span class="kbd">2</span></div>
          <div class="key-row"><span>Semi-Auto Pistol</span><span class="kbd">3</span></div>
          <div class="key-row"><span>Pause / Resume</span><span class="kbd">ESC</span></div>
        </div>
        <div class="card-sub">Tip: Use the mid-street barrier, parked autos, and North Market Alley to flank your opponent. Solid walls and vehicles block all bullets.</div>
      </div>
    `;
    this.helpEl.querySelector('#btn-close-help').addEventListener('click', () => this.helpEl.classList.remove('active'));

    this.toastWrap = document.createElement('div');
    this.toastWrap.className = 'toast-container';

    this.root.append(
      this.menu.el,
      this.lobby.el,
      this.hud.el,
      this.results.el,
      this.countdownEl,
      this.pauseEl,
      this.settings.el,
      this.helpEl,
      this.toastWrap
    );
  }

  hideAllScreens() {
    this.menu.hide();
    this.lobby.hide();
    this.hud.hide();
    this.results.hide();
    this.pauseEl.classList.remove('active');
    this.countdownEl.classList.remove('active');
  }

  showMenu() {
    this.hideAllScreens();
    this.menu.show();
  }

  showLobby(lobby, myId) {
    this.hideAllScreens();
    this.lobby.update(lobby, myId);
    this.lobby.show();
  }

  showCountdown(seconds) {
    this.lobby.hide();
    this.results.hide();
    this.hud.show();
    this.countdownEl.classList.add('active');
    this.countdownEl.querySelector('#cd-num').textContent = String(seconds);
  }

  hideCountdown() {
    this.countdownEl.classList.remove('active');
  }

  showPlaying() {
    this.hideAllScreens();
    this.hud.show();
  }

  showPause(flag) {
    this.pauseEl.classList.toggle('active', !!flag);
  }

  isPauseOpen() {
    return this.pauseEl.classList.contains('active');
  }

  isModalOpen() {
    return this.settings.el.classList.contains('active') || this.helpEl.classList.contains('active');
  }

  openSettings() {
    this.settings.show();
  }

  openHelp() {
    this.helpEl.classList.add('active');
  }

  showResults(payload, myId) {
    this.hideAllScreens();
    this.results.showResult(payload, myId);
  }

  toast(message) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    this.toastWrap.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }
}
