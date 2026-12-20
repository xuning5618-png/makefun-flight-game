// SKYLANCE: Aurora Squadron — static game data.
// Everything here is declarative: stage palettes, enemy archetypes, wave
// scripts, boss definitions and the between-stage upgrade pool. The engine
// reads this file; nothing in here touches the DOM or the canvas.
'use strict';
var SKY = window.SKY || (window.SKY = {});

SKY.W = 1280;
SKY.H = 800;

// ---------------------------------------------------------------- stages
// Each stage re-skins the sky (gradient stops, cloud tint, ridge colour,
// aurora strength) and raises enemy durability / bullet speed multipliers.
SKY.STAGES = [
  {
    id: 0, name: 'STAGE 1', title: 'Dawn Coast', sub: 'First light over the strait',
    sky: ['#1b2a5e', '#3a4a8f', '#b4658f', '#f2a65a'],
    cloud: 'rgba(255,214,190,', ridge: '#232a52', ridgeFar: '#39406e',
    star: 0.55, aurora: 0.0, sun: { x: 1010, y: 150, r: 62, c: '#ffd9a0' },
    hpMul: 1.0, bulletMul: 1.0, boss: 'warden'
  },
  {
    id: 1, name: 'STAGE 2', title: 'Storm Stratosphere', sub: 'Ride the jet stream, mind the flak',
    sky: ['#0c1430', '#1d2c5c', '#2e4a7a', '#5d7fa8'],
    cloud: 'rgba(190,214,245,', ridge: '#141d3d', ridgeFar: '#24335e',
    star: 0.85, aurora: 0.25, sun: { x: 240, y: 120, r: 40, c: '#cfe4ff' },
    hpMul: 1.45, bulletMul: 1.14, boss: 'tempest'
  },
  {
    id: 2, name: 'STAGE 3', title: 'Aurora Core', sub: 'The sky itself is the fortress',
    sky: ['#05081f', '#101b45', '#173a5e', '#1d6a6a'],
    cloud: 'rgba(170,240,220,', ridge: '#0a1230', ridgeFar: '#16264d',
    star: 1.0, aurora: 1.0, sun: { x: 640, y: 105, r: 34, c: '#b8ffe9' },
    hpMul: 1.9, bulletMul: 1.28, boss: 'sovereign'
  }
];

// ---------------------------------------------------------------- enemies
// Five archetypes, each with its own silhouette, movement brain and gun.
//   weaver  — sine-wave drifter, single aimed shot
//   lancer  — hovers, telegraphs, then dives at the player
//   bulwark — slow armoured tank, radial burst
//   ember   — kamikaze drone that homes in and detonates
//   ace     — elite: strafes across the top, fires 3-way spreads
SKY.ENEMIES = {
  weaver:  { hp: 3,  r: 21, speed: 96,  score: 100, fireEvery: 2.6, color: '#ff7a59', dark: '#8f2f1d', drop: 0.10 },
  lancer:  { hp: 4,  r: 20, speed: 78,  score: 150, fireEvery: 0,   color: '#ffb84d', dark: '#8a5410', drop: 0.12 },
  bulwark: { hp: 26, r: 42, speed: 34,  score: 500, fireEvery: 3.4, color: '#b06ee8', dark: '#4c2478', drop: 0.65 },
  ember:   { hp: 2,  r: 15, speed: 120, score: 80,  fireEvery: 0,   color: '#ff4d6d', dark: '#7c1230', drop: 0.06 },
  ace:     { hp: 18, r: 27, speed: 150, score: 800, fireEvery: 1.9, color: '#4dd8ff', dark: '#14506e', drop: 1.0 }
};

