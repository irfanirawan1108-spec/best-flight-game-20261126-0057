// plane.js — the "Elang Laut" seaplane: its mesh and its arcade flight model.
// One clear job: how the aircraft looks, and how it moves through the air.

import * as THREE from 'three';
import { CONFIG } from './config.js';

// Build a low-poly twin-float seaplane from primitives. Nose points -Z
// (three.js forward), wings span X, tail at +Z.
export function buildPlaneMesh() {
  const plane = new THREE.Group();
  plane.name = 'elang-laut';

  const teal = new THREE.MeshLambertMaterial({ color: 0x0f7d8c });
  const white = new THREE.MeshLambertMaterial({ color: 0xf4f1e6 });
  const orange = new THREE.MeshLambertMaterial({ color: 0xff7a1a });
  const glass = new THREE.MeshPhongMaterial({ color: 0x16324a, shininess: 160, specular: 0xbfe6ff });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2b2f33 });

  // Fuselage: nose cone + body + tapered tail.
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.85, 5.4, 12), white);
  body.rotation.x = Math.PI / 2;
  body.position.z = 0.4;
  plane.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.2, 12), teal);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -3.4;
  plane.add(nose);
  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.6, 12), teal);
  tailCone.rotation.x = Math.PI / 2;
  tailCone.position.z = 4.4;
  plane.add(tailCone);

  // Belly stripe.
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.17, 1.17, 2.6, 12, 1, true, 0, Math.PI), orange);
  stripe.rotation.x = Math.PI / 2;
  stripe.rotation.y = Math.PI;
  stripe.position.set(0, -0.18, 0.6);
  plane.add(stripe);

  // Canopy.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 10), glass);
  canopy.scale.set(0.85, 0.62, 1.5);
  canopy.position.set(0, 0.95, -0.9);
  plane.add(canopy);

  // Main wing (slight dihedral via two panels) and struts.
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 1.9), teal);
    wing.position.set(side * 3.4, 0.55, -0.4);
    wing.rotation.z = side * 0.07;
    plane.add(wing);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 1.9), orange);
    tip.position.set(side * 6.1, 0.78, -0.4);
    plane.add(tip);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.4, 6), dark);
    strut.position.set(side * 2.2, -0.5, -0.4);
    strut.rotation.z = side * 0.5;
    plane.add(strut);
  }

  // Tailplane + fin.
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.18, 1.2), white);
  tailplane.position.set(0, 0.35, 4.9);
  plane.add(tailplane);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.1, 1.5), orange);
  fin.position.set(0, 1.15, 4.9);
  plane.add(fin);

  // Propeller (spins) + spinner.
  const prop = new THREE.Group();
  prop.name = 'propeller';
  for (const a of [0, Math.PI / 2]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 4.6, 0.12), dark);
    blade.rotation.z = a;
    prop.add(blade);
  }
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.1, 10), orange);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.z = -0.4;
  prop.add(spinner);
  prop.position.z = -4.7;
  plane.add(prop);

  // Twin floats (it is a seaplane) with steps.
  for (const side of [-1, 1]) {
    const float = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 4.6, 10), white);
    float.rotation.x = Math.PI / 2;
    float.position.set(side * 1.9, -1.75, -0.2);
    plane.add(float);
    const floatTip = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.2, 10), teal);
    floatTip.rotation.x = -Math.PI / 2;
    floatTip.position.set(side * 1.9, -1.75, -3.0);
    plane.add(floatTip);
  }

  plane.traverse((o) => {
    if (o.isMesh) o.castShadow = false;
  });
  return plane;
}

export class FlightState {
  constructor() {
    this.resetToRunway();
  }

  resetToRunway() {
    const r = CONFIG.runway;
    this.position = new THREE.Vector3(r.centerX - r.length / 2 + 40, r.elevation + 1.5, r.centerZ);
    this.heading = -Math.PI / 2; // facing +X down the runway (east)
    this.pitch = 0;
    this.bank = 0;
    this.speed = 0;
    this.throttle = 0;
    this.fuel = 100;
    this.verticalSpeed = 0;
    this.grounded = true;
    this.crashed = false;
    this.landed = false;
  }

