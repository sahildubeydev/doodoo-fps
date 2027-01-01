import { WEAPONS, WEAPON_ORDER, MATCH_RULES } from '@shared/constants.js';

export class HUDView {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.el = document.createElement('div');
    this.el.className = 'hud';
    this.el.id = 'game-hud';
    this.el.innerHTML = `
      <div class="damage-flash" id="hud-damage-flash"></div>

      <div class="hud-top">
        <div class="hud-player hud-player--self">
          <div class="hud-player-meta">
            <span id="hud-self-name" class="hud-player-name">YOU</span>
            <div class="hud-mini-hp"><span id="hud-self-mini-hp"></span></div>
          </div>
          <span id="hud-self-kills" class="hud-score-num">0</span>
        </div>
        <div class="hud-timer-box">
          <span id="hud-timer" class="hud-timer">00:00</span>
          <span class="hud-target">FT${MATCH_RULES.KILLS_TO_WIN}</span>
        </div>
        <div class="hud-player hud-player--opp">
          <div class="hud-player-meta">
            <span id="hud-opp-name" class="hud-player-name">OPP</span>
            <div class="hud-mini-hp"><span id="hud-opp-mini-hp"></span></div>
          </div>
          <span id="hud-opp-kills" class="hud-score-num">0</span>
        </div>
      </div>

      <div class="kill-feed" id="hud-kill-feed"></div>

      <div class="hud-telemetry">
        <span id="hud-fps" class="tele-pill">60 FPS</span>
        <span id="hud-ping" class="tele-pill">-- ms</span>
        <button id="hud-mute-btn" class="tele-pill tele-btn" type="button" title="Toggle Mute">SFX ON</button>
        <button id="hud-pause-btn" class="tele-pill tele-btn" type="button" title="Pause (ESC)">ESC</button>
      </div>

      <div id="hud-crosshair" class="crosshair">
        <div class="ch-line ch-top"></div>
        <div class="ch-line ch-bottom"></div>
        <div class="ch-line ch-left"></div>
        <div class="ch-line ch-right"></div>
        <div class="ch-dot"></div>
      </div>

      <div id="hud-hitmarker" class="hitmarker">
        <span></span><span></span><span></span><span></span>
      </div>

      <div id="hud-lock-hint" class="lock-hint">Click arena to lock mouse • ESC to pause</div>

      <div class="hud-health">
        <div class="hp-row">
          <span class="hp-label">HEALTH</span>
          <span id="hud-hp-val" class="hp-val">100</span>
        </div>
        <div class="hp-track">
          <div id="hud-hp-ghost" class="hp-ghost"></div>
          <div id="hud-hp-fill" class="hp-fill"></div>
        </div>
        <div id="hud-shield-note" class="shield-note">Spawn Protection Active</div>
      </div>

      <div class="hud-weapon">
        <div class="weapon-slots" id="hud-weapon-slots">
          ${WEAPON_ORDER.map((wid, i) => `
            <div class="w-slot" data-weapon="${wid}">
              <span>${i + 1}</span><span>${WEAPONS[wid].shortName}</span>
            </div>
          `).join('')}
        </div>
        <div class="ammo-panel">
          <div id="hud-weapon-name" class="weapon-name">AK-GGM Rifle</div>
          <div id="hud-ammo-nums" class="ammo-nums">30 <span class="mag-max">/ 30</span></div>
          <div id="hud-reload-wrap" class="reload-wrap">
            <span class="reload-label">Reloading...</span>
            <div class="reload-track"><div id="hud-reload-fill" class="reload-fill"></div></div>
          </div>
        </div>
      </div>

      <div id="hud-death" class="death-overlay">
        <div class="death-title">ELIMINATED</div>
        <div id="hud-death-sub" class="death-sub">Respawning in 2.5s</div>
      </div>
    `;

