// AURORA GP — Solstice Circuit: every tunable number for the game in one place.
//
// The view is a fixed 1280x720 canvas. The world is measured in world units (roughly pixels at
// zoom 1); the camera shows a window of it around the player's car. Speeds are world units per
// second; the HUD converts them to km/h with SPEED_TO_KMH so the numbers feel like a real car.

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

export const TOTAL_LAPS = 3;
export const FIELD_SIZE = 8; // the player plus seven rivals
export const CHECKPOINT_COUNT = 12; // invisible gates per lap; all must be passed in order

export const ROAD_HALF_WIDTH = 48; // asphalt extends this far each side of the centerline
export const KERB_WIDTH = 9; // red-and-white strip just outside the asphalt
export const RUNOFF_WIDTH = 110; // grass a car can reach before the soft outer boundary pushes back

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 23;
export const CAR_RADIUS = 17; // circle used for car-to-car contact

export const PLAYER_PHYSICS = {
  maxSpeed: 432,
  boostMaxSpeed: 585,
  acceleration: 265,
  brakeDeceleration: 460,
  reverseMaxSpeed: 95,
  reverseAcceleration: 150,
  drag: 0.55, // per-second velocity bleed at speed
  grassDrag: 2.6, // extra bleed off the asphalt
  grassMaxSpeedFactor: 0.42,
  grip: 8.5, // how fast sideways slide is scrubbed off, per second
  driftGrip: 1.7, // grip while the handbrake is held: the car slides
  steerRate: 2.9, // radians per second of heading change at full lock, before speed scaling
  driftSteerBonus: 1.35,
};

export const BOOST_DURATION = 1.15; // seconds of extra shove from one boost pad
export const BOOST_ACCELERATION = 340;

export const SPEED_TO_KMH = 0.62;

export const COUNTDOWN_STEP_SECONDS = 0.85; // 3, 2, 1, GO

// The eight drivers. The player is index 0. Rivals differ in pace (skill), how late they brake
// (bravery) and how much their line wanders (wander), so the field stays close but never static.
export const DRIVERS = [
  { name: 'YOU', code: 'YOU', number: 7, body: '#ffd23f', accent: '#16233f', spoiler: true, isPlayer: true, skill: 1, bravery: 1, wander: 0 },
  { name: 'MARA', code: 'MAR', number: 3, body: '#e63946', accent: '#ffffff', spoiler: true, isPlayer: false, skill: 0.985, bravery: 1.02, wander: 0.5 },
  { name: 'KITO', code: 'KIT', number: 12, body: '#2a9d8f', accent: '#0d2b26', spoiler: false, isPlayer: false, skill: 0.962, bravery: 0.98, wander: 0.7 },
  { name: 'SABLE', code: 'SAB', number: 21, body: '#6c5ce7', accent: '#ffd6ff', spoiler: true, isPlayer: false, skill: 0.945, bravery: 1.05, wander: 0.4 },
  { name: 'JUNO', code: 'JUN', number: 9, body: '#f4845f', accent: '#3d1d12', spoiler: false, isPlayer: false, skill: 0.928, bravery: 0.95, wander: 0.8 },
  { name: 'VEX', code: 'VEX', number: 44, body: '#4361ee', accent: '#bfe3ff', spoiler: true, isPlayer: false, skill: 0.91, bravery: 1.0, wander: 0.6 },
  { name: 'ORIN', code: 'ORI', number: 5, body: '#90be6d', accent: '#1d3312', spoiler: false, isPlayer: false, skill: 0.892, bravery: 0.93, wander: 0.9 },
  { name: 'LUMA', code: 'LUM', number: 88, body: '#f15bb5', accent: '#3d0a28', spoiler: true, isPlayer: false, skill: 0.875, bravery: 0.97, wander: 0.55 },
];

// Grid order by driver index: fastest rivals ahead, the player starts fifth with work to do.
export const GRID_ORDER = [1, 2, 3, 4, 0, 5, 6, 7];

export const COLORS = {
  asphalt: '#33373f',
  asphaltWear: '#3b4048',
  edgeLine: '#f4f6f8',
  centerLine: '#cfd6dd',
  kerbRed: '#d7263d',
  kerbWhite: '#f4f6f8',
  grass: '#1e4d33',
  grassDark: '#173d29',
  grassLight: '#27603f',
  sand: '#d9b77c',
  seaDeep: '#14506e',
  seaLight: '#2b7ea6',
  treeDark: '#123524',
  treeLight: '#1f5c3a',
  panel: 'rgba(10, 16, 28, 0.88)',
  panelEdge: 'rgba(255, 255, 255, 0.22)',
  hudText: '#ffffff',
  hudMuted: '#b9c6d4',
  accent: '#ffd23f',
  boost: '#37e0ff',
  danger: '#ff5964',
  good: '#7bf1a8',
};

export const FONT_STACK = "Arial, Helvetica, sans-serif";
