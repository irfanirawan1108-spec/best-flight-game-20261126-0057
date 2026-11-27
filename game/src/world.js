// world.js — the archipelago: terrain, sea, sky, runway, rings and dressing.
// One clear job: build every static thing the plane flies over, and answer
// terrainHeight(x, z) with the exact same maths the mesh was displaced with.

import * as THREE from 'three';
import { CONFIG, ISLANDS, RING_COURSE } from './config.js';
import { fbm2, mulberry32 } from './noise.js';

const NOISE_SEED = 1337;

// How steep the ground is at (x, z): rise over 6 m, 0 on flat land.
export function terrainSlope(x, z) {
  const h = terrainHeight(x, z);
  const hx = terrainHeight(x + 6, z) - h;
  const hz = terrainHeight(x, z + 6) - h;
  return Math.hypot(hx, hz) / 6;
}

// Distance from (x, z) to the runway rectangle, in metres (0 when inside).
export function runwayDistance(x, z) {
  const r = CONFIG.runway;
  const dx = Math.abs(x - r.centerX) - r.length / 2;
  const dz = Math.abs(z - r.centerZ) - r.width / 2;
  const ox = Math.max(dx, 0);
  const oz = Math.max(dz, 0);
  return Math.hypot(ox, oz) + Math.min(Math.max(dx, dz), 0);
}

export function onRunway(x, z, margin = 0) {
  const r = CONFIG.runway;
  return (
    Math.abs(x - r.centerX) <= r.length / 2 + margin &&
    Math.abs(z - r.centerZ) <= r.width / 2 + margin
  );
}

// Analytic terrain height. Islands are gaussian bumps with fbm detail;
// the runway shelf is flattened to the runway elevation.
export function terrainHeight(x, z) {
  let h = -26; // seabed
  for (const isle of ISLANDS) {
    const d = Math.hypot(x - isle.x, z - isle.z) / isle.radius;
    if (d >= 1.6) continue;
    const fall = Math.exp(-d * d * 2.2);
    const detail = 0.55 + 0.45 * fbm2(x * 0.0016 + 7.3, z * 0.0016 - 2.1, NOISE_SEED, 4);
    h += (isle.peak + 26) * fall * detail;
  }
  // Flatten a shelf for the runway on the main island.
  const rd = runwayDistance(x, z);
  if (rd < 260) {
    const t = Math.max(0, 1 - rd / 260);
    const blend = t * t * (3 - 2 * t);
    h = h + (CONFIG.runway.elevation - h) * blend;
  }
  return h;
}

function terrainColor(height, slope) {
  const sand = new THREE.Color(0xe8d29a);
  const grass = new THREE.Color(0x5da24a);
  const jungle = new THREE.Color(0x2f7a3d);
  const rock = new THREE.Color(0x8a7f74);
  const c = new THREE.Color();
  if (height < 4) c.copy(sand);
  else if (height < 55) c.copy(grass).lerp(jungle, Math.min(1, (height - 12) / 43));
  else if (height < 110) c.copy(jungle).lerp(rock, (height - 55) / 55);
  else c.copy(rock);
  if (slope > 0.55) c.lerp(rock, 0.6);
  // Slight noise variation so the ground is not flat-coloured.
  const v = 0.92 + 0.16 * fbm2(height * 0.37, slope * 91.7, 55, 2);
  c.multiplyScalar(v);
  return c;
}

function buildTerrain(scene) {
  const size = CONFIG.worldSize;
  const segments = 200;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    const hx = terrainHeight(x + 6, z) - h;
    const hz = terrainHeight(x, z + 6) - h;
    const slope = Math.hypot(hx, hz) / 6;
    const c = terrainColor(h, slope);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'terrain';
  scene.add(mesh);
}

function buildOcean(scene) {
  const geo = new THREE.PlaneGeometry(CONFIG.worldSize * 2.4, CONFIG.worldSize * 2.4, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshPhongMaterial({
    color: 0x1d7fb8,
    shininess: 140,
    specular: 0x99ccff,
    transparent: true,
    opacity: 0.94,
  });
  const sea = new THREE.Mesh(geo, mat);
  sea.position.y = CONFIG.seaLevel;
  sea.name = 'ocean';
  scene.add(sea);
}

function buildSky(scene) {
  scene.background = new THREE.Color(0x8ec9ee);
  scene.fog = new THREE.Fog(0xa8d4f0, 900, 5200);
  const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x3d7a4a, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d0, 1.6);
  sun.position.set(1800, 2400, 900);
  scene.add(sun);
  // Painted sun disc + halo so the sky reads in screenshots.
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(90, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff6c8, fog: false })
  );
  disc.position.set(2400, 1500, -2600);
  disc.lookAt(0, 200, 0);
  scene.add(disc);
}