    this.selfNameEl = this.el.querySelector('#hud-self-name');
    this.selfMiniHp = this.el.querySelector('#hud-self-mini-hp');
    this.selfKillsEl = this.el.querySelector('#hud-self-kills');
    this.oppNameEl = this.el.querySelector('#hud-opp-name');
    this.oppMiniHp = this.el.querySelector('#hud-opp-mini-hp');
    this.oppKillsEl = this.el.querySelector('#hud-opp-kills');
    this.timerEl = this.el.querySelector('#hud-timer');
    this.fpsEl = this.el.querySelector('#hud-fps');
    this.pingEl = this.el.querySelector('#hud-ping');
    this.muteBtn = this.el.querySelector('#hud-mute-btn');
    this.killFeedEl = this.el.querySelector('#hud-kill-feed');
    this.crosshairEl = this.el.querySelector('#hud-crosshair');
    this.hitmarkerEl = this.el.querySelector('#hud-hitmarker');
    this.damageFlashEl = this.el.querySelector('#hud-damage-flash');
    this.lockHintEl = this.el.querySelector('#hud-lock-hint');
    this.hpValEl = this.el.querySelector('#hud-hp-val');
    this.hpGhostEl = this.el.querySelector('#hud-hp-ghost');
    this.hpFillEl = this.el.querySelector('#hud-hp-fill');
    this.shieldNoteEl = this.el.querySelector('#hud-shield-note');
    this.weaponNameEl = this.el.querySelector('#hud-weapon-name');
    this.ammoNumsEl = this.el.querySelector('#hud-ammo-nums');
    this.reloadWrapEl = this.el.querySelector('#hud-reload-wrap');
    this.reloadFillEl = this.el.querySelector('#hud-reload-fill');
    this.deathEl = this.el.querySelector('#hud-death');
    this.deathSubEl = this.el.querySelector('#hud-death-sub');
    this.slotEls = Array.from(this.el.querySelectorAll('.w-slot'));

    this.hmTimer = null;
    this.dmgTimer = null;

