// missions.js — the three sorties: rings, landing, and the courier run.
// One clear job: know what "done" means for the active mission, count the
// score, and decide when the flight ends in triumph, a crash or a ditch.

import { CONFIG, MISSIONS, RING_COURSE } from './config.js';
import { onRunway, terrainHeight, terrainSlope } from './world.js';

export const RING_RADIUS = 26;

export class MissionManager {
  constructor() {
    this.mission = MISSIONS[0];
    this.phase = 'menu'; // menu | flying | done
    this.score = 0;
    this.elapsed = 0;
    this.ringsHit = 0;
    this.nextRing = 0;
    this.result = null; // { kind: 'complete' | 'crash' | 'ditch' | 'fuel', ... }
    this.tookOff = false;
    this.landingQuality = null;
    this.stallWarnedAt = -10;
  }

  missionById(id) {
    return MISSIONS.find((m) => m.id === id) || MISSIONS[0];
  }

  start(id) {
    this.mission = this.missionById(id);
    this.phase = 'flying';
    this.score = 0;
    this.elapsed = 0;
    this.ringsHit = 0;
    this.nextRing = 0;
    this.result = null;
    this.tookOff = false;
    this.landingQuality = null;
    return this.mission;
  }

  get ringTarget() {
    return this.mission.ringCount > 0 ? RING_COURSE[this.nextRing] : null;
  }

  goalText() {
    const m = this.mission;
    if (m.ringCount > 0 && !m.needsLanding) {
      return `Ring ${Math.min(this.ringsHit + 1, m.ringCount)}/${m.ringCount} — lewati ring oranye`;
    }
    if (m.ringCount > 0 && m.needsLanding) {
      if (this.ringsHit < m.ringCount) return `Ring ${this.ringsHit + 1}/${m.ringCount} — lalu mendarat di runway`;
      return 'Semua ring dilewati — mendarat di runway Pulau Elang';
    }
    if (m.needsLanding) {
      return this.tookOff ? 'Sirkuit selesai — mendarat di runway' : 'Lepas landas dari runway, lalu kembali mendarat';
    }
    return 'Terbang bebas';
  }

  // Called every frame while flying. Returns event flags for main.js.
  update(dt, flight, groundHeight) {
    if (this.phase !== 'flying') return {};
    this.elapsed += dt;
    const events = {};

    if (!this.tookOff && !flight.grounded && flight.speed > CONFIG.minSpeed) {
      this.tookOff = true;
      events.tookOff = true;
    }

    // Ring pass: close to the ring centre while crossing its plane.
    const target = this.ringTarget;
    if (target && this.ringsHit < this.mission.ringCount) {
      const dx = flight.position.x - target[0];
      const dy = flight.position.y - target[1];
      const dz = flight.position.z - target[2];
      const dist = Math.hypot(dx, dy, dz);
      if (dist < RING_RADIUS) {
        this.ringsHit++;
        this.nextRing = (this.nextRing + 1) % RING_COURSE.length;
        this.score += CONFIG.ringPoints;
        events.ring = this.ringsHit;
        if (this.ringsHit >= this.mission.ringCount && !this.mission.needsLanding) {
          this._finish('complete', 'Semua ring dilewati!');
        }
      }
    }

    // Fuel out on a fuel-limited mission.
    if (this.mission.fuelLimit && flight.fuel <= 0 && !flight.grounded) {
      this._finish('fuel', 'Bahan bakar habis di udara.');
      events.fuelOut = true;
    }

    // Water ditching: at sea level but no ground under the floats.
    if (flight.position.y <= CONFIG.seaLevel + 1.2 && groundHeight < CONFIG.seaLevel + 1) {
      this._finish('ditch', 'Mendarat di laut — pesawat amfibi selamat, tapi misi gagal.');
      events.ditched = true;
      return events;
    }

    // Steep-slope impact: sliding into a hillside is a crash, not a landing.
    // (Gentle off-runway touchdowns on flat ground are survivable bush landings.)
    if (flight.grounded && !onRunway(flight.position.x, flight.position.z, 6)) {
      if (terrainSlope(flight.position.x, flight.position.z) > 0.85) {
        this._finish('crash', 'Menabrak lereng bukit.');
        events.crashed = true;
        return events;
      }
    }

    // Touchdown handling is decided by main.js through reportTouchdown.
    return events;
  }

  // Called by main.js when the physics reports a touchdown.
  reportTouchdown(flight, hard) {
    if (this.phase !== 'flying') return {};
    const overRunway = onRunway(flight.position.x, flight.position.z, 6);
    if (!overRunway) {
      if (hard) {
        this._finish('crash', 'Pendaratan keras di luar runway.');
        return { crashed: true };
      }
      return { bounced: true };
    }
    if (hard) {
      this._finish('crash', 'Pendaratan terlalu keras di runway.');
      return { crashed: true };
    }
    // A gentle runway touchdown.
    if (this.mission.needsLanding && this.tookOff) {
      if (this.mission.ringCount > 0 && this.ringsHit < this.mission.ringCount) {
        return { earlyLanding: true };
      }
      const softness = Math.max(0, 1 - Math.abs(flight.verticalSpeed) / 6);
      const centre = 1 - Math.abs(flight.position.z - CONFIG.runway.centerZ) / (CONFIG.runway.width / 2);
      const quality = Math.round((softness * 0.7 + Math.max(0, centre) * 0.3) * 100);
      this.landingQuality = quality;
      this.score += CONFIG.landingBasePoints + quality * 10;
      if (this.mission.fuelLimit) this.score += Math.round(flight.fuel) * 20;
      this._finish('complete', 'Mendarat dengan mulus di runway Pulau Elang!');
      return { landed: true, quality };
    }
    if (!this.tookOff && flight.speed < 2) {
      return { parked: true };
    }
    return { touchdown: true };
  }

  // Soft-landing bonus for the ring-run mission is not needed; rings decide it.
  _finish(kind, detail) {
    if (this.phase !== 'flying') return;
    this.phase = 'done';
    if (kind === 'complete') {
      const timeBonus = Math.max(0, Math.round(180 - this.elapsed)) * CONFIG.timeBonusPerSecond;
      this.score += timeBonus;
    }
    this.result = { kind, detail, score: this.score, time: this.elapsed, rings: this.ringsHit };
  }

  resetToMenu() {
    this.phase = 'menu';
    this.result = null;
    this.score = 0;
    this.elapsed = 0;
    this.ringsHit = 0;
    this.nextRing = 0;
    this.tookOff = false;
  }
}
