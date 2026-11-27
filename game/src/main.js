// main.js — bootstrap and the game loop for Nusantara Skies.
// One clear job: own the renderer, the chase camera and the frame loop,
// and wire input, physics, missions, HUD and audio together.

import * as THREE from 'three';
import { CONFIG } from './config.js';
import { buildWorld, animateWorld, terrainHeight } from './world.js';
import { buildPlaneMesh, FlightState } from './plane.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { MissionManager } from './missions.js';
import { AudioEngine } from './audio.js';
import { shotFromUrl, applyShotStaging } from './shots.js';

const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CONFIG.fovBase, window.innerWidth / window.innerHeight, 0.5, 12000);
camera.position.set(0, 60, 120);

const worldParts = buildWorld(scene);
const planeMesh = buildPlaneMesh();
scene.add(planeMesh);

const flight = new FlightState();
const input = new Input();
const hud = new Hud(document.getElementById('hud'));
const mission = new MissionManager();
const audio = new AudioEngine();

let phase = 'menu'; // menu | flying | paused | done
let propSpin = 0;
let elapsed = 0;
let stallBeepAt = -10;

function setPhase(next) {
  phase = next;
}

const cameraRig = { mode: 'chase' };

// Chase camera: behind and above the plane, eased; mouse drag looks around.
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3();
function updateCamera(dt) {
  const heading = flight.heading + input.cameraYaw;
  const back = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
  if (cameraRig.mode === 'parked') {
    // Low three-quarter view of the parked plane for the cover shot.
    // Aim slightly to the plane's right so it sits left of centre frame,
    // clear of the centred menu card.
    const side = new THREE.Vector3(Math.cos(flight.heading), 0, -Math.sin(flight.heading));
    camPos.copy(flight.position).addScaledVector(back, 18).addScaledVector(side, -14);
    camPos.y = flight.position.y + 5.5;
    camTarget.copy(flight.position).addScaledVector(side, 9);
    camTarget.y = flight.position.y + 2;
  } else {
    const dist = CONFIG.chaseDistance;
    camPos.copy(flight.position).addScaledVector(back, dist);
    camPos.y = flight.position.y + CONFIG.chaseHeight + Math.sin(flight.pitch) * 4;
    const ground = terrainHeight(camPos.x, camPos.z);
    if (camPos.y < ground + 3) camPos.y = ground + 3;
    camTarget.copy(flight.position).addScaledVector(back, -14);
    camTarget.y = flight.position.y + 1;
  }
  camera.position.lerp(camPos, Math.min(1, dt * 5));
  camera.lookAt(camTarget);
  const speedNorm = Math.min(1, Math.max(0, (flight.speed - CONFIG.minSpeed) / (CONFIG.maxSpeed - CONFIG.minSpeed)));
  camera.fov += (CONFIG.fovBase + speedNorm * CONFIG.fovKick - camera.fov) * Math.min(1, dt * 3);
  camera.updateProjectionMatrix();
}

function startMission(id) {
  audio.ensure();
  mission.start(id);
  flight.resetToRunway();
  flight.fuel = 100;
  hud.hideStart();
  hud.hideEnd();
  hud.setMission(mission.mission, mission.goalText());
  hud.flashMessage(`${mission.mission.name} — gas penuh, lepas landas!`);
  cameraRig.mode = 'chase';
  setPhase('flying');
}

function endFlight() {
  const r = mission.result;
  setPhase('done');
  cameraRig.mode = 'parked';
  if (!r) return;
  const mins = String(Math.floor(r.time / 60)).padStart(2, '0');
  const secs = String(Math.floor(r.time % 60)).padStart(2, '0');
  const title = r.kind === 'complete' ? 'MISI SELESAI' : r.kind === 'ditch' ? 'MENDARAT DI LAUT' : 'PESAWAT JATUH';
  const stats = `<div>Skor <b>${r.score.toLocaleString('en-US')}</b> · Waktu ${mins}:${secs} · Ring ${r.rings}</div>`;
  hud.showEnd(title, r.detail, stats);
  if (r.kind === 'complete') audio.missionComplete();
  else audio.crash();
}

hud.onPickMission = (id) => startMission(id);
hud.el.again.addEventListener('click', () => startMission(mission.mission.id));
hud.el.menu.addEventListener('click', () => {
  mission.resetToMenu();
  flight.resetToRunway();
  hud.showStart();
  hud.hideEnd();
  cameraRig.mode = 'parked';
  setPhase('menu');
});
input.onMute = () => {
  const muted = audio.toggleMute();
  hud.flashMessage(muted ? 'Suara dimatikan (M)' : 'Suara dinyalakan (M)');
};
input.onReset = () => {
  if (phase === 'flying' || phase === 'done') startMission(mission.mission.id);
};
input.onPause = () => {
  if (phase === 'flying') {
    setPhase('paused');
    hud.flashMessage('Jeda — tekan P untuk lanjut');
  } else if (phase === 'paused') {
    setPhase('flying');
  }
};
input.onConfirm = () => {
  if (phase === 'menu') startMission(mission.mission.id);
};

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