function buildClouds(scene, rng) {
  // Unlit white puffs: lit Lambert clouds rendered muddy grey in screenshots.
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 });
  const clouds = new THREE.Group();
  clouds.name = 'clouds';
  for (let i = 0; i < 16; i++) {
    const cluster = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 3);
    for (let p = 0; p < puffs; p++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(26 + rng() * 30, 10, 8), mat);
      s.position.set((p - puffs / 2) * 42 + rng() * 14, rng() * 10, rng() * 26 - 13);
      s.scale.y = 0.45;
      cluster.add(s);
    }
    const ang = rng() * Math.PI * 2;
    const rad = 900 + rng() * 2200;
    cluster.position.set(Math.cos(ang) * rad, 420 + rng() * 260, Math.sin(ang) * rad);
    clouds.add(cluster);
  }
  scene.add(clouds);
  return clouds;
}

function buildRunway(scene) {
  const r = CONFIG.runway;
  const group = new THREE.Group();
  group.name = 'runway';
  const y = r.elevation + 0.4;
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(r.length, 1.2, r.width),
    new THREE.MeshLambertMaterial({ color: 0x3a3f45 })
  );
  strip.position.set(r.centerX, y, r.centerZ);
  group.add(strip);
  // Centre dashes.
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (let d = -r.length / 2 + 30; d < r.length / 2 - 20; d += 46) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(22, 0.3, 2.2), dashMat);
    dash.position.set(r.centerX + d, y + 0.8, r.centerZ);
    group.add(dash);
  }
  // Threshold bars at both ends.
  for (const end of [-1, 1]) {
    for (let b = -2; b <= 2; b++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(16, 0.3, 2.4), dashMat);
      bar.position.set(r.centerX + end * (r.length / 2 - 18), y + 0.8, r.centerZ + b * 5);
      group.add(bar);
    }
  }
  // Edge lights.
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffe27a });
  for (let d = -r.length / 2 + 12; d <= r.length / 2 - 12; d += 44) {
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), lightMat);
      lamp.position.set(r.centerX + d, y + 1.1, r.centerZ + side * (r.width / 2 + 2));
      group.add(lamp);
    }
  }
  scene.add(group);
  return group;
}

function buildWindsock(scene) {
  const r = CONFIG.runway;
  const group = new THREE.Group();
  group.name = 'windsock';
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.7, 14, 8),
    new THREE.MeshLambertMaterial({ color: 0xd8d8d8 })
  );
  pole.position.y = 7;
  group.add(pole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(2.2, 9, 10, 1, true),
    new THREE.MeshLambertMaterial({ color: 0xff7a1a, side: THREE.DoubleSide })
  );
  sock.rotation.z = Math.PI / 2;
  sock.position.set(5, 13.4, 0);
  group.add(sock);
  group.position.set(r.centerX - r.length / 2 - 26, r.elevation, r.centerZ - r.width / 2 - 18);
  scene.add(group);
  return sock;
}

function buildRings(scene) {
  const group = new THREE.Group();
  group.name = 'rings';
  const mat = new THREE.MeshBasicMaterial({ color: 0xff8c1a });
  const inner = new THREE.MeshBasicMaterial({ color: 0xffd23e });
  const rings = [];
  RING_COURSE.forEach(([x, y, z], i) => {
    const ring = new THREE.Group();
    const torus = new THREE.Mesh(new THREE.TorusGeometry(26, 2.4, 10, 40), mat);
    ring.add(torus);
    const hub = new THREE.Mesh(new THREE.TorusGeometry(26, 0.9, 8, 40), inner);
    ring.add(hub);
    // Facing the incoming flight direction (roughly along the course).
    const next = RING_COURSE[(i + 1) % RING_COURSE.length];
    ring.lookAt(next[0], next[1], next[2]);
    ring.position.set(x, y, z);
    ring.userData.index = i;
    group.add(ring);
    rings.push(ring);
  });
  scene.add(group);
  return rings;
}