// ---------------------------------------------------------------- bosses
// Every boss fights in two phases; crossing half health triggers the
// phase-2 pattern swap (announced on screen, faster, denser).
SKY.BOSSES = {
  warden: {
    name: 'COASTAL WARDEN', title: 'Guardian of the Dawn Strait',
    hp: 340, r: 86, color: '#ff8a5c', dark: '#6e2a16', accent: '#ffd9a0',
    phase1: 'fan', phase2: 'fanSpiral', score: 8000
  },
  tempest: {
    name: 'TEMPEST DREADNOUGHT', title: 'Flagship of the Jet Stream',
    hp: 520, r: 96, color: '#7a9bff', dark: '#24356e', accent: '#cfe4ff',
    phase1: 'spiral', phase2: 'spiralRain', score: 14000
  },
  sovereign: {
    name: 'AURORA SOVEREIGN', title: 'Heart of the Northern Sky',
    hp: 760, r: 104, color: '#4dffc3', dark: '#0d4d3a', accent: '#eafff6',
    phase1: 'rings', phase2: 'ringsCross', score: 24000
  }
};

// ---------------------------------------------------------------- waves
// Wave script per stage: [timeSeconds, archetype, count, formation]
// formations: 'line' | 'vee' | 'arc' | 'sides' | 'column' | 'pair'
SKY.WAVES = [
  [ // Stage 1 — gentle onboarding, one new idea at a time
    [1.0, 'weaver', 5, 'vee'], [5.0, 'weaver', 6, 'line'],
    [9.5, 'lancer', 3, 'line'], [14.0, 'weaver', 7, 'arc'],
    [18.5, 'ember', 4, 'sides'], [22.5, 'bulwark', 1, 'column'],
    [24.0, 'weaver', 5, 'vee'], [28.5, 'lancer', 4, 'sides'],
    [33.0, 'ember', 6, 'arc'], [37.0, 'weaver', 8, 'line'],
    [41.5, 'bulwark', 1, 'column'], [43.0, 'lancer', 4, 'vee'],
    [47.5, 'ace', 1, 'column'], [49.0, 'weaver', 6, 'arc'],
    [54.0, 'ember', 8, 'sides'], [58.0, 'lancer', 5, 'line'],
    [62.5, 'weaver', 9, 'vee'], [67.0, 'bulwark', 2, 'pair']
  ],
  [ // Stage 2 — mixed squadrons, denser crossfire
    [1.0, 'lancer', 5, 'vee'], [5.5, 'weaver', 8, 'arc'],
    [10.0, 'ember', 6, 'sides'], [14.5, 'bulwark', 1, 'column'],
    [16.0, 'lancer', 5, 'line'], [20.5, 'ace', 1, 'column'],
    [22.0, 'weaver', 7, 'vee'], [26.5, 'ember', 8, 'arc'],
    [31.0, 'lancer', 6, 'sides'], [35.5, 'bulwark', 2, 'pair'],
    [37.5, 'weaver', 9, 'line'], [42.0, 'ace', 1, 'column'],
    [43.5, 'ember', 6, 'vee'], [48.0, 'lancer', 7, 'arc'],
    [52.5, 'weaver', 10, 'sides'], [57.0, 'bulwark', 2, 'pair'],
    [59.0, 'ember', 9, 'line'], [63.5, 'ace', 2, 'pair'],
    [68.0, 'weaver', 8, 'vee']
  ],
  [ // Stage 3 — everything, all at once, faster
    [1.0, 'ember', 8, 'arc'], [5.0, 'ace', 1, 'column'],
    [6.5, 'weaver', 9, 'vee'], [11.0, 'lancer', 7, 'sides'],
    [15.5, 'bulwark', 2, 'pair'], [17.5, 'ember', 8, 'line'],
    [22.0, 'ace', 2, 'pair'], [23.5, 'weaver', 10, 'arc'],
    [28.0, 'lancer', 8, 'vee'], [32.5, 'bulwark', 2, 'pair'],
    [34.5, 'ember', 10, 'sides'], [39.0, 'weaver', 11, 'line'],
    [43.5, 'ace', 2, 'pair'], [45.0, 'lancer', 7, 'arc'],
    [49.5, 'bulwark', 3, 'line'], [52.0, 'ember', 10, 'vee'],
    [56.5, 'weaver', 12, 'sides'], [61.0, 'ace', 3, 'line'],
    [65.0, 'lancer', 9, 'arc']
  ]
];
SKY.BOSS_AT = [74, 76, 72]; // seconds into the stage when the boss arrives

