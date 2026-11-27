// shots.js — deterministic staging for the entry screenshots.
// One clear job: read ?shot=start|play|end and put the game in a
// photogenic, repeatable state, then raise window.__shotReady.

import { CONFIG, RING_COURSE } from './config.js';

export function shotFromUrl() {
  const q = new URLSearchParams(window.location.search);
  return q.get('shot') || '';
}

export function applyShotStaging(shot, game) {
  // game: { flight, mission, hud, cameraRig, setPhase } — see main.js.
  if (shot === 'start') {
    game.flight.resetToRunway();
    game.mission.resetToMenu();
    game.hud.showStart();
    // Slide the title card to the right so the parked plane reads on the left.
    document.getElementById('overlay-start').style.justifyContent = 'flex-end';
    document.getElementById('overlay-start').style.paddingRight = '48px';
    // Parked on the runway, camera low and to the side for a cover shot.
    game.cameraRig.mode = 'parked';
    game.setPhase('menu');
  } else if (shot === 'play') {
    game.mission.start('ring-run');
    game.hud.hideStart();
    game.hud.hideEnd();
    // Mid-course, banking through the second ring, throttle up, HUD lit.
    const ring = RING_COURSE[1];
    game.flight.placeInAir(ring[0] - 260, ring[1] + 26, ring[2] + 190, 54, 58);
    game.flight.bank = -0.42;
    game.flight.pitch = 0.06;
    game.mission.ringsHit = 1;
    game.mission.nextRing = 1;
    game.mission.score = 1000;
    game.mission.elapsed = 47;
    game.mission.tookOff = true;
    game.cameraRig.mode = 'chase';
    game.setPhase('flying');
    game.hud.setMission(game.mission.mission, game.mission.goalText());
    game.hud.flashMessage('Ring 2/6 — jaga kecepatan!', 30);
  } else if (shot === 'end') {
    game.mission.start('island-landing');
    game.hud.hideStart();
    game.hud.hideEnd();
    // Just touched down on the runway: wheels on the strip, flaps of joy.
    const r = CONFIG.runway;
    game.flight.resetToRunway();
    game.flight.position.set(r.centerX + 60, r.elevation + 1.5, r.centerZ);
    game.flight.heading = -Math.PI / 2;
    game.flight.speed = 12;
    game.flight.throttle = 0.1;
    game.flight.grounded = true;
    game.mission.tookOff = true;
    game.mission.score = 4850;
    game.mission.elapsed = 96;
    game.mission.phase = 'done';
    game.mission.result = {
      kind: 'complete',
      detail: 'Mendarat dengan mulus di runway Pulau Elang!',
      score: 4850,
      time: 96,
      rings: 0,
    };
    game.cameraRig.mode = 'parked';
    game.setPhase('done');
    game.hud.setMission(game.mission.mission, game.mission.goalText());
    // Slide the result card to the right so the landed plane reads on the left.
    document.getElementById('overlay-end').style.justifyContent = 'flex-end';
    document.getElementById('overlay-end').style.paddingRight = '48px';
    game.hud.showEnd(
      'MISI SELESAI',
      'Mendarat dengan mulus di runway Pulau Elang!',
      `<div>Skor <b>4.850</b> · Waktu 01:36 · Kualitas mendarat 92/100</div>`
    );
  }
  // The screenshot harness waits for this flag; main.js raises it once the
  // staged pose has had a few frames to settle.
}
