// Ember Circuit: every tuning number, colour and the track shape in one place.
// The world is a fixed 1280x720 logical area and the renderer scales it to the window,
// so no rule below depends on the screen size. Speeds are px/s; the HUD shows km/h
// through KMH_PER_PX, so the numbers read like a race car without changing the physics.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** How many px/s one displayed km/h stands for. */
export const KMH_PER_PX = 0.8;

export const RACE = {
  laps: 3,
  /** Seconds each countdown number (3, 2, 1) stays up before GO. */
  countSeconds: 0.8,
  /** How far, in px, a car may stray past the asphalt before the wall pushes it back. */
  wallSlack: 6,
};

/** The player's car and its rivals share these limits; rivals differ by topSpeed. */
export const CAR = {
  length: 34,
  width: 18,
  /** Forward acceleration, px/s^2. */
  accel: 260,
  /** Braking, px/s^2. */
  brake: 460,
  /** Top speed on asphalt, px/s. */
  topSpeed: 292,
  /** Top speed on grass, px/s: going wide costs real time. */
  grassTopSpeed: 128,
  /** Top speed reversing, px/s. */
  reverseTopSpeed: 95,
  /** How fast speed bleeds off with no pedal, per second. */
  drag: 0.55,
  /** Extra drag on grass, per second. */
  grassDrag: 1.6,
  /** Steering rate at full lock, radians per second, before the speed factor. */
  steerRate: 3.4,
  /** Grip: how fast velocity swings toward the heading, per second. 8 grips, 2.4 drifts. */
  grip: 8.0,
  driftGrip: 2.4,
  /** Speed above which hard steering starts a drift. */
  driftSpeed: 195,
  /** How much speed a wall scrape costs. */
  wallSpeedLoss: 0.9,
};

/** Half the asphalt's width, px: the ribbon the cars race on is 96 px wide. */
export const TRACK_HALF_WIDTH = 48;

/**
 * The track's shape: control points of a closed loop, clockwise from the bottom straight.
 * Start/finish sits on the long bottom straight. The kink at (640, 260) is the circuit's
 * signature: the top straight dips into a fast left-right flick before the hairpin left.
 */
export const TRACK_POINTS = [
  { x: 230, y: 580 },
  { x: 1050, y: 580 },
  { x: 1150, y: 470 },
  { x: 1130, y: 290 },
  { x: 990, y: 170 },
  { x: 790, y: 140 },
  { x: 640, y: 260 },
  { x: 490, y: 140 },
  { x: 290, y: 165 },
  { x: 165, y: 300 },
  { x: 185, y: 470 },
];

/** The four cars: the player starts last and fights through the field. */
export const DRIVERS = [
  { name: 'YOU', number: 7, color: '#ff5a1f', dark: '#c23c08', topSpeed: 292, skill: 1.0, offset: 0, player: true },
  { name: 'VEX', number: 12, color: '#2f7bff', dark: '#174a9e', topSpeed: 284, skill: 0.97, offset: -16, player: false },
  { name: 'NOVA', number: 23, color: '#22b573', dark: '#0f7a48', topSpeed: 278, skill: 0.95, offset: 16, player: false },
  { name: 'ORIN', number: 44, color: '#9b59d0', dark: '#6a359c', topSpeed: 272, skill: 0.93, offset: -6, player: false },
];

export const PALETTE = {
  backdrop: '#10160f',
  grassA: '#4a8c3f',
  grassB: '#417f38',
  asphalt: '#3a3f47',
  asphaltEdge: '#2c3038',
  curbRed: '#d8443a',
  curbWhite: '#f2f0e8',
  line: '#e8e6da',
  tree: '#2c6b2a',
  treeDark: '#245723',
  grandstand: '#5a6270',
  panel: 'rgba(12, 16, 22, 0.82)',
  text: '#f2f4f6',
  muted: '#aab2bd',
  accent: '#ffb02e',
  skid: 'rgba(20, 20, 24, 0.55)',
  smoke: 'rgba(220, 220, 220, 0.35)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total time is kept between visits (this browser only). */
export const BEST_KEY = 'ember-circuit.best-ms';
