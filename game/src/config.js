// config.js — tuning and world constants for Nusantara Skies.
// One clear job: every number the rest of the game shares lives here.

export const CONFIG = {
  // World
  worldSize: 6000, // metres across the playable sea
  seaLevel: 0,
  gravity: 9.81,

  // Flight model (arcade, forgiving)
  minSpeed: 24, // m/s — below this the wing stops flying
  maxSpeed: 82, // m/s at full throttle, level flight
  cruiseSpeed: 46,
  accelRate: 9, // m/s^2 towards target speed
  maxBankDeg: 52,
  maxPitchDeg: 26,
  turnRate: 0.55, // rad/s at full bank and cruise speed
  pitchRate: 0.9, // rad/s
  rollRate: 2.4, // rad/s towards target bank
  fuelBurn: 0.55, // % per second at full throttle
  fuelBurnCruise: 0.22, // % per second at cruise throttle

  // Scoring
  ringPoints: 1000,
  landingBasePoints: 2000,
  timeBonusPerSecond: 15,

  // Runway (main island, flattened shelf)
  runway: {
    centerX: 350,
    centerZ: -480,
    headingDeg: 90, // runway runs east-west
    length: 460,
    width: 30,
    elevation: 24,
  },

  // Camera
  chaseDistance: 26,
  chaseHeight: 7,
  fovBase: 62,
  fovKick: 10,
};

// The three sorties the player can fly.
export const MISSIONS = [
  {
    id: 'ring-run',
    name: 'Ring Run Kepulauan',
    short: 'Ring Run',
    blurb: 'Terbang melewati 6 ring oranye di atas kepulauan. Tanpa batas bahan bakar — kejar waktu terbaik.',
    fuelLimit: false,
    ringCount: 6,
    needsLanding: false,
  },
  {
    id: 'island-landing',
    name: 'Pendaratan Pulau',
    short: 'Pendaratan',
    blurb: 'Lepas landas dari landasan Pulau Elang, putar satu sirkuit, lalu mendarat halus kembali di runway.',
    fuelLimit: false,
    ringCount: 0,
    needsLanding: true,
  },
  {
    id: 'courier',
    name: 'Kurir Kepulauan',
    short: 'Kurir',
    blurb: 'Antar paket: lewati 4 ring, lalu mendarat di runway sebelum bahan bakar habis. Sisa bahan bakar jadi bonus.',
    fuelLimit: true,
    ringCount: 4,
    needsLanding: true,
  },
];

// Ring course: [x, altitude, z] — a loop around the main island and neighbours.
export const RING_COURSE = [
  [620, 150, -60],
  [1150, 190, 620],
  [350, 230, 1450],
  [-750, 200, 1050],
  [-1350, 170, -150],
  [-650, 140, -1150],
];

export const ISLANDS = [
  { x: 0, z: 0, radius: 1450, peak: 190 }, // Pulau Elang (main, runway)
  { x: -1750, z: 950, radius: 720, peak: 120 },
  { x: 1550, z: 1250, radius: 620, peak: 95 },
  { x: 1850, z: -1350, radius: 520, peak: 80 },
  { x: -1500, z: -1600, radius: 470, peak: 70 },
  { x: 300, z: 2100, radius: 380, peak: 55 },
];
