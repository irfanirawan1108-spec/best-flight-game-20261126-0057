// hud.js — the glass cockpit: DOM instruments over the 3D view.
// One clear job: show altitude, speed, heading, fuel and mission state,
// and the start / end screens. No game logic lives here.

import { MISSIONS } from './config.js';

const COMPASS_POINTS = [
  [0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'],
  [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW'],
];

export class Hud {
  constructor(root) {
    this.root = root;
    this.root.innerHTML = `
      <div id="hud-top">
        <div class="hud-panel" id="hud-mission">
          <div class="hud-label">MISI</div>
          <div id="hud-mission-name">—</div>
          <div id="hud-mission-goal">—</div>
        </div>
        <div class="hud-panel" id="hud-compass">
          <div class="hud-label">HEADING</div>
          <div id="hud-heading">090°</div>
          <div id="hud-compass-tape"></div>
        </div>
        <div class="hud-panel" id="hud-score">
          <div class="hud-label">SKOR</div>
          <div id="hud-score-value">0</div>
          <div id="hud-time">00:00</div>
        </div>
      </div>
      <div id="hud-message"></div>
      <div id="hud-bottom">
        <div class="hud-panel" id="hud-flight">
          <canvas id="hud-horizon" width="132" height="132"></canvas>
          <div class="hud-gauges">
            <div class="hud-gauge"><span class="hud-label">ALT</span><span id="hud-alt">0</span><span class="hud-unit">ft</span></div>
            <div class="hud-gauge"><span class="hud-label">SPD</span><span id="hud-spd">0</span><span class="hud-unit">kt</span></div>
            <div class="hud-gauge"><span class="hud-label">V/S</span><span id="hud-vs">0</span><span class="hud-unit">ft/m</span></div>
          </div>
        </div>
        <div class="hud-panel" id="hud-engine">
          <div class="hud-bar-row"><span class="hud-label">FUEL</span><div class="hud-bar"><div id="hud-fuel-fill"></div></div><span id="hud-fuel-text">100%</span></div>
          <div class="hud-bar-row"><span class="hud-label">THR</span><div class="hud-bar"><div id="hud-thr-fill"></div></div><span id="hud-thr-text">0%</span></div>
          <div id="hud-warn"></div>
        </div>
      </div>
      <div id="hud-help">W/S throttle · ← → belok · ↑ ↓ naik/turun · Spasi rem · M suara · R ulang · P jeda</div>
      <div id="overlay-start" class="overlay">
        <div class="overlay-card">
          <div class="game-title">NUSANTARA SKIES</div>
          <div class="game-sub">Penerbangan Kepulauan · Island Hopper</div>
          <p class="game-blurb">Terbang rendah di atas laut biru, lewati ring oranye, dan mendarat halus di landasan Pulau Elang. Pesawatmu: <b>Elang Laut</b>, pesawat amfibi bermesin tunggal.</p>
          <div id="mission-cards"></div>
          <p class="game-controls">Kontrol: <b>W/S</b> throttle · <b>←/→</b> belok · <b>↑/↓</b> naik / turun · <b>Spasi</b> rem · seret mouse untuk melihat sekeliling.</p>
        </div>
      </div>
      <div id="overlay-end" class="overlay hidden">
        <div class="overlay-card">
          <div id="end-title" class="game-title small">MISI SELESAI</div>
          <div id="end-detail" class="game-blurb"></div>
          <div id="end-stats"></div>
          <button id="btn-again" type="button">Terbang Lagi</button>
          <button id="btn-menu" type="button" class="ghost">Pilih Misi Lain</button>
        </div>
      </div>`;

    this.el = {
      missionName: root.querySelector('#hud-mission-name'),
      missionGoal: root.querySelector('#hud-mission-goal'),
      heading: root.querySelector('#hud-heading'),
      tape: root.querySelector('#hud-compass-tape'),
      score: root.querySelector('#hud-score-value'),
      time: root.querySelector('#hud-time'),
      message: root.querySelector('#hud-message'),
      alt: root.querySelector('#hud-alt'),
      spd: root.querySelector('#hud-spd'),
      vs: root.querySelector('#hud-vs'),
      fuelFill: root.querySelector('#hud-fuel-fill'),
      fuelText: root.querySelector('#hud-fuel-text'),
      thrFill: root.querySelector('#hud-thr-fill'),
      thrText: root.querySelector('#hud-thr-text'),
      warn: root.querySelector('#hud-warn'),
      horizon: root.querySelector('#hud-horizon'),
      start: root.querySelector('#overlay-start'),
      end: root.querySelector('#overlay-end'),
      endTitle: root.querySelector('#end-title'),
      endDetail: root.querySelector('#end-detail'),
      endStats: root.querySelector('#end-stats'),
      again: root.querySelector('#btn-again'),
      menu: root.querySelector('#btn-menu'),
      cards: root.querySelector('#mission-cards'),
    };
    this.horizonCtx = this.el.horizon.getContext('2d');
    this.messageTimer = 0;
    this._buildMissionCards();
  }

  _buildMissionCards() {
    MISSIONS.forEach((m) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'mission-card';
      card.innerHTML = `<b>${m.name}</b><span>${m.blurb}</span>`;
      card.addEventListener('click', () => this.onPickMission?.(m.id));
      this.el.cards.appendChild(card);
    });
  }

  showStart() {
    this.el.start.classList.remove('hidden');
    this.el.end.classList.add('hidden');
  }

  hideStart() {
    this.el.start.classList.add('hidden');
  }

  showEnd(title, detail, statsHtml) {
    this.el.endTitle.textContent = title;
    this.el.endDetail.textContent = detail;
    this.el.endStats.innerHTML = statsHtml;
    this.el.end.classList.remove('hidden');
  }

  hideEnd() {
    this.el.end.classList.add('hidden');
  }

  flashMessage(text, seconds = 2.4) {
    this.el.message.textContent = text;
    this.el.message.classList.add('show');
    this.messageTimer = seconds;
  }

  setMission(mission, goalText) {
    this.el.missionName.textContent = mission.name;
    this.el.missionGoal.textContent = goalText;
  }

  setGoal(goalText) {
    this.el.missionGoal.textContent = goalText;
  }

  // headingDeg 0..360, altFt, spdKt, vsFpm, pitchRad, bankRad, fuel 0..100, throttle 0..1.
  update(state) {
    const hdg = Math.round(state.headingDeg);
    this.el.heading.textContent = `${String(hdg).padStart(3, '0')}°`;
    this.el.tape.textContent = COMPASS_POINTS.map(([d, label]) => {
      let diff = ((d - state.headingDeg + 540) % 360) - 180;
      return Math.abs(diff) < 46 ? `${label} ${Math.round(d)}°` : '';
    }).filter(Boolean).join('  ·  ');
    this.el.alt.textContent = Math.max(0, Math.round(state.altFt)).toLocaleString('en-US');
    this.el.spd.textContent = Math.round(state.spdKt);
    const vs = Math.round(state.vsFpm);
    this.el.vs.textContent = `${vs >= 0 ? '+' : ''}${vs}`;
    this.el.fuelFill.style.width = `${state.fuel}%`;
    this.el.fuelFill.classList.toggle('low', state.fuel < 25);
    this.el.fuelText.textContent = `${Math.round(state.fuel)}%`;
    this.el.thrFill.style.width = `${Math.round(state.throttle * 100)}%`;
    this.el.thrText.textContent = `${Math.round(state.throttle * 100)}%`;
    this.el.score.textContent = state.score.toLocaleString('en-US');
    const t = Math.max(0, Math.floor(state.elapsed));
    this.el.time.textContent = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
    this.el.warn.textContent = state.warning || '';
    if (this.messageTimer > 0) {
      this.messageTimer -= 1 / 60;
      if (this.messageTimer <= 0) this.el.message.classList.remove('show');
    }
    this._drawHorizon(state.pitchRad, state.bankRad);
  }

  _drawHorizon(pitch, bank) {
    const ctx = this.horizonCtx;
    const w = 132;
    const h = 132;
    const cx = w / 2;
    const cy = h / 2;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 62, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-bank);
    const pitchPx = Math.max(-50, Math.min(50, pitch * 90));
    ctx.translate(0, pitchPx);
    ctx.fillStyle = '#3d8fd1';
    ctx.fillRect(-80, -90, 160, 90);
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(-80, 0, 160, 90);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-80, 0);
    ctx.lineTo(80, 0);
    ctx.stroke();
    ctx.restore();
    // Fixed wings marker.
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 34, cy);
    ctx.lineTo(cx - 10, cy);
    ctx.moveTo(cx + 10, cy);
    ctx.lineTo(cx + 34, cy);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 62, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}
