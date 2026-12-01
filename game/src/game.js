// Last Light — the simulation. One fixed step (1/60 s) at a time: the
// survivor walks, chops, gathers, eats and feeds the fire; hunger and cold
// wear them down; wolves come with the dark. Everything the renderer draws
// comes from this state, and nothing here touches the DOM.

import {
  BEAR, DAY_LENGTH, FIRE, FOOD, HARVEST, NIGHT_START, PLAYER, RABBIT,
  SCORE, STEP, STONE_RING, STORM, WOLF, WORLD,
} from './config.js';
import { createWorld, spawnBear, spawnRabbit, spawnWolf } from './world.js';

export const EVENT_SWING = 1;
export const EVENT_CHOP = 2;
export const EVENT_CHOP_DONE = 4;
export const EVENT_HIT = 8;
export const EVENT_HURT = 16;
export const EVENT_PICKUP = 32;
export const EVENT_EAT = 64;
export const EVENT_COOK = 128;
export const EVENT_FEED = 256;
export const EVENT_UPGRADE = 512;
export const EVENT_DENIED = 1024;
export const EVENT_HOWL = 2048;
export const EVENT_DAY = 4096;
export const EVENT_NIGHT = 8192;
export const EVENT_GAMEOVER = 16384;
export const EVENT_BEAR = 32768;

const EMPTY_INPUT = Object.freeze({
  mx: 0, my: 0, sprint: false, aimX: 0, aimY: 0,
  swing: false, interact: false, eat: false, feed: false, cook: false, upgrade: false,
});

export function createGame(random) {
  const world = createWorld(random);
  const state = {
    phase: 'play',
    random,
    world,
    time: 8, // morning: a little light already in the sky
    day: 1,
    elapsed: 0,
    storm: false,
    stormTime: 0,
    fire: { fuel: 100, lit: true, ring: 0 },
    player: {
      x: FIRE.x, y: FIRE.y + 110, hp: PLAYER.hpMax,
      hunger: PLAYER.hungerMax, warmth: PLAYER.warmthMax,
      aimAngle: -Math.PI / 2, swingCd: 0, swingAnim: 0,
      hurtFlash: 0, walkPhase: 0, moving: false, sprinting: false,
    },
    inv: { wood: 0, stone: 0, berries: 0, meat: 0, cooked: 0 },
    wolves: [],
    bears: [],
    kills: 0,
    wolfKills: 0,
    bearKills: 0,
    gathered: 0,
    cookedCount: 0,
    score: 0,
    messages: [],
    shake: 0,
    overAt: 0,
  };
  addMessage(state, 'Day 1 — keep the fire alive until dawn.');
  return state;
}

export function isNight(state) {
  return state.time >= NIGHT_START;
}

/** 0 in full daylight, 1 in the depth of night, ramping over ~10 s at dusk and dawn. */
export function nightFactor(state) {
  const t = state.time;
  if (t < NIGHT_START - 5) return 0;
  if (t < NIGHT_START + 5) return (t - (NIGHT_START - 5)) / 10;
  if (t < DAY_LENGTH - 5) return 1;
  return 1 - (t - (DAY_LENGTH - 5)) / 10;
}

export function distToFire(state) {
  const p = state.player;
  return Math.hypot(p.x - FIRE.x, p.y - FIRE.y);
}