  // Place the plane mid-air (used by screenshots and mission starts).
  // headingDeg is a compass heading: 90 = east, 180 = south.
  placeInAir(x, y, z, headingDeg, speed) {
    this.position.set(x, y, z);
    this.heading = (-headingDeg * Math.PI) / 180;
    this.pitch = 0;
    this.bank = 0;
    this.speed = speed;
    this.throttle = 0.72;
    this.grounded = false;
    this.crashed = false;
    this.landed = false;
  }

  get headingDeg() {
    let d = ((-this.heading * 180) / Math.PI) % 360;
    if (d < 0) d += 360;
    return d;
  }

  // One physics step. `ctl` is { pitch, roll, throttleDelta, brake } in [-1, 1].
  // Returns events: { stalled, touchdown, tooFast } for the game to react to.
  step(dt, ctl, groundHeight) {
    const events = { stalled: false, touchdown: false, tooFast: false };
    if (this.crashed || this.landed) return events;

    // Throttle.
    this.throttle = Math.min(1, Math.max(0, this.throttle + ctl.throttleDelta * dt * 0.55));
    if (this.fuel <= 0) this.throttle = 0;

    // Fuel burn scales with throttle.
    const burn = CONFIG.fuelBurnCruise + (CONFIG.fuelBurn - CONFIG.fuelBurnCruise) * this.throttle;
    this.fuel = Math.max(0, this.fuel - burn * dt * (this.throttle > 0.05 ? 1 : 0.15));

    // Attitude follows the stick with smoothing.
    const targetBank = ctl.roll * (CONFIG.maxBankDeg * Math.PI) / 180;
    const targetPitch = -ctl.pitch * (CONFIG.maxPitchDeg * Math.PI) / 180;
    this.bank += (targetBank - this.bank) * Math.min(1, CONFIG.rollRate * dt);
    this.pitch += (targetPitch - this.pitch) * Math.min(1, CONFIG.pitchRate * dt);

    // Speed chases the throttle's target, faster when diving.
    const diveBonus = Math.max(0, -Math.sin(this.pitch)) * 14;
    const targetSpeed = CONFIG.minSpeed + this.throttle * (CONFIG.maxSpeed - CONFIG.minSpeed) + diveBonus;
    this.speed += (targetSpeed - this.speed) * Math.min(1, (CONFIG.accelRate / 40) * dt * 4);

    // Turn rate grows with bank and speed.
    const turn = -Math.sin(this.bank) * CONFIG.turnRate * Math.min(1, this.speed / CONFIG.cruiseSpeed);
    this.heading += turn * dt;

    // Lift: enough speed and the wing holds the pitch; too slow and it sinks.
    const stalled = this.speed < CONFIG.minSpeed + 3 && !this.grounded;
    if (stalled) events.stalled = true;
    const climbRate = stalled
      ? -5
      : Math.sin(this.pitch) * this.speed * 0.9 + (this.throttle > 0.85 ? 1.5 : 0);
    this.verticalSpeed = climbRate;

    const forward = new THREE.Vector3(-Math.sin(this.heading), 0, -Math.cos(this.heading));
    this.position.addScaledVector(forward, this.speed * Math.cos(this.pitch) * dt);
    this.position.y += climbRate * dt;

    // Ground contact.
    const clearance = this.position.y - groundHeight;
    if (clearance <= 2.0) {
      this.position.y = groundHeight + 2.0;
      if (!this.grounded) {
        events.touchdown = true;
        if (Math.abs(this.verticalSpeed) > 6.5 || Math.abs(this.bank) > 0.35 || this.speed > 58) {
          events.tooFast = true; // hard arrival — the game decides crash vs bounce
        }
      }
      this.grounded = true;
      this.speed = Math.max(0, this.speed - 26 * dt);
      if (ctl.brake) this.speed = Math.max(0, this.speed - 30 * dt);
      if (this.speed < 1.5) this.speed = 0;
      // On the ground the wing cannot hold a bank, but once fast enough the
      // pilot may rotate the nose for take-off.
      this.bank *= 0.8;
      if (this.speed < 30) this.pitch *= 0.8;
    } else {
      this.grounded = false;
    }
    return events;
  }

  // Apply the state to the visible mesh.
  applyToMesh(mesh, propSpin) {
    mesh.position.copy(this.position);
    mesh.rotation.set(0, 0, 0);
    mesh.rotateY(this.heading);
    mesh.rotateX(this.pitch);
    mesh.rotateZ(this.bank);
    const prop = mesh.getObjectByName('propeller');
    if (prop) prop.rotation.z += propSpin;
  }
}
