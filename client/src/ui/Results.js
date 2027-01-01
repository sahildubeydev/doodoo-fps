export class ResultsView {
  constructor(handlers) {
    this.handlers = handlers;
    this.el = document.createElement('section');
    this.el.className = 'screen screen--dim';
    this.el.id = 'screen-results';
    this.el.innerHTML = `
      <div class="card card--wide">
        <div id="res-banner" class="result-banner win">
          <h2 id="res-title">VICTORY</h2>
          <div id="res-reason" class="card-sub">First to 5 kills</div>
        </div>

        <div class="result-score">
          <span id="res-score-me" style="color:var(--accent);">5</span>
          <span style="color:var(--text-dim); font-size:1.2rem;">—</span>
          <span id="res-score-opp" style="color:var(--teal);">2</span>
        </div>

        <table class="stats-table">
          <thead>
            <tr>
              <th>Player</th>
              <th>Kills</th>
              <th>Deaths</th>
              <th>Accuracy</th>
              <th>Headshots</th>
              <th>Damage</th>
            </tr>
          </thead>
          <tbody id="res-stats-body"></tbody>
        </table>

        <div id="res-rematch-status" class="card-sub" style="text-align:center;">Both players must agree for a rematch.</div>

        <div class="lobby-actions">
          <button id="btn-res-leave" class="btn btn--danger" type="button">Leave Match</button>
          <button id="btn-res-rematch" class="btn btn--primary" type="button">Request Rematch</button>
        </div>
      </div>
    `;

    this.bannerEl = this.el.querySelector('#res-banner');
    this.titleEl = this.el.querySelector('#res-title');
    this.reasonEl = this.el.querySelector('#res-reason');
    this.scoreMeEl = this.el.querySelector('#res-score-me');
    this.scoreOppEl = this.el.querySelector('#res-score-opp');
    this.statsBodyEl = this.el.querySelector('#res-stats-body');
    this.rematchStatusEl = this.el.querySelector('#res-rematch-status');
    this.rematchBtn = this.el.querySelector('#btn-res-rematch');

    this.el.querySelector('#btn-res-leave').addEventListener('click', () => this.handlers.onLeave());
    this.rematchBtn.addEventListener('click', () => {
      this.rematchBtn.disabled = true;
      this.handlers.onRematch();
    });
  }

  showResult(payload, myId) {
    const isWin = payload.winnerId === myId;
    const isDraw = payload.winnerId === null;
    this.bannerEl.className = `result-banner ${isDraw ? 'draw' : isWin ? 'win' : 'loss'}`;
    this.titleEl.textContent = isDraw ? 'DRAW' : isWin ? 'VICTORY' : 'DEFEAT';

    const reasons = {
      kills: 'First to 5 Kills',
      disconnect: 'Opponent Disconnected',
      opponent_left: 'Opponent Left the Match',
      time_limit: 'Time Limit Reached',
    };
    this.reasonEl.textContent = reasons[payload.reason] || 'Match Finished';

    const me = payload.results.find((r) => r.id === myId) || payload.results[0];
    const opp = payload.results.find((r) => r.id !== myId) || null;
    this.scoreMeEl.textContent = String(me?.kills ?? 0);
    this.scoreOppEl.textContent = String(opp?.kills ?? 0);

    const rows = [me, opp].filter(Boolean);
    this.statsBodyEl.innerHTML = rows.map((r) => `
      <tr>
        <td style="font-weight:600;">${this._esc(r.name)}${r.id === myId ? ' (You)' : r.isBot ? ` <span class="bot-tag">AI${r.difficulty ? ' • ' + this._esc(r.difficulty.toUpperCase()) : ''}</span>` : ''}</td>
        <td>${r.kills}</td>
        <td>${r.deaths}</td>
        <td>${r.accuracy}%</td>
        <td>${r.headshots}</td>
        <td>${r.damageDealt}</td>
      </tr>
    `).join('');

    const oppLeft = payload.reason === 'opponent_left' || payload.reason === 'disconnect' || !opp;
    const isBotMatch = !!opp?.isBot;
    this.rematchBtn.disabled = oppLeft;
    this.rematchBtn.textContent = isBotMatch ? 'Play Again (AI)' : 'Request Rematch';
    this.rematchStatusEl.textContent = oppLeft
      ? 'Opponent left — return to the menu to start a new room.'
      : isBotMatch
        ? 'Instant rematch ready — click Play Again to restart.'
        : 'Both players must agree to restart (0/2 ready).';

    this.el.classList.add('active');
  }

  updateRematch(payload, myId) {
    const reqs = payload?.requests || [];
    const count = reqs.filter((r) => r.requested).length;
    const meReq = reqs.find((r) => r.id === myId)?.requested;
    this.rematchBtn.disabled = !!meReq;
    this.rematchBtn.textContent = meReq ? 'Waiting for Opponent...' : 'Accept Rematch';
    this.rematchStatusEl.textContent = `Rematch votes: ${count}/2`;
  }

  hide() {
    this.el.classList.remove('active');
  }

  _esc(s) {
    const d = document.createElement('div');
    d.textContent = s || '';
    return d.innerHTML;
  }
}