function addMessage(state, text) {
  state.messages.push({ text, at: state.elapsed });
  if (state.messages.length > 4) state.messages.shift();
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function nearestBush(state) {
  const p = state.player;
  let best = null;
  let bestD = 78;
  for (const b of state.world.bushes) {
    if (b.berries <= 0) continue;
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

/** What the axe can hit right now, nearest first. */
function axeTarget(state) {
  const p = state.player;
  const range = PLAYER.axeRange;
  const arc = PLAYER.axeArc;
  let best = null;
  let bestD = range + 30;
  const consider = (x, y, r, obj) => {
    const d = Math.hypot(x - p.x, y - p.y) - r;
    if (d > range) return;
    const ang = Math.atan2(y - p.y, x - p.x);
    if (Math.abs(angleDiff(ang, p.aimAngle)) > arc / 2 + 0.35) return;
    if (d < bestD) { bestD = d; best = obj; }
  };
  for (const t of state.world.trees) consider(t.x, t.y, 12 * t.size, { kind: 'tree', ref: t });
  for (const r of state.world.rocks) consider(r.x, r.y, 16 * r.size, { kind: 'rock', ref: r });
  for (const r of state.world.rabbits) consider(r.x, r.y, 10, { kind: 'rabbit', ref: r });
  for (const w of state.wolves) consider(w.x, w.y, WOLF.radius, { kind: 'wolf', ref: w });
  for (const b of state.bears) consider(b.x, b.y, BEAR.radius, { kind: 'bear', ref: b });
  return best;
}

function swingAxe(state) {
  const p = state.player;
  p.swingCd = PLAYER.axeCooldown;
  p.swingAnim = 0.28;
  const target = axeTarget(state);
  if (!target) return EVENT_SWING;
  if (target.kind === 'tree' || target.kind === 'rock') {
    const ref = target.ref;
    ref.hp -= 1;
    if (ref.hp > 0) return EVENT_SWING | EVENT_CHOP;
    // Felled: it becomes resources.
    const def = target.kind === 'tree' ? HARVEST.tree : HARVEST.rock;
    state.inv[def.kind] += def.yield;
    state.gathered += def.yield;
    state.score += def.yield * SCORE.gather;
    if (target.kind === 'tree') {
      state.world.trees = state.world.trees.filter((t) => t !== ref);
      addMessage(state, `+${def.yield} wood`);
    } else {
      state.world.rocks = state.world.rocks.filter((r) => r !== ref);
      addMessage(state, `+${def.yield} stone`);
    }
    return EVENT_SWING | EVENT_CHOP_DONE;
  }
  if (target.kind === 'rabbit') {
    state.world.rabbits = state.world.rabbits.filter((r) => r !== target.ref);
    state.inv.meat += HARVEST.rabbit.yield;
    state.kills += 1;
    state.score += SCORE.kill;
    addMessage(state, '+1 raw meat — cook it at the fire');
    return EVENT_SWING | EVENT_HIT | EVENT_PICKUP;
  }
  // A predator: damage, knockback, and maybe a kill.
  const ref = target.ref;
  ref.hp -= PLAYER.axeDamage;
  const ang = Math.atan2(ref.y - p.y, ref.x - p.x);
  ref.x += Math.cos(ang) * 26;
  ref.y += Math.sin(ang) * 26;
  if (ref.hp > 0) return EVENT_SWING | EVENT_HIT;
  if (target.kind === 'wolf') {
    state.wolves = state.wolves.filter((w) => w !== ref);
    state.kills += 1;
    state.wolfKills += 1;
    state.score += SCORE.wolfKill;
    state.inv.meat += WOLF.meatYield;
    addMessage(state, `Wolf down! +${WOLF.meatYield} raw meat`);
  } else {
    state.bears = state.bears.filter((b) => b !== ref);
    state.kills += 1;
    state.bearKills += 1;
    state.score += SCORE.bearKill;
    state.inv.meat += BEAR.meatYield;
    addMessage(state, `The bear falls! +${BEAR.meatYield} raw meat`);
  }
  return EVENT_SWING | EVENT_HIT | EVENT_PICKUP;
}

function eat(state) {
  const p = state.player;
  const inv = state.inv;
  if (inv.cooked > 0) {
    inv.cooked -= 1;
    p.hunger = clamp(p.hunger + FOOD.meatCooked, 0, PLAYER.hungerMax);
    addMessage(state, 'Cooked meat — warm and filling.');
    return EVENT_EAT;
  }
  if (inv.berries > 0) {
    inv.berries -= 1;
    p.hunger = clamp(p.hunger + FOOD.berries, 0, PLAYER.hungerMax);
    return EVENT_EAT;
  }
  if (inv.meat > 0) {
    inv.meat -= 1;
    p.hunger = clamp(p.hunger + FOOD.meatRaw, 0, PLAYER.hungerMax);
    p.hp = clamp(p.hp + FOOD.meatRawHp, 1, PLAYER.hpMax);
    addMessage(state, 'Raw meat… that was a mistake.');
    return EVENT_EAT;
  }
  addMessage(state, 'Nothing to eat. Find berries or hunt.');
  return EVENT_DENIED;
}

function feedFire(state) {
  const fire = state.fire;
  if (distToFire(state) > 120) {
    addMessage(state, 'Too far from the fire.');
    return EVENT_DENIED;
  }
  if (!fire.lit) {
    if (state.inv.wood < FIRE.relightCost) {
      addMessage(state, `The fire is out — needs ${FIRE.relightCost} wood to relight.`);
      return EVENT_DENIED;
    }
    state.inv.wood -= FIRE.relightCost;
    fire.lit = true;
    fire.fuel = FIRE.relightFuel;
    addMessage(state, 'The fire catches again.');
    return EVENT_FEED;
  }
  if (state.inv.wood < 1) {
    addMessage(state, 'No wood. Chop a pine.');
    return EVENT_DENIED;
  }
  state.inv.wood -= 1;
  fire.fuel = clamp(fire.fuel + FIRE.feedFuel, 0, FIRE.fuelMax);
  return EVENT_FEED;
}

function cook(state) {
  if (distToFire(state) > 150 || !state.fire.lit) {
    addMessage(state, 'Cook at a lit fire.');
    return EVENT_DENIED;
  }
  if (state.inv.meat < 1) {
    addMessage(state, 'No raw meat to cook.');
    return EVENT_DENIED;
  }
  const n = state.inv.meat;
  state.inv.meat = 0;
  state.inv.cooked += n;
  state.cookedCount += n;
  state.score += n * SCORE.cook;
  addMessage(state, `Cooked ${n} meat.`);
  return EVENT_COOK;
}

function upgradeRing(state) {
  if (distToFire(state) > 150) {
    addMessage(state, 'Stand by the fire to build the stone ring.');
    return EVENT_DENIED;
  }
  if (state.fire.ring >= STONE_RING.levels) {
    addMessage(state, 'The stone ring is complete.');
    return EVENT_DENIED;
  }
  if (state.inv.stone < STONE_RING.cost) {
    addMessage(state, `Need ${STONE_RING.cost} stone for the ring.`);
    return EVENT_DENIED;
  }
  state.inv.stone -= STONE_RING.cost;
  state.fire.ring += 1;
  addMessage(state, 'Stone ring built — the fire burns slower now.');
  return EVENT_UPGRADE;
}

function startNight(state) {
  const count = Math.min(1 + Math.floor((state.day - 1) / 2), 6);
  for (let i = 0; i < count; i += 1) state.wolves.push(spawnWolf(state.random, state.day));
  let events = EVENT_NIGHT | EVENT_HOWL;
  if (state.day >= 3) {
    state.bears.push(spawnBear(state.random));
    events |= EVENT_BEAR;
    addMessage(state, 'Something big moves in the treeline…');
  }
  addMessage(state, count === 1 ? 'Night falls. A wolf is hunting.' : `Night falls. ${count} wolves are hunting.`);
  return events;
}

function startDay(state) {
  state.day += 1;
  state.score += SCORE.day;
  state.wolves = [];
  state.bears = [];
  for (const b of state.world.bushes) b.berries = HARVEST.bush.yield;
  while (state.world.rabbits.length < RABBIT.count) state.world.rabbits.push(spawnRabbit(state.random));
  state.storm = state.random() < STORM.chance;
  state.stormTime = state.storm ? STORM.length : 0;
  addMessage(state, state.storm
    ? `Day ${state.day} — a storm is coming. Stay warm.`
    : `Day ${state.day} — you survived the night.`);
  return EVENT_DAY;
}

function movePredator(state, pred, isBear) {
  const p = state.player;
  const speed = isBear ? BEAR.speed : WOLF.speed;
  const dx = p.x - pred.x;
  const dy = p.y - pred.y;
  const d = Math.hypot(dx, dy) || 1;
  const biteRange = isBear ? BEAR.biteRange : WOLF.biteRange;
  const damage = isBear ? BEAR.damage : WOLF.damage;
  const cooldown = isBear ? BEAR.biteCooldown : WOLF.biteCooldown;
  if (d < 620) {
    pred.x += (dx / d) * speed * STEP;
    pred.y += (dy / d) * speed * STEP;
    pred.walkPhase += STEP * 10;
  } else {
    // Far off: lope toward the fire's glow, where the prey is.
    const fx = FIRE.x - pred.x;
    const fy = FIRE.y - pred.y;
    const fd = Math.hypot(fx, fy) || 1;
    pred.x += (fx / fd) * speed * 0.5 * STEP;
    pred.y += (fy / fd) * speed * 0.5 * STEP;
  }
  pred.x = clamp(pred.x, 20, WORLD.width - 20);
  pred.y = clamp(pred.y, 20, WORLD.height - 20);
  if (pred.attackCd > 0) pred.attackCd -= STEP;
  if (d < biteRange && pred.attackCd <= 0) {
    pred.attackCd = cooldown;
    p.hp -= damage;
    p.hurtFlash = 0.5;
    state.shake = 0.45;
    addMessage(state, isBear ? 'The bear mauls you!' : 'A wolf bites you!');
    return EVENT_HURT;
  }
  return 0;
}

function moveRabbit(state, rabbit) {
  const p = state.player;
  const dx = rabbit.x - p.x;
  const dy = rabbit.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d < RABBIT.fleeRadius) {
    rabbit.x += (dx / d) * RABBIT.speed * STEP;
    rabbit.y += (dy / d) * RABBIT.speed * STEP;
    rabbit.hop += STEP * 14;
  } else {
    rabbit.hop += STEP * 2;
    if (state.random() < 0.004) rabbit.dir = state.random() * Math.PI * 2;
    rabbit.x += Math.cos(rabbit.dir) * 24 * STEP;
    rabbit.y += Math.sin(rabbit.dir) * 24 * STEP;
  }
  rabbit.x = clamp(rabbit.x, 30, WORLD.width - 30);
  rabbit.y = clamp(rabbit.y, 30, WORLD.height - 30);
}

/** Advance the world one fixed step. Returns an event bitmask for audio. */
export function step(state, input = EMPTY_INPUT) {
  if (state.phase !== 'play') return 0;
  let events = 0;
  const p = state.player;
  const night = isNight(state);

  // --- clock ---
  state.time += STEP;
  state.elapsed += STEP;
  if (state.time >= DAY_LENGTH) {
    state.time -= DAY_LENGTH;
    events |= startDay(state);
  } else if (!state._nightAnnounced && state.time >= NIGHT_START) {
    state._nightAnnounced = true;
    events |= startNight(state);
  } else if (state._nightAnnounced && state.time < NIGHT_START) {
    state._nightAnnounced = false;
  }
  if (state.stormTime > 0) state.stormTime -= STEP;
  const stormNow = state.storm && state.stormTime > 0;

  // --- movement ---
  const len = Math.hypot(input.mx, input.my);
  const nx = len > 0 ? input.mx / len : 0;
  const ny = len > 0 ? input.my / len : 0;
  const speed = input.sprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  p.x += nx * speed * STEP;
  p.y += ny * speed * STEP;
  p.x = clamp(p.x, 20, WORLD.width - 20);
  p.y = clamp(p.y, 20, WORLD.height - 20);
  p.moving = len > 0;
  p.sprinting = input.sprint && len > 0;
  if (p.moving) p.walkPhase += STEP * (input.sprint ? 13 : 9);
  // Trunks and boulders are solid.
  const collide = (x, y, r) => {
    const d = Math.hypot(x - p.x, y - p.y);
    const min = r + PLAYER.radius - 4;
    if (d < min && d > 0.001) {
      p.x -= ((x - p.x) / d) * (min - d);
      p.y -= ((y - p.y) / d) * (min - d);
    }
  };
  for (const t of state.world.trees) collide(t.x, t.y, 11 * t.size);
  for (const r of state.world.rocks) collide(r.x, r.y, 15 * r.size);

  // --- aim + axe ---
  p.aimAngle = Math.atan2(input.aimY - p.y, input.aimX - p.x);
  if (p.swingCd > 0) p.swingCd -= STEP;
  if (p.swingAnim > 0) p.swingAnim -= STEP;
  if (input.swing && p.swingCd <= 0) events |= swingAxe(state);

  // --- actions ---
  if (input.interact) {
    const bush = nearestBush(state);
    if (bush) {
      state.inv.berries += bush.berries;
      state.gathered += bush.berries;
      state.score += bush.berries * SCORE.gather;
      addMessage(state, `+${bush.berries} berries`);
      bush.berries = 0;
      events |= EVENT_PICKUP;
    } else {
      events |= EVENT_DENIED;
    }
  }
  if (input.eat) events |= eat(state);
  if (input.feed) events |= feedFire(state);
  if (input.cook) events |= cook(state);
  if (input.upgrade) events |= upgradeRing(state);

  // --- needs ---
  p.hunger = clamp(p.hunger - PLAYER.hungerDrain * (p.sprinting ? PLAYER.sprintHungerMult : 1) * STEP, 0, PLAYER.hungerMax);
  const fireDist = distToFire(state);
  const nearFire = state.fire.lit && fireDist < FIRE.warmRadius;
  const coldMult = stormNow ? 2 : 1;
  if (nearFire) {
    p.warmth = clamp(p.warmth + (night ? PLAYER.warmthRegenFire : PLAYER.warmthRegenFireDay) * STEP, 0, PLAYER.warmthMax);
  } else if (night) {
    p.warmth = clamp(p.warmth - PLAYER.warmthDrainNight * coldMult * STEP, 0, PLAYER.warmthMax);
  } else {
    p.warmth = clamp(p.warmth - PLAYER.warmthDrainDay * coldMult * STEP, 0, PLAYER.warmthMax);
  }
  if (p.hunger <= 0) p.hp -= PLAYER.starveHpDrain * STEP;
  if (p.warmth <= 0) p.hp -= PLAYER.freezeHpDrain * STEP;
  if (p.hurtFlash > 0) p.hurtFlash -= STEP;
  if (state.shake > 0) state.shake -= STEP;

  // --- the fire ---
  if (state.fire.lit) {
    const ringMult = Math.pow(STONE_RING.drainMult, state.fire.ring);
    const drain = (night ? FIRE.drainNight : FIRE.drainDay) * ringMult;
    state.fire.fuel -= drain * STEP;
    if (state.fire.fuel <= 0) {
      state.fire.fuel = 0;
      state.fire.lit = false;
      addMessage(state, 'The fire has gone out!');
    } else if (state.fire.fuel < 20 && !state._lowFireWarned) {
      state._lowFireWarned = true;
      addMessage(state, 'The fire is dying — feed it wood (F).');
    } else if (state.fire.fuel >= 25) {
      state._lowFireWarned = false;
    }
  }

  // --- animals ---
  for (const r of state.world.rabbits) moveRabbit(state, r);
  // Wolves keep a little distance from each other so they do not stack.
  for (let i = 0; i < state.wolves.length; i += 1) {
    for (let j = i + 1; j < state.wolves.length; j += 1) {
      const a = state.wolves[i];
      const b = state.wolves[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d < 40 && d > 0.001) {
        const push = (40 - d) / 2;
        a.x -= (dx / d) * push;
        a.y -= (dy / d) * push;
        b.x += (dx / d) * push;
        b.y += (dy / d) * push;
      }
    }
  }
  for (const w of state.wolves) events |= movePredator(state, w, false);
  for (const b of state.bears) events |= movePredator(state, b, true);

  // --- death ---
  if (p.hp <= 0) {
    p.hp = 0;
    state.phase = 'over';
    state.overAt = state.elapsed;
    addMessage(state, 'The long night took you.');
    events |= EVENT_GAMEOVER;
  }
  return events;
}

/** What the HUD offers the player right now, as a hint line. */
export function contextHint(state) {
  const p = state.player;
  const fireDist = distToFire(state);
  if (fireDist < 120 && !state.fire.lit) return state.inv.wood >= FIRE.relightCost ? 'F — relight the fire (2 wood)' : 'The fire is out — chop wood to relight it';
  if (fireDist < 120 && state.fire.lit && state.fire.fuel < 60 && state.inv.wood > 0) return 'F — feed the fire (1 wood)';
  if (fireDist < 150 && state.fire.lit && state.inv.meat > 0) return 'C — cook the meat';
  if (fireDist < 150 && state.fire.ring < STONE_RING.levels && state.inv.stone >= STONE_RING.cost) return 'R — build a stone ring (5 stone)';
  if (nearestBush(state)) return 'E — gather berries';
  if (isNight(state)) return state.fire.lit ? 'Stay near the fire. Watch the treeline.' : 'The fire is out — you are freezing';
  return '';
}

export function bestScoreKey() {
  return 'lastlight-best';
}