// ---------------------------------------------------------------- pickups
SKY.PICKUPS = {
  power:  { glyph: 'P', color: '#ffd94d', label: 'WEAPON UP' },
  shield: { glyph: 'S', color: '#4dd8ff', label: 'AEGIS SHIELD' },
  wing:   { glyph: 'W', color: '#8aff6e', label: 'WINGMAN' },
  bomb:   { glyph: 'B', color: '#ff7ad9', label: '+1 NOVA BOMB' },
  life:   { glyph: '+', color: '#ff6e7a', label: 'EXTRA LIFE' }
};

// ------------------------------------------------------- upgrade draft pool
// Offered three-at-a-time between stages; every pick is permanent for the run.
SKY.UPGRADES = [
  { id: 'cannon',  icon: '◆', name: 'Overcharged Cannons', desc: '+25% bullet damage',        apply: 'dmg' },
  { id: 'rapid',   icon: '≫', name: 'Rapid Cycler',        desc: '+18% fire rate',            apply: 'rate' },
  { id: 'thruster',icon: '➤', name: 'Ion Thrusters',       desc: '+14% flight speed',         apply: 'speed' },
  { id: 'magnet',  icon: '◎', name: 'Tractor Array',       desc: 'Pickups drift to you from farther away', apply: 'magnet' },
  { id: 'plating', icon: '⬢', name: 'Aegis Plating',       desc: 'Start each stage shielded', apply: 'plating' },
  { id: 'nova',    icon: '✸', name: 'Nova Rack',           desc: '+2 bombs now, +1 per stage', apply: 'nova' },
  { id: 'hull',    icon: '♥', name: 'Spare Airframe',      desc: '+1 life',                   apply: 'life' },
  { id: 'chain',   icon: '⛓', name: 'Chain Capacitor',     desc: 'Chain timer drains 40% slower', apply: 'chain' },
  { id: 'graze',   icon: '✦', name: 'Graze Amplifier',     desc: 'Grazing bullets pays triple', apply: 'graze' }
];

// Weapon ladder: level -> muzzle offsets / angles / cadence.
// L1 single bolt · L2 twin · L3 twin + side pods · L4 five-way fan ·
// L5 fan + piercing lance beam bolts.
SKY.WEAPONS = [
  null,
  { rate: 7.5,  shots: [[0, 0, 1]] },
  { rate: 7.5,  shots: [[-9, 0, 1], [9, 0, 1]] },
  { rate: 8.0,  shots: [[-9, 0, 1], [9, 0, 1], [-26, -0.10, 1], [26, 0.10, 1]] },
  { rate: 8.5,  shots: [[0, 0, 1], [-14, -0.07, 1], [14, 0.07, 1], [-30, -0.17, 1], [30, 0.17, 1]] },
  { rate: 9.0,  shots: [[0, 0, 2], [-14, -0.06, 1], [14, 0.06, 1], [-30, -0.15, 1], [30, 0.15, 1], [-44, -0.26, 1], [44, 0.26, 1]] }
];

// Chain ladder: consecutive kills needed for each score multiplier.
// The engine reads the same thresholds when it bumps the chain.
SKY.CHAIN_LADDER = [
  { kills: 0, mult: 1 }, { kills: 3, mult: 2 }, { kills: 6, mult: 3 },
  { kills: 11, mult: 4 }, { kills: 18, mult: 5 }, { kills: 28, mult: 6 },
  { kills: 40, mult: 8 }
];
SKY.CHAIN_WINDOW = 3.2;   // seconds before the chain collapses
SKY.GRAZE_RADIUS = 46;    // px from the hit core that still counts as a graze
SKY.GRAZE_POINTS = 25;
