// Last Light — every tuning number, colour and definition in one place.
// The playfield is a fixed 1280x720 logical view over a 2400x1600 world; the
// renderer scales the view to the window, so no rule below depends on the
// screen size.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2400, height: 1600 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day: 90 s of daylight, then 60 s of night. */
export const DAY_LENGTH = 150;
export const NIGHT_START = 90;

/** Campfire: the heart of the game. */
export const FIRE = {
  x: WORLD.width / 2,
  y: WORLD.height / 2,
  fuelMax: 100,
  drainDay: 0.35,
  drainNight: 0.8,
  feedFuel: 30,
  relightCost: 2,
  relightFuel: 30,
  warmRadius: 280,
  lightRadius: 340,
};

/** The survivor. */
export const PLAYER = {
  radius: 16,
  walkSpeed: 235,
  sprintSpeed: 335,
  hpMax: 100,
  hungerMax: 100,
  warmthMax: 100,
  hungerDrain: 0.28,
  sprintHungerMult: 1.8,
  warmthDrainDay: 0.5,
  warmthDrainNight: 1.5,
  warmthRegenFire: 10,
  warmthRegenFireDay: 4,
  starveHpDrain: 2,
  freezeHpDrain: 4,
  axeDamage: 15,
  axeRange: 72,
  axeArc: 1.9,
  axeCooldown: 0.45,
};

/** What the axe does to each thing it can hit. */
export const HARVEST = {
  tree: { hits: 3, yield: 3, kind: 'wood' },
  rock: { hits: 2, yield: 2, kind: 'stone' },
  bush: { yield: 2, kind: 'berries' },
  rabbit: { hp: 1, yield: 1, kind: 'meat' },
};

/** Food values. */
export const FOOD = {
  berries: 18,
  meatRaw: 8,
  meatRawHp: -4,
  meatCooked: 45,
};

/** Wolves come with the dark. */
export const WOLF = {
  hp: 30,
  speed: 198,
  radius: 15,
  damage: 8,
  biteRange: 36,
  biteCooldown: 0.9,
  meatYield: 2,
};

/** From the third night, something bigger walks the treeline. */
export const BEAR = {
  hp: 140,
  speed: 152,
  radius: 26,
  damage: 20,
  biteRange: 52,
  biteCooldown: 1.2,
  meatYield: 4,
};

/** A stone ring around the fire: less fuel burned. One level costs 5 stone, two levels max. */
export const STONE_RING = { cost: 5, levels: 2, drainMult: 0.7 };

/** A snowstorm: twice as cold, half the sight. Rolled once a day. */
export const STORM = { chance: 0.22, length: 22 };

export const RABBIT = { speed: 255, fleeRadius: 170, count: 6 };
export const TREES = 90;
export const ROCKS = 26;
export const BUSHES = 18;

/** Score: days are worth the most, then kills, then everything gathered. */
export const SCORE = { day: 1000, kill: 50, wolfKill: 80, bearKill: 250, gather: 5, cook: 10 };

export const PALETTE = {
  snowDay: '#cdd8e4',
  snowNight: '#8fa0b8',
  groundPatch: '#b9c6d6',
  pine: '#1d4a33',
  pineSnow: '#dfe9f2',
  pineDark: '#143626',
  trunk: '#4a3220',
  rock: '#7d8894',
  rockDark: '#5b6673',
  bush: '#2c5a3c',
  berry: '#d43d4e',
  fireCore: '#ffd23d',
  fireMid: '#ff7a2a',
  fireEdge: '#e8381a',
  ember: '#ff9a3d',
  nightSky: '#060a18',
  player: '#2e6f6a',
  playerDark: '#1d4542',
  hood: '#17322f',
  skin: '#e8b98a',
  axeHandle: '#6b4a2a',
  axeHead: '#c8d2dc',
  wolf: '#5a6068',
  wolfDark: '#3a3f46',
  wolfEye: '#ff5340',
  bear: '#4a3423',
  bearDark: '#33241a',
  rabbit: '#e8e4da',
  rabbitDark: '#b9b2a2',
  panel: 'rgba(8, 14, 26, 0.72)',
  panelEdge: '#5a7186',
  text: '#eef3f8',
  muted: '#a9bacd',
  hp: '#e84a3d',
  hunger: '#f5a623',
  warmth: '#4db8e8',
  fuel: '#ff7a2a',
  gold: '#ffd23d',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const FONT_DISPLAY = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