function buildPalms(scene, rng) {
  const group = new THREE.Group();
  group.name = 'palms';
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x8a6b46 });
  const leafMat = new THREE.MeshLambertMaterial({ color: 0x2e8b47 });
  let placed = 0;
  let tries = 0;
  while (placed < 70 && tries < 900) {
    tries++;
    const x = (rng() * 2 - 1) * 2600;
    const z = (rng() * 2 - 1) * 2600;
    const h = terrainHeight(x, z);
    if (h < 3 || h > 42) continue;
    if (onRunway(x, z, 60)) continue;
    const palm = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 13, 7), trunkMat);
    trunk.position.y = 6.5;
    trunk.rotation.z = (rng() - 0.5) * 0.22;
    palm.add(trunk);
    for (let f = 0; f < 5; f++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(2.4, 9, 5), leafMat);
      const a = (f / 5) * Math.PI * 2;
      leaf.position.set(Math.cos(a) * 3.4, 14.5, Math.sin(a) * 3.4);
      leaf.rotation.z = Math.cos(a) * 1.1;
      leaf.rotation.x = -Math.sin(a) * 1.1;
      palm.add(leaf);
    }
    palm.position.set(x, h - 0.4, z);
    palm.rotation.y = rng() * Math.PI * 2;
    const s = 0.8 + rng() * 0.7;
    palm.scale.setScalar(s);
    group.add(palm);
    placed++;
  }
  scene.add(group);
}

function buildHuts(scene) {
  const r = CONFIG.runway;
  const group = new THREE.Group();
  group.name = 'huts';
  const wallMat = new THREE.MeshLambertMaterial({ color: 0xf2e3c2 });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0xb5502e });
  const spots = [
    [r.centerX - 60, r.centerZ + 70],
    [r.centerX + 10, r.centerZ + 84],
    [r.centerX + 90, r.centerZ + 66],
    [r.centerX - 140, r.centerZ + 58],
  ];
  for (const [x, z] of spots) {
    const hut = new THREE.Group();
    const walls = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 10), wallMat);
    walls.position.y = 3.5;
    hut.add(walls);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(9.5, 5.5, 4), roofMat);
    roof.position.y = 9.7;
    roof.rotation.y = Math.PI / 4;
    hut.add(roof);
    hut.position.set(x, terrainHeight(x, z) - 0.3, z);
    group.add(hut);
  }
  scene.add(group);
}

function buildBuoys(scene, rng) {
  const group = new THREE.Group();
  group.name = 'buoys';
  const mat = new THREE.MeshLambertMaterial({ color: 0xff5a1f });
  for (let i = 0; i < 10; i++) {
    const buoy = new THREE.Mesh(new THREE.ConeGeometry(3, 6, 8), mat);
    const a = rng() * Math.PI * 2;
    const rad = 500 + rng() * 1500;
    buoy.position.set(Math.cos(a) * rad, 1.5, Math.sin(a) * rad);
    buoy.userData.phase = rng() * Math.PI * 2;
    group.add(buoy);
  }
  scene.add(group);
  return group;
}

// Build the whole world and hand back the animated bits.
export function buildWorld(scene) {
  const rng = mulberry32(20261126);
  buildTerrain(scene);
  buildOcean(scene);
  buildSky(scene);
  const clouds = buildClouds(scene, rng);
  buildRunway(scene);
  const windsock = buildWindsock(scene);
  const rings = buildRings(scene);
  buildPalms(scene, rng);
  buildHuts(scene);
  const buoys = buildBuoys(scene, rng);
  return { clouds, windsock, rings, buoys };
}

// Gentle ambient motion: clouds drift, buoys bob, windsock swings.
export function animateWorld(parts, t, dt) {
  parts.clouds.children.forEach((c, i) => {
    c.position.x += dt * (2 + (i % 3));
    if (c.position.x > 3200) c.position.x = -3200;
  });
  parts.buoys.children.forEach((b) => {
    b.position.y = 1.5 + Math.sin(t * 1.3 + b.userData.phase) * 0.5;
    b.rotation.z = Math.sin(t * 0.9 + b.userData.phase) * 0.12;
  });
  parts.windsock.rotation.y = Math.sin(t * 0.4) * 0.35 + 0.4;
}
