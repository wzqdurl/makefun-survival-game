// Boot and the one loop: input is read every frame, the game advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and over. ?seed=N fixes the staged scenes; ?shot=start|play|
// night|end stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.

import { FIRE, NIGHT_START, STEP, VIEW, WORLD } from './config.js';
import { createRandom } from './random.js';
import { bestScoreKey, createGame, step } from './game.js';
import {
  EVENT_CHOP, EVENT_CHOP_DONE, EVENT_COOK, EVENT_DENIED, EVENT_DAY,
  EVENT_EAT, EVENT_FEED, EVENT_GAMEOVER, EVENT_HIT, EVENT_HOWL,
  EVENT_HURT, EVENT_NIGHT, EVENT_PICKUP, EVENT_SWING, EVENT_UPGRADE,
} from './game.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const game = createGame(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function loadBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(bestScoreKey()) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(score) {
  try {
    window.localStorage.setItem(bestScoreKey(), String(score));
  } catch {
    // Private mode or no storage: the score just does not persist.
  }
}

let best = loadBest();

/** Test hook: the headless play test reads the live state through this. */
window.__lastlight = {
  get screen() { return currentScreen; },
  get state() {
    return {
      phase: game.phase,
      day: game.day,
      time: game.time,
      hp: game.player.hp,
      hunger: game.player.hunger,
      warmth: game.player.warmth,
      fuel: game.fire.fuel,
      lit: game.fire.lit,
      score: game.score,
      kills: game.kills,
      wolves: game.wolves.length,
      inv: { ...game.inv },
    };
  },
};

let currentScreen = SCREEN_TITLE;

function runShot(name) {
  const scene = stageShot(name, game, createRandom(seed));
  currentScreen = scene.screen;
  let painted = 0;
  function paint() {
    renderer.draw({ screen: currentScreen, game, now: performance.now() / 1000, best });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (sx, sy, camera) => ({ x: sx + camera.x, y: sy + camera.y }));
  let accumulator = 0;
  let last = performance.now();

  function camera() {
    const p = game.player;
    return {
      x: Math.max(0, Math.min(p.x - VIEW.width / 2, WORLD.width - VIEW.width)),
      y: Math.max(0, Math.min(p.y - VIEW.height / 2, WORLD.height - VIEW.height)),
    };
  }

  /** How the 1280x720 logical view maps onto the canvas in CSS pixels. */
  function viewTransform() {
    const w = canvas.clientWidth || VIEW.width;
    const h = canvas.clientHeight || VIEW.height;
    const scale = Math.min(w / VIEW.width, h / VIEW.height);
    return {
      width: VIEW.width,
      height: VIEW.height,
      scale,
      ox: (w - VIEW.width * scale) / 2,
      oy: (h - VIEW.height * scale) / 2,
    };
  }

  // Screen readers (and anyone watching the page's text) hear the screen changes and each death.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    // A fresh game each time: a new forest, a new seed from the clock.
    const fresh = createGame(createRandom(Math.floor(Math.random() * 4294967296)));
    Object.keys(game).forEach((k) => { delete game[k]; });
    Object.assign(game, fresh);
    audio.unlock();
    currentScreen = SCREEN_PLAY;
    announce('Day 1. Keep the fire alive until dawn.');
  }

  function handleEvents(events) {
    if (events & EVENT_SWING) audio.swing();
    if (events & EVENT_CHOP) audio.chop();
    if (events & EVENT_CHOP_DONE) audio.chopDone();
    if (events & EVENT_HIT) audio.hitFlesh();
    if (events & EVENT_HURT) audio.hurt();
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_COOK) audio.cook();
    if (events & EVENT_FEED) audio.feed();
    if (events & EVENT_UPGRADE) audio.upgrade();
    if (events & EVENT_DENIED) audio.denied();
    if (events & EVENT_HOWL) audio.howl();
    if (events & EVENT_DAY) audio.dayChime();
    if (events & EVENT_NIGHT) audio.nightDrone();
    if (events & EVENT_GAMEOVER) {
      audio.gameOver();
      if (game.score > best) {
        best = game.score;
        saveBest(best);
      }
      currentScreen = SCREEN_OVER;
      announce(`The long night took you. Score ${game.score}.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    const actions = input.takeActions();
    if (actions.menu & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions.menu & ACTION_CONFIRM) {
      audio.unlock();
      if (currentScreen === SCREEN_TITLE || currentScreen === SCREEN_OVER) {
        startGame();
        return;
      }
      if (currentScreen === SCREEN_PAUSED) {
        currentScreen = SCREEN_PLAY;
        announce('Playing.');
        return;
      }
    }
    if (actions.menu & ACTION_PAUSE) {
      if (currentScreen === SCREEN_PLAY) {
        currentScreen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (currentScreen === SCREEN_PAUSED) {
        currentScreen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    // Clicking the canvas also starts / restarts.
    if (currentScreen === SCREEN_TITLE || currentScreen === SCREEN_OVER) {
      const stepInput = input.readStep(viewTransform(), camera());
      if (stepInput.swing) {
        audio.unlock();
        startGame();
        return;
      }
    }

    if (currentScreen === SCREEN_PLAY) {
      const view = viewTransform();
      let first = true;
      while (accumulator >= STEP) {
        // The first step of the frame uses this frame's inputs; catch-up
        // steps use the same held keys (movement is level, not edge) but no
        // edge actions, so a tap does not fire twice.
        const stepInput = first
          ? input.readStep(view, camera())
          : { mx: 0, my: 0, sprint: false, aimX: game.player.x, aimY: game.player.y - 10, swing: false, interact: false, eat: false, feed: false, cook: false, upgrade: false };
        first = false;
        const events = step(game, stepInput);
        handleEvents(events);
        accumulator -= STEP;
        if (currentScreen !== SCREEN_PLAY) break;
      }
      const night = game.time >= NIGHT_START;
      const nearFire = game.fire.lit && Math.hypot(game.player.x - FIRE.x, game.player.y - FIRE.y) < 280;
      const storm = game.storm && game.stormTime > 0;
      audio.ambience({ storm, nearFire, night, now: now / 1000 });
    } else {
      accumulator = 0;
    }
    renderer.draw({ screen: currentScreen, game, now: now / 1000, best });
  }

  // Leaving the tab pauses a running game rather than letting the cold run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && currentScreen === SCREEN_PLAY) {
      currentScreen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Last Light. Survive the long night. Press Enter to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
