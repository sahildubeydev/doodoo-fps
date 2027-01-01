export const DEFAULT_SETTINGS = {
  sensitivity: 0.0022,
  muted: false,
  masterVolume: 0.75,
  weaponsVolume: 0.85,
  environmentVolume: 0.35,
  movementVolume: 0.65,
  uiVolume: 0.6,
  graphicsQuality: 'high',
  shadowQuality: 'medium',
  showFps: true,
  crosshairStyle: 'cross-dot',
  crosshairColor: 'white',
  crosshairSize: 'medium',
};

const STORAGE_KEY = 'doodoo_settings_v1';

export function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export class SettingsView {
  constructor(initialSettings, onChange) {
    this.settings = { ...initialSettings };
    this.onChange = onChange;
    this.onClose = null;

    this.el = document.createElement('section');
    this.el.className = 'screen screen--dim';
    this.el.id = 'screen-settings';
    this.el.style.zIndex = '40';
    this.el.innerHTML = `
      <div class="card" style="padding:20px 26px; gap:12px;">
        <div class="card-header">
          <div>
            <h2 class="card-title">Settings</h2>
            <div class="card-sub">Saved automatically to your browser</div>
          </div>
          <button id="btn-close-settings" class="btn btn--ghost" type="button">Done</button>
        </div>

        <div class="settings-grid" style="gap:9px;">
          <div class="setting-section-title" style="margin-top:2px;">Controls & Audio</div>
          ${this._rangeRow('sensitivity', 'Mouse Sensitivity', 0.0006, 0.006, 0.0002, (v) => (v * 1000).toFixed(1))}
          <div class="setting-row">
            <span>Mute All Audio</span>
            <div class="setting-control">
              <button id="btn-settings-mute" class="btn btn--ghost" type="button" style="min-width:110px; height:32px;">Unmuted</button>
            </div>
          </div>
          ${this._rangeRow('masterVolume', 'Master Volume', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`)}
          ${this._rangeRow('weaponsVolume', 'Weapons', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`)}
          ${this._rangeRow('environmentVolume', 'Environment (GGM)', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`)}
          ${this._rangeRow('movementVolume', 'Movement & Hits', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`)}
          ${this._rangeRow('uiVolume', 'UI Sounds', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`)}

          <div class="setting-section-title" style="margin-top:4px;">Graphics & HUD</div>
          <div class="settings-two-col">
            ${this._compactSelect('graphicsQuality', 'Graphics', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}
            ${this._compactSelect('shadowQuality', 'Shadows', [['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}
          </div>
          <div class="setting-row">
            <span>Show FPS Counter</span>
            <div class="setting-control">
              <button id="btn-settings-fps" class="btn btn--ghost" type="button" style="min-width:110px; height:32px;">Shown</button>
            </div>
          </div>

          <div class="setting-section-title" style="margin-top:4px;">Crosshair</div>
          <div class="settings-three-col">
            ${this._compactSelect('crosshairStyle', 'Style', [['cross-dot', 'Cross + Dot'], ['cross', 'Cross'], ['dot', 'Dot']])}
            ${this._compactSelect('crosshairColor', 'Color', [['white', 'White'], ['green', 'Green'], ['saffron', 'Saffron'], ['cyan', 'Cyan']])}
            ${this._compactSelect('crosshairSize', 'Size', [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']])}
          </div>
        </div>
      </div>
    `;

    this._formatters = {
      sensitivity: (v) => (v * 1000).toFixed(1),
      masterVolume: (v) => `${Math.round(v * 100)}%`,
      weaponsVolume: (v) => `${Math.round(v * 100)}%`,
      environmentVolume: (v) => `${Math.round(v * 100)}%`,
      movementVolume: (v) => `${Math.round(v * 100)}%`,
      uiVolume: (v) => `${Math.round(v * 100)}%`,
    };

    this._bindEvents();
    this.syncUI();
  }

  _rangeRow(key, label, min, max, step, fmt) {
    return `
      <div class="setting-row">
        <label for="set-${key}">${label}</label>
        <div class="setting-control">
          <input id="set-${key}" data-key="${key}" type="range" min="${min}" max="${max}" step="${step}" />
          <span id="val-${key}" class="setting-val">${fmt(this.settings[key])}</span>
        </div>
      </div>
    `;
  }

  _selectRow(key, label, options) {
    return `
      <div class="setting-row">
        <label for="set-${key}">${label}</label>
        <div class="setting-control">
          <select id="set-${key}" data-key="${key}" class="input-sm">
            ${options.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}
          </select>
        </div>
      </div>
    `;
  }

  _compactSelect(key, label, options) {
    return `
      <div class="field" style="gap:4px;">
        <label for="set-${key}" style="font-size:0.68rem;">${label}</label>
        <select id="set-${key}" data-key="${key}" class="input-sm" style="width:100%;">
          ${options.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}
        </select>
      </div>
    `;
  }

  _bindEvents() {
    this.el.querySelectorAll('input[type="range"]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const key = inp.dataset.key;
        const val = parseFloat(inp.value);
        this.settings[key] = val;
        const fmt = this._formatters[key];
        this.el.querySelector(`#val-${key}`).textContent = fmt ? fmt(val) : String(val);
        this._emit();
      });
    });

    this.el.querySelectorAll('select').forEach((sel) => {
      sel.addEventListener('change', () => {
        this.settings[sel.dataset.key] = sel.value;
        this._emit();
      });
    });

    this.muteBtn = this.el.querySelector('#btn-settings-mute');
    this.muteBtn.addEventListener('click', () => {
      this.settings.muted = !this.settings.muted;
      this.syncUI();
      this._emit();
    });

    this.fpsBtn = this.el.querySelector('#btn-settings-fps');
    this.fpsBtn.addEventListener('click', () => {
      this.settings.showFps = !this.settings.showFps;
      this.syncUI();
      this._emit();
    });

    this.el.querySelector('#btn-close-settings').addEventListener('click', () => {
      this.hide();
      if (this.onClose) this.onClose();
    });
  }

  syncUI() {
    this.el.querySelectorAll('input[type="range"]').forEach((inp) => {
      const key = inp.dataset.key;
      inp.value = String(this.settings[key]);
      const fmt = this._formatters[key];
      this.el.querySelector(`#val-${key}`).textContent = fmt ? fmt(this.settings[key]) : String(this.settings[key]);
    });
    this.el.querySelectorAll('select').forEach((sel) => {
      sel.value = this.settings[sel.dataset.key];
    });
    this.muteBtn.textContent = this.settings.muted ? 'Muted' : 'Unmuted';
    this.fpsBtn.textContent = this.settings.showFps ? 'Shown' : 'Hidden';
  }

  _emit() {
    saveSettings(this.settings);
    if (this.onChange) this.onChange({ ...this.settings });
  }

  show(onClose) {
    this.onClose = onClose || null;
    this.syncUI();
    this.el.classList.add('active');
  }

  hide() {
    this.el.classList.remove('active');
  }
}
