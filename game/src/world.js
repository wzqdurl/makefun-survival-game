// The world: a snowy pine forest with a campfire at its heart. Generation is
// seeded, so the same seed grows the same forest every time.

import {
  BUSHES, FIRE, HARVEST, RABBIT, ROCKS, TREES, WORLD,
} from './config.js';
import { intBetween } from './random.js';

const CLEAR_RADIUS = 170;

function farFromFire(x, y) {
  return Math.hypot(x - FIRE.x, y - FIRE.y) > CLEAR_RADIUS;
}

function scatter(random, count, minDist) {
  const placed = [];
  let guard = 0;
  while (placed.length < count && guard < count * 60) {
    guard += 1;
    const x = 60 + random() * (WORLD.width - 120);
    const y = 60 + random() * (WORLD.height - 120);
    if (!farFromFire(x, y)) continue;
    if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < minDist)) continue;
    placed.push({ x, y });
  }
  return placed;
}

export function createWorld(random) {
  const trees = scatter(random, TREES, 70).map((p) => ({
    ...p, kind: 'tree', hp: HARVEST.tree.hits, maxHp: HARVEST.tree.hits,
    size: 0.85 + random() * 0.5, sway: random() * Math.PI * 2,
  }));
  const rocks = scatter(random, ROCKS, 90).map((p) => ({
    ...p, kind: 'rock', hp: HARVEST.rock.hits, maxHp: HARVEST.rock.hits,
    size: 0.8 + random() * 0.7, rot: random() * Math.PI,
  }));
  const bushes = scatter(random, BUSHES, 110).map((p) => ({
    ...p, kind: 'bush', berries: HARVEST.bush.yield, size: 0.9 + random() * 0.4,
  }));
  const rabbits = [];
  for (let i = 0; i < RABBIT.count; i += 1) {
    rabbits.push(spawnRabbit(random));
  }
  // Snowdrifts: soft pale patches that break up the flat ground.
  const drifts = [];
  for (let i = 0; i < 90; i += 1) {
    drifts.push({
      x: random() * WORLD.width,
      y: random() * WORLD.height,
      r: 30 + random() * 90,
    });
  }
  return { trees, rocks, bushes, rabbits, drifts };
}

function spawnRabbit(random) {
  let x = 0;
  let y = 0;
  do {
    x = 80 + random() * (WORLD.width - 160);
    y = 80 + random() * (WORLD.height - 160);
  } while (!farFromFire(x, y));
  return { x, y, kind: 'rabbit', hp: 1, vx: 0, vy: 0, hop: random() * 10, dir: random() * Math.PI * 2 };
}

/** A wolf steps out of the treeline at a random edge. */
export function spawnWolf(random, day) {
  const side = intBetween(random, 0, 3);
  let x = 0;
  let y = 0;
  if (side === 0) { x = 40; y = 80 + random() * (WORLD.height - 160); }
  if (side === 1) { x = WORLD.width - 40; y = 80 + random() * (WORLD.height - 160); }
  if (side === 2) { y = 40; x = 80 + random() * (WORLD.width - 160); }
  if (side === 3) { y = WORLD.height - 40; x = 80 + random() * (WORLD.width - 160); }
  return {
    x, y, kind: 'wolf', hp: 30, maxHp: 30, vx: 0, vy: 0,
    attackCd: 0, walkPhase: random() * 10, day,
  };
}

/** The bear: one per night from the third night on. */
export function spawnBear(random) {
  const w = spawnWolf(random, 0);
  return {
    ...w, kind: 'bear', hp: 140, maxHp: 140, attackCd: 0,
  };
}

export { spawnRabbit };