    this.muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.handlers.onToggleMute) this.handlers.onToggleMute();
    });
    this.el.querySelector('#hud-pause-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.handlers.onPause) this.handlers.onPause();
    });
  }

  show() {
    this.el.classList.add('active');
    this.killFeedEl.innerHTML = '';
  }

  hide() {
    this.el.classList.remove('active');
    this.deathEl.classList.remove('active');
    this.lockHintEl.classList.remove('active');
  }

  applySettings(settings) {
    this.fpsEl.style.display = settings.showFps ? 'inline-block' : 'none';
    this.muteBtn.textContent = settings.muted ? 'MUTED' : 'SFX ON';

    // Crosshair customization
    const colors = {
      white: '#ffffff',
      green: '#4ade80',
      saffron: '#ff6b2b',
      cyan: '#38bdf8',
    };
    const col = colors[settings.crosshairColor] || '#ffffff';
    const sizeMap = { small: 6, medium: 9, large: 13 };
    const len = sizeMap[settings.crosshairSize] || 9;
    this.crosshairEl.style.setProperty('--ch-len', `${len}px`);

    const style = settings.crosshairStyle || 'cross-dot';
    const showLines = style !== 'dot';
    const showDot = style === 'dot' || style === 'cross-dot';

    this.crosshairEl.querySelectorAll('.ch-line').forEach((line) => {
      line.style.display = showLines ? 'block' : 'none';
      line.style.background = col;
    });
    const dot = this.crosshairEl.querySelector('.ch-dot');
    dot.style.display = showDot ? 'block' : 'none';
    dot.style.background = col;
  }

  updateCrosshairSpread(gapPx, hidden = false) {
    this.crosshairEl.style.opacity = hidden ? '0' : '1';
    this.crosshairEl.style.setProperty('--ch-gap', `${gapPx.toFixed(1)}px`);
  }

  updateState({ me, opponent, elapsedMs, fps, pingMs, showLockHint, killerText }) {
    if (me) {
      this.selfNameEl.textContent = me.name;
      this.selfKillsEl.textContent = String(me.kills);
      const hp = Math.max(0, Math.min(100, me.health));
      this.selfMiniHp.style.width = `${hp}%`;
      this.hpValEl.textContent = String(hp);
      this.hpValEl.classList.toggle('low', hp <= 30);
      this.hpFillEl.style.width = `${hp}%`;
      this.hpGhostEl.style.width = `${hp}%`;
      this.hpFillEl.className = `hp-fill ${hp <= 30 ? 'low' : hp <= 60 ? 'mid' : ''}`;
      this.shieldNoteEl.classList.toggle('active', !!me.alive && !!me.spawnProtected);

      const wid = me.activeWeapon || 'rifle';
      const w = WEAPONS[wid] || WEAPONS.rifle;
      this.weaponNameEl.textContent = w.name;
      const curAmmo = me.ammo?.[wid] ?? 0;
      this.ammoNumsEl.innerHTML = `${curAmmo} <span class="mag-max">/ ${w.magazineSize}</span>`;
      this.ammoNumsEl.classList.toggle('empty', curAmmo === 0);

      for (const el of this.slotEls) {
        el.classList.toggle('active', el.dataset.weapon === wid);
      }

      if (me.reloading) {
        this.reloadWrapEl.classList.add('active');
        const pct = Math.max(0, Math.min(100, (1 - me.reloadRemainingMs / w.reloadTimeMs) * 100));
        this.reloadFillEl.style.width = `${pct}%`;
      } else {
        this.reloadWrapEl.classList.remove('active');
      }

      if (!me.alive) {
        this.deathEl.classList.add('active');
        const sec = (me.respawnRemainingMs / 1000).toFixed(1);
        this.deathSubEl.textContent = killerText
          ? `${killerText} • Respawning in ${sec}s`
          : `Respawning in ${sec}s`;
      } else {
        this.deathEl.classList.remove('active');
      }
    }

    if (opponent) {
      this.oppNameEl.textContent = opponent.name;
      this.oppKillsEl.textContent = String(opponent.kills);
      this.oppMiniHp.style.width = `${Math.max(0, Math.min(100, opponent.health))}%`;
    }

    const totalSec = Math.floor((elapsedMs || 0) / 1000);
    const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const ss = String(totalSec % 60).padStart(2, '0');
    this.timerEl.textContent = `${mm}:${ss}`;

    if (fps !== undefined) this.fpsEl.textContent = `${Math.round(fps)} FPS`;
    if (pingMs !== undefined) this.pingEl.textContent = `${pingMs} ms`;
    this.lockHintEl.classList.toggle('active', !!showLockHint);
  }

  triggerHitMarker(headshot = false) {
    this.hitmarkerEl.classList.toggle('hs', headshot);
    this.hitmarkerEl.classList.add('show');
    clearTimeout(this.hmTimer);
    this.hmTimer = setTimeout(() => {
      this.hitmarkerEl.classList.remove('show');
    }, headshot ? 180 : 120);
  }

  triggerDamageFlash() {
    this.damageFlashEl.classList.add('active');
    clearTimeout(this.dmgTimer);
    this.dmgTimer = setTimeout(() => {
      this.damageFlashEl.classList.remove('active');
    }, 200);
  }

  addKillFeed({ killerName, victimName, weaponId, headshot }) {
    const w = WEAPONS[weaponId]?.shortName || weaponId.toUpperCase();
    const row = document.createElement('div');
    row.className = `kf-item ${headshot ? 'hs' : ''}`;
    row.innerHTML = `<span>${this._esc(killerName)}</span><span style="color:var(--accent);">[${w}${headshot ? ' HS' : ''}]</span><span>${this._esc(victimName)}</span>`;
    this.killFeedEl.prepend(row);
    while (this.killFeedEl.children.length > 4) {
      this.killFeedEl.lastChild.remove();
    }
    setTimeout(() => row.remove(), 4500);
  }

  _esc(s) {
    const d = document.createElement('div');
    d.textContent = s || '';
    return d.innerHTML;
  }
}