let last = performance.now();
let firstFrame = true;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  elapsed += dt;
  animateWorld(worldParts, elapsed, dt);

  if (phase === 'flying') {
    const ctl = input.poll();
    const ground = terrainHeight(flight.position.x, flight.position.z);
    const events = flight.step(dt, ctl, ground);
    const mEvents = mission.update(dt, flight, ground);

    if (events.touchdown) {
      const report = mission.reportTouchdown(flight, events.tooFast);
      if (report.landed) {
        audio.touchdown();
        hud.flashMessage(`Mendarat! Kualitas ${report.quality}/100`);
      } else if (report.crashed) {
        flight.crashed = true;
      } else if (report.earlyLanding) {
        hud.flashMessage('Ring belum semua dilewati — lepas landas lagi!');
      } else if (report.bounced) {
        hud.flashMessage('Pendaratan darurat di luar runway — hati-hati!');
      } else if (report.touchdown) {
        audio.touchdown();
      }
    }
    if (mEvents.ring) {
      audio.ringChime();
      hud.flashMessage(`Ring ${mEvents.ring} dilewati! +${1000}`);
      hud.setGoal(mission.goalText());
    }
    if (mEvents.tookOff) hud.setGoal(mission.goalText());
    if (events.stalled && elapsed - stallBeepAt > 1.2) {
      stallBeepAt = elapsed;
      audio.stallWarning();
    }
    if (mEvents.crashed || mEvents.ditched || mEvents.fuelOut) {
      flight.crashed = mEvents.crashed || mEvents.ditched;
      endFlight();
    } else if (mission.phase === 'done') {
      endFlight();
    }

    audio.update(flight.throttle, Math.min(1, flight.speed / CONFIG.maxSpeed), flight.grounded);
  }

  // Next-ring beacon: pulse the target ring so the pilot can find it.
  const target = mission.ringTarget;
  worldParts.rings.forEach((ring, i) => {
    const active = phase === 'flying' && target && i === mission.nextRing;
    const s = active ? 1 + Math.sin(elapsed * 5) * 0.1 : 1;
    ring.scale.setScalar(s);
    ring.visible = mission.mission.ringCount === 0 ? false : i < mission.mission.ringCount || mission.ringsHit >= mission.mission.ringCount;
    ring.children[0].material.color.setHex(active ? 0xffd23e : 0xff8c1a);
  });

  // Spin the prop with throttle and airspeed.
  propSpin = dt * (4 + flight.throttle * 40 + flight.speed * 0.25);
  flight.applyToMesh(planeMesh, propSpin);
  updateCamera(dt);

  // HUD instruments (feet, knots, degrees — what pilots read).
  const altFt = Math.max(0, (flight.position.y - CONFIG.seaLevel) * 3.28084);
  const spdKt = flight.speed * 1.94384;
  hud.update({
    headingDeg: flight.headingDeg,
    altFt,
    spdKt,
    vsFpm: flight.verticalSpeed * 196.85,
    pitchRad: flight.pitch,
    bankRad: flight.bank,
    fuel: flight.fuel,
    throttle: flight.throttle,
    score: mission.score,
    elapsed: mission.elapsed,
    warning:
      flight.fuel <= 0
        ? 'BAHAN BAKAR HABIS'
        : flight.fuel < 25
          ? 'BAHAN BAKAR RENDAH'
          : flight.speed < CONFIG.minSpeed + 3 && !flight.grounded
            ? 'STALL — TAMBAH GAS'
            : '',
  });

  renderer.render(scene, camera);
  if (firstFrame) {
    firstFrame = false;
    window.__gameReady = true;
  }
}

// Start screen state, then an optional staged screenshot pose.
flight.resetToRunway();
hud.showStart();
hud.setMission(mission.mission, 'Pilih misi untuk mulai terbang');
const shot = shotFromUrl();
if (shot) {
  const game = { flight, mission, hud, cameraRig, setPhase };
  applyShotStaging(shot, game);
  // Let the staged pose settle for a few frames before the capture.
  setTimeout(() => {
    window.__shotReady = true;
  }, 2600);
}
requestAnimationFrame(frame);
