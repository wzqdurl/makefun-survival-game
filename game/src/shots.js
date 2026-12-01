// The screenshot scenes behind ?shot=start|play|night|end. Each one plays the
// real rules forward from a fresh game for a fixed number of steps, steered
// by a simple autopilot (walk to the nearest tree and chop it, gather berries
// on the way, stay by the fire at night and swing at wolves), so the frame is
// what a short game really looks like and the same seed always gives the same
// frame.

import { DAY_LENGTH, FIRE, NIGHT_START, STEP } from './config.js';
import { isNight, step } from './game.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 2;
const PLAY_SECONDS = 26;
const NIGHT_SECONDS = 10;
const END_LIMIT_SECONDS = 600;

/** No input at all: a survivor standing still. */
function idleInput() {
  return {
    mx: 0, my: 0, sprint: false, aimX: 0, aimY: 0,
    swing: false, interact: false, eat: false, feed: false, cook: false, upgrade: false,
  };
}

function nearestOf(state, list) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const o of list) {
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (d < bestD) { bestD = d; best = o; }
  }
  return { obj: best, dist: bestD };
}

/**
 * The autopilot: chop the nearest tree by day, gather berries on the way,
 * eat when hungry, feed the fire when it runs low, and at night stand by the
 * fire and swing at anything that comes close.
 */
function autopilot(state, random) {
  const input = idleInput();
  const p = state.player;
  const night = isNight(state);

  // Eat when hungry and something is in the pack.
  if (p.hunger < 55 && (state.inv.cooked > 0 || state.inv.berries > 0)) {
    input.eat = true;
  }
  // Cook at the fire when meat is raw.
  if (state.inv.meat > 0 && state.fire.lit && Math.hypot(p.x - FIRE.x, p.y - FIRE.y) < 140) {
    input.cook = true;
  }
  // Feed a dying fire when wood is in hand.
  if (state.fire.lit && state.fire.fuel < 45 && state.inv.wood > 0
    && Math.hypot(p.x - FIRE.x, p.y - FIRE.y) < 110) {
    input.feed = true;
  }

  // A wolf in axe range by day: swing at it. (At night the autopilot holds
  // the fire and only faces the hunt, so the night frame shows live wolves.)
  const wolf = nearestOf(state, [...state.wolves, ...state.bears]);
  if (!night && wolf.obj && wolf.dist < 70) {
    input.aimX = wolf.obj.x;
    input.aimY = wolf.obj.y;
    input.swing = true;
    return input;
  }

  if (night) {
    // Night: hold the fire. Drift toward it and swing at shadows.
    const d = Math.hypot(FIRE.x - p.x, FIRE.y - p.y);
    if (d > 90) {
      input.mx = (FIRE.x - p.x) / d;
      input.my = (FIRE.y - p.y) / d;
    }
    if (wolf.obj) {
      // Face the hunt, axe ready, but hold the firelight — no swinging.
      input.aimX = wolf.obj.x;
      input.aimY = wolf.obj.y;
    } else {
      input.aimX = p.x + Math.cos(random() * Math.PI * 2) * 50;
      input.aimY = p.y + Math.sin(random() * Math.PI * 2) * 50;
    }
    return input;
  }

  // Day: berries first if one is close, else the nearest tree.
  const bush = nearestOf(state, state.world.bushes.filter((b) => b.berries > 0));
  if (bush.obj && bush.dist < 220) {
    const d = bush.dist || 1;
    input.mx = (bush.obj.x - p.x) / d;
    input.my = (bush.obj.y - p.y) / d;
    input.aimX = bush.obj.x;
    input.aimY = bush.obj.y;
    if (bush.dist < 70) input.interact = true;
    return input;
  }
  const tree = nearestOf(state, state.world.trees);
  if (!tree.obj) return input;
  const d = tree.dist || 1;
  input.aimX = tree.obj.x;
  input.aimY = tree.obj.y;
  if (tree.dist > 62) {
    input.mx = (tree.obj.x - p.x) / d;
    input.my = (tree.obj.y - p.y) / d;
  } else {
    input.swing = true;
  }
  return input;
}

/**
 * Set `game` to the named scene (start, play, night or end; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, game, random) {
  if (name !== 'play' && name !== 'night' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) step(game, idleInput());
    return { screen: SCREEN_TITLE };
  }
  if (name === 'night') {
    // Play forward to just after dusk, so a wolf is closing in and the fire
    // glows against the dark. (The clock starts at 8, not 0.)
    let guard = 0;
    while (game.time < NIGHT_START + NIGHT_SECONDS && guard < 20000) {
      step(game, autopilot(game, random));
      guard += 1;
      if (game.phase !== 'play') break;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    // Stand still and let the night do its work: no food, no fire, no fight.
    for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
      step(game, idleInput());
      if (game.phase === 'over') break;
    }
    // If the cold alone was too slow, the wolves finished it; either way the
    // frame is the end screen. A still-living game falls back to play.
    return { screen: game.phase === 'over' ? SCREEN_OVER : SCREEN_PLAY };
  }
  for (let i = 0; i < PLAY_SECONDS / STEP; i += 1) {
    step(game, autopilot(game, random));
    if (game.phase !== 'play') break;
  }
  return { screen: SCREEN_PLAY };
}

export { DAY_LENGTH };
