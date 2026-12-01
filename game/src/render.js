// Last Light — everything the eye sees. A camera follows the survivor over a
// 2400x1600 snowy forest; night falls as a real darkness the campfire pushes
// back. All art is drawn in code: pines, stones, wolves, the fire, the snow.

import {
  BEAR, DAY_LENGTH, FIRE, FONT, FONT_DISPLAY, NIGHT_START, PALETTE,
  PLAYER, STONE_RING, VIEW, WOLF, WORLD,
} from './config.js';
import { contextHint, isNight, nightFactor } from './game.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const SNOWFLAKES = 150;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Deterministic pseudo-random from an index and a time, for snow and flames. */
function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const light = document.createElement('canvas');
  light.width = VIEW.width;
  light.height = VIEW.height;
  const lctx = light.getContext('2d');
  let viewScale = 1;
  let viewOX = 0;
  let viewOY = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || VIEW.width;
    const h = canvas.clientHeight || VIEW.height;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
  }
  resize();
  window.addEventListener('resize', resize);

  function cameraFor(game) {
    const p = game.player;
    const shake = game.shake > 0 ? game.shake * 14 : 0;
    const sx = (hash(Math.floor(performance.now() / 16)) - 0.5) * shake;
    const sy = (hash(Math.floor(performance.now() / 16) + 50) - 0.5) * shake;
    return {
      x: clamp(p.x - VIEW.width / 2 + sx, 0, WORLD.width - VIEW.width),
      y: clamp(p.y - VIEW.height / 2 + sy, 0, WORLD.height - VIEW.height),
    };
  }

  function beginFrame() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    viewScale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    viewOX = (canvas.width - VIEW.width * viewScale) / 2;
    viewOY = (canvas.height - VIEW.height * viewScale) / 2;
    ctx.translate(viewOX, viewOY);
    ctx.scale(viewScale, viewScale);
  }

  // ---------- world pieces ----------

  function drawGround(game, cam, now) {
    const night = nightFactor(game);
    ctx.fillStyle = night > 0.5 ? PALETTE.snowNight : PALETTE.snowDay;
    ctx.fillRect(cam.x - 20, cam.y - 20, VIEW.width + 40, VIEW.height + 40);
    // Snowdrifts.
    ctx.fillStyle = PALETTE.groundPatch;
    for (const d of game.world.drifts) {
      if (d.x + d.r < cam.x || d.x - d.r > cam.x + VIEW.width) continue;
      if (d.y + d.r < cam.y || d.y - d.r > cam.y + VIEW.height) continue;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.r, d.r * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // The world's edge: a wall of dark pines hems the clearing in.
    ctx.fillStyle = PALETTE.pineDark;
    ctx.fillRect(0, 0, WORLD.width, 26);
    ctx.fillRect(0, WORLD.height - 26, WORLD.width, 26);
    ctx.fillRect(0, 0, 26, WORLD.height);
    ctx.fillRect(WORLD.width - 26, 0, 26, WORLD.height);
  }

  function drawPine(t, now) {
    const s = t.size;
    const sway = Math.sin(now * 0.7 + t.sway) * 0.02;
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(sway);
    // Shadow.
    ctx.fillStyle = 'rgba(20, 30, 50, 0.18)';
    ctx.beginPath();
    ctx.ellipse(6 * s, 4 * s, 26 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Trunk.
    ctx.fillStyle = PALETTE.trunk;
    ctx.fillRect(-4 * s, -6 * s, 8 * s, 14 * s);
    // Three tiers of branches.
    const tiers = [
      { y: -58, w: 34, h: 30 },
      { y: -38, w: 46, h: 32 },
      { y: -16, w: 58, h: 34 },
    ];
    for (const tier of tiers) {
      ctx.fillStyle = PALETTE.pine;
      ctx.beginPath();
      ctx.moveTo(0, tier.y * s);
      ctx.lineTo(-tier.w * s, (tier.y + tier.h) * s);
      ctx.lineTo(tier.w * s, (tier.y + tier.h) * s);
      ctx.closePath();
      ctx.fill();
      // Snow on the branch tips.
      ctx.fillStyle = PALETTE.pineSnow;
      ctx.beginPath();
      ctx.moveTo(0, tier.y * s);
      ctx.lineTo(-tier.w * 0.55 * s, (tier.y + tier.h * 0.55) * s);
      ctx.lineTo(tier.w * 0.55 * s, (tier.y + tier.h * 0.55) * s);
      ctx.closePath();
      ctx.fill();
    }
    // Health: a chopped tree shows its wounds.
    if (t.hp < t.maxHp) {
      ctx.fillStyle = '#e8dcc8';
      ctx.beginPath();
      ctx.arc(0, 0, 5 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.trunk;
      ctx.beginPath();
      ctx.arc(0, 0, 3 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawRock(r) {
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(r.rot);
    ctx.fillStyle = 'rgba(20, 30, 50, 0.18)';
    ctx.beginPath();
    ctx.ellipse(4, 5, 22 * r.size, 9 * r.size, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.rockDark;
    ctx.beginPath();
    ctx.moveTo(-20 * r.size, 8 * r.size);
    ctx.lineTo(-12 * r.size, -12 * r.size);
    ctx.lineTo(8 * r.size, -16 * r.size);
    ctx.lineTo(20 * r.size, 2 * r.size);
    ctx.lineTo(12 * r.size, 12 * r.size);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath();
    ctx.moveTo(-14 * r.size, 4 * r.size);
    ctx.lineTo(-8 * r.size, -10 * r.size);
    ctx.lineTo(8 * r.size, -12 * r.size);
    ctx.lineTo(14 * r.size, 2 * r.size);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.pineSnow;
    ctx.beginPath();
    ctx.moveTo(-8 * r.size, -10 * r.size);
    ctx.lineTo(8 * r.size, -12 * r.size);
    ctx.lineTo(2 * r.size, -4 * r.size);
    ctx.closePath();
    ctx.fill();
    if (r.hp < r.maxHp) {
      ctx.strokeStyle = '#3a3f46';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-6, -8);
      ctx.lineTo(4, 4);
      ctx.moveTo(6, -6);
      ctx.lineTo(-2, 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBush(b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = 'rgba(20, 30, 50, 0.18)';
    ctx.beginPath();
    ctx.ellipse(3, 4, 24 * b.size, 9 * b.size, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.bush;
    ctx.beginPath();
    ctx.arc(-8 * b.size, 0, 13 * b.size, 0, Math.PI * 2);
    ctx.arc(8 * b.size, -2, 14 * b.size, 0, Math.PI * 2);
    ctx.arc(0, -8 * b.size, 12 * b.size, 0, Math.PI * 2);
    ctx.fill();
    if (b.berries > 0) {
      ctx.fillStyle = PALETTE.berry;
      for (let i = 0; i < b.berries * 2; i += 1) {
        const a = hash(b.x + i * 7) * Math.PI * 2;
        const rr = 6 + hash(b.y + i * 3) * 12;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rr * b.size, -4 + Math.sin(a) * rr * 0.6 * b.size, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawFire(game, now) {
    const fire = game.fire;
    const x = FIRE.x;
    const y = FIRE.y;
    // Warm glow on the snow.
    const glowR = fire.lit ? 120 + fire.fuel * 0.9 : 0;
    if (glowR > 0) {
      const g = ctx.createRadialGradient(x, y, 10, x, y, glowR);
      g.addColorStop(0, 'rgba(255, 150, 50, 0.35)');
      g.addColorStop(1, 'rgba(255, 150, 50, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, glowR, 0, Math.PI * 2);
      ctx.fill();
    }
    // Stone ring (grows with the upgrade).
    const ringR = 34 + fire.ring * 5;
    ctx.fillStyle = PALETTE.rockDark;
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * ringR, y + Math.sin(a) * ringR * 0.8, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    // Charred ground.
    ctx.fillStyle = '#2c2118';
    ctx.beginPath();
    ctx.ellipse(x, y, 30, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!fire.lit) {
      // Cold logs and a wisp of smoke.
      ctx.strokeStyle = '#3a2a1a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x - 16, y + 4);
      ctx.lineTo(x + 16, y - 4);
      ctx.moveTo(x - 16, y - 4);
      ctx.lineTo(x + 16, y + 4);
      ctx.stroke();
      return;
    }
    // Logs.
    ctx.strokeStyle = '#5a3a1e';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 18, y + 6);
    ctx.lineTo(x + 18, y - 6);
    ctx.moveTo(x - 18, y - 6);
    ctx.lineTo(x + 18, y + 6);
    ctx.stroke();
    // Flames: three layered teardrops that flicker.
    const fuelScale = 0.6 + (fire.fuel / 100) * 0.7;
    const flick = (i) => Math.sin(now * 9 + i * 2.1) * 3 + Math.sin(now * 23 + i) * 1.5;
    const flame = (w, h, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y - h * fuelScale + flick(1));
      ctx.bezierCurveTo(x + w, y - h * 0.4, x + w * 0.7, y + 4, x, y + 6);
      ctx.bezierCurveTo(x - w * 0.7, y + 4, x - w, y - h * 0.4, x, y - h * fuelScale + flick(1));
      ctx.fill();
    };
    flame(20, 52, PALETTE.fireEdge);
    flame(14, 42, PALETTE.fireMid);
    flame(8, 30, PALETTE.fireCore);
    // Rising embers.
    ctx.fillStyle = PALETTE.ember;
    for (let i = 0; i < 8; i += 1) {
      const t = (now * 0.5 + hash(i * 13)) % 1;
      const ex = x + (hash(i * 29) - 0.5) * 30;
      const ey = y - 10 - t * 70;
      ctx.globalAlpha = 1 - t;
      ctx.beginPath();
      ctx.arc(ex, ey, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawRabbit(r) {
    const hop = Math.abs(Math.sin(r.hop)) * 4;
    ctx.save();
    ctx.translate(r.x, r.y - hop);
    ctx.fillStyle = 'rgba(20, 30, 50, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, hop + 4, 12, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.rabbit;
    ctx.beginPath();
    ctx.ellipse(0, 0, 11, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.rabbitDark;
    ctx.beginPath();
    ctx.ellipse(-3, -12, 2.5, 7, -0.2, 0, Math.PI * 2);
    ctx.ellipse(4, -12, 2.5, 7, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(7, -2, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawWolf(w, now, night) {
    const legSwing = Math.sin(w.walkPhase) * 5;
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.fillStyle = 'rgba(20, 30, 50, 0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 24, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // Legs.
    ctx.strokeStyle = PALETTE.wolfDark;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const [lx, ph] of [[-14, 0], [-5, Math.PI], [8, Math.PI], [16, 0]]) {
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx + Math.sin(w.walkPhase + ph) * 5, 10);
      ctx.stroke();
    }
    void legSwing;
    // Tail.
    ctx.strokeStyle = PALETTE.wolf;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-22, -4);
    ctx.quadraticCurveTo(-32, -10, -30, -18 + Math.sin(now * 3 + w.walkPhase) * 3);
    ctx.stroke();
    // Body.
    ctx.fillStyle = PALETTE.wolf;
    ctx.beginPath();
    ctx.ellipse(0, -4, 24, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head.
    ctx.beginPath();
    ctx.arc(22, -10, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(16, -18);
    ctx.lineTo(18, -26);
    ctx.lineTo(23, -18);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(24, -18);
    ctx.lineTo(27, -26);
    ctx.lineTo(31, -18);
    ctx.closePath();
    ctx.fill();
    // Snout.
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath();
    ctx.ellipse(30, -8, 6, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Eyes: they glow red after dark.
    ctx.fillStyle = night > 0.4 ? PALETTE.wolfEye : '#1a1a1a';
    ctx.beginPath();
    ctx.arc(24, -12, 2, 0, Math.PI * 2);
    ctx.fill();
    // Health bar when hurt.
    if (w.hp < w.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(-18, -34, 36, 5);
      ctx.fillStyle = PALETTE.hp;
      ctx.fillRect(-18, -34, 36 * (w.hp / w.maxHp), 5);
    }
    ctx.restore();
  }

  function drawBear(b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = 'rgba(20, 30, 50, 0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 34, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.bear;
    ctx.beginPath();
    ctx.ellipse(0, -6, 34, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    // Shoulder hump.
    ctx.beginPath();
    ctx.arc(-8, -22, 16, 0, Math.PI * 2);
    ctx.fill();
    // Head.
    ctx.beginPath();
    ctx.arc(30, -14, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(22, -24);
    ctx.lineTo(24, -34);
    ctx.lineTo(30, -25);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.bearDark;
    ctx.beginPath();
    ctx.ellipse(41, -11, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.wolfEye;
    ctx.beginPath();
    ctx.arc(32, -17, 2.2, 0, Math.PI * 2);
    ctx.fill();
    if (b.hp < b.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(-24, -46, 48, 5);
      ctx.fillStyle = PALETTE.hp;
      ctx.fillRect(-24, -46, 48 * (b.hp / b.maxHp), 5);
    }
    ctx.restore();
  }

  function drawPlayer(game, now) {
    const p = game.player;
    const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 3 : 0;
    const swing = p.swingAnim > 0 ? Math.sin((0.28 - p.swingAnim) / 0.28 * Math.PI) : 0;
    ctx.save();
    ctx.translate(p.x, p.y - bob);
    // Shadow.
    ctx.fillStyle = 'rgba(20, 30, 50, 0.25)';
    ctx.beginPath();
    ctx.ellipse(0, bob + 12, 16, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Axe, swung around the aim angle.
    const axeAngle = p.aimAngle + (swing ? -1.1 + swing * 2.2 : -0.5);
    ctx.save();
    ctx.translate(Math.cos(p.aimAngle) * 14, Math.sin(p.aimAngle) * 8);
    ctx.rotate(axeAngle);
    ctx.strokeStyle = PALETTE.axeHandle;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(20, 0);
    ctx.stroke();
    ctx.fillStyle = PALETTE.axeHead;
    ctx.beginPath();
    ctx.moveTo(20, -7);
    ctx.lineTo(30, 0);
    ctx.lineTo(20, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // Cloak.
    ctx.fillStyle = PALETTE.player;
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.quadraticCurveTo(13, -12, 12, 8);
    ctx.quadraticCurveTo(6, 14, 0, 14);
    ctx.quadraticCurveTo(-6, 14, -12, 8);
    ctx.quadraticCurveTo(-13, -12, 0, -20);
    ctx.fill();
    ctx.fillStyle = PALETTE.playerDark;
    ctx.fillRect(-12, 6, 24, 4);
    // Hood + face.
    ctx.fillStyle = PALETTE.hood;
    ctx.beginPath();
    ctx.arc(0, -16, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath();
    ctx.arc(Math.cos(p.aimAngle) * 3, -15 + Math.sin(p.aimAngle) * 2, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.hood;
    ctx.beginPath();
    ctx.arc(0, -19, 8, Math.PI, Math.PI * 2);
    ctx.fill();
    // Cold: a shiver when warmth is low.
    if (p.warmth < 30) {
      ctx.translate((hash(Math.floor(now * 12)) - 0.5) * 2, 0);
    }
    ctx.restore();
    // Hurt flash ring.
    if (p.hurtFlash > 0) {
      ctx.strokeStyle = `rgba(232, 74, 61, ${p.hurtFlash})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawSnow(game, now) {
    const storm = game.storm && game.stormTime > 0;
    const count = storm ? SNOWFLAKES * 2 : SNOWFLAKES;
    const wind = storm ? 260 : 40;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (let i = 0; i < count; i += 1) {
      const speed = 30 + hash(i * 3) * 50;
      const x = ((hash(i * 7) * VIEW.width + now * wind * (0.5 + hash(i * 11)) + hash(i * 5) * 40) % (VIEW.width + 40)) - 20;
      const y = ((hash(i * 13) * VIEW.height + now * speed) % (VIEW.height + 20)) - 10;
      const r = 1 + hash(i * 17) * 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawNight(game, now) {
    const nf = nightFactor(game);
    if (nf <= 0.01) return;
    const storm = game.storm && game.stormTime > 0;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.clearRect(0, 0, VIEW.width, VIEW.height);
    lctx.fillStyle = `rgba(5, 9, 24, ${0.58 * nf + (storm ? 0.12 : 0)})`;
    lctx.fillRect(0, 0, VIEW.width, VIEW.height);
    lctx.globalCompositeOperation = 'destination-out';
    const cam = cameraFor(game);
    // Firelight.
    if (game.fire.lit) {
      const fx = FIRE.x - cam.x;
      const fy = FIRE.y - cam.y;
      const fr = FIRE.lightRadius * (0.45 + (game.fire.fuel / 100) * 0.55);
      const g = lctx.createRadialGradient(fx, fy, 20, fx, fy, fr);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(fx, fy, fr, 0, Math.PI * 2);
      lctx.fill();
    }
    // The survivor carries a little light of their own.
    const px = game.player.x - cam.x;
    const py = game.player.y - cam.y;
    const pg = lctx.createRadialGradient(px, py, 10, px, py, 130);
    pg.addColorStop(0, 'rgba(0,0,0,0.9)');
    pg.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = pg;
    lctx.beginPath();
    lctx.arc(px, py, 130, 0, Math.PI * 2);
    lctx.fill();
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(light, 0, 0);
    void now;
  }

  // ---------- HUD ----------

  function bar(x, y, w, h, frac, color, label, value) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 5);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), h - 4, 3);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 8, y + h / 2 + 0.5);
    ctx.textAlign = 'right';
    ctx.fillText(value, x + w - 8, y + h / 2 + 0.5);
  }

  function drawHUD(game) {
    const p = game.player;
    const night = isNight(game);
    // Top-left: the three needs.
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(14, 14, 252, 108, 10);
    ctx.fill();
    ctx.stroke();
    bar(24, 24, 232, 22, p.hp / PLAYER.hpMax, PALETTE.hp, 'HEALTH', `${Math.ceil(p.hp)}`);
    bar(24, 52, 232, 22, p.hunger / PLAYER.hungerMax, PALETTE.hunger, 'HUNGER', `${Math.ceil(p.hunger)}`);
    bar(24, 80, 232, 22, p.warmth / PLAYER.warmthMax, PALETTE.warmth, 'WARMTH', `${Math.ceil(p.warmth)}`);
    // Fire fuel, under the needs.
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(14, 130, 252, 34, 10);
    ctx.fill();
    ctx.stroke();
    const fuelLabel = game.fire.lit ? 'FIRE' : 'FIRE — OUT';
    bar(24, 138, 232, 18, game.fire.fuel / 100, PALETTE.fuel, fuelLabel, game.fire.lit ? `${Math.ceil(game.fire.fuel)}` : '—');

    // Top-center: day and the sun/moon clock.
    const cx = VIEW.width / 2;
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(cx - 150, 14, 300, 44, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 17px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`DAY ${game.day}`, cx - 78, 37);
    // Clock: a bar that fills through the day, with a sun by day and a moon by night.
    const dayFrac = game.time / DAY_LENGTH;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.roundRect(cx - 18, 26, 158, 10, 5);
    ctx.fill();
    ctx.fillStyle = night ? '#cdd8ff' : PALETTE.gold;
    ctx.beginPath();
    ctx.roundRect(cx - 18, 26, 158 * dayFrac, 10, 5);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx - 18 + 158 * dayFrac, 31, 8, 0, Math.PI * 2);
    ctx.fillStyle = night ? '#e8ecff' : PALETTE.gold;
    ctx.fill();

    // Top-right: score and the pack.
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(VIEW.width - 306, 14, 292, 108, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 20px ${FONT_DISPLAY}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${game.score}`, VIEW.width - 24, 38);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    ctx.fillText('SCORE', VIEW.width - 24, 58);
    ctx.textAlign = 'left';
    ctx.font = `bold 14px ${FONT}`;
    const inv = game.inv;
    const items = [
      ['WOOD', inv.wood, '#a9803e'],
      ['STONE', inv.stone, '#9aa5b1'],
      ['BERRY', inv.berries, PALETTE.berry],
      ['MEAT', inv.meat, '#e89a9a'],
      ['COOK', inv.cooked, '#c97b3d'],
    ];
    let ix = VIEW.width - 296;
    ctx.fillStyle = PALETTE.text;
    for (const [label, n, color] of items) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(ix + 6, 92, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(`${n}`, ix + 15, 92);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `10px ${FONT}`;
      ctx.fillText(label, ix + 15, 108);
      ctx.font = `bold 14px ${FONT}`;
      ix += 56;
    }

    // Messages, bottom-left.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    let my = VIEW.height - 18;
    const recent = game.messages.filter((m) => game.elapsed - m.at < 6);
    for (let i = recent.length - 1; i >= 0; i -= 1) {
      const m = recent[i];
      const age = game.elapsed - m.at;
      ctx.globalAlpha = age > 4.5 ? (6 - age) / 1.5 : 1;
      ctx.font = `14px ${FONT}`;
      const w = ctx.measureText(m.text).width + 20;
      ctx.fillStyle = PALETTE.panel;
      ctx.beginPath();
      ctx.roundRect(14, my - 18, w, 24, 6);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(m.text, 24, my - 1);
      my -= 30;
    }
    ctx.globalAlpha = 1;

    // Context hint, bottom-center.
    const hint = contextHint(game);
    if (hint) {
      ctx.font = `bold 15px ${FONT}`;
      const w = ctx.measureText(hint).width + 28;
      ctx.fillStyle = PALETTE.panel;
      ctx.beginPath();
      ctx.roundRect(VIEW.width / 2 - w / 2, VIEW.height - 44, w, 30, 8);
      ctx.fill();
      ctx.strokeStyle = PALETTE.panelEdge;
      ctx.stroke();
      ctx.fillStyle = PALETTE.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(hint, VIEW.width / 2, VIEW.height - 28);
    }

    // Low-health heartbeat vignette.
    if (p.hp < 30 && game.phase === 'play') {
      const pulse = 0.16 + 0.1 * Math.sin(performance.now() / 180);
      const g = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.32, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.75);
      g.addColorStop(0, 'rgba(180, 20, 10, 0)');
      g.addColorStop(1, `rgba(180, 20, 10, ${pulse})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  // ---------- screens ----------

  function dimScene(game, now) {
    const cam = cameraFor(game);
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    drawGround(game, cam, now);
    drawFire(game, now);
    drawPlayer(game, now);
    ctx.restore();
    ctx.fillStyle = 'rgba(6, 10, 24, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  function drawTitle(game, now, best) {
    dimScene(game, now);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 84px ${FONT_DISPLAY}`;
    ctx.fillText('LAST LIGHT', VIEW.width / 2, 190);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `22px ${FONT}`;
    ctx.fillText('Survive the long night in the frozen pines.', VIEW.width / 2, 228);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText('Chop wood. Keep the fire alive. Eat. Do not let the dark take you.', VIEW.width / 2, 256);

    const rows = [
      ['WASD / Arrows', 'Move'],
      ['Mouse + Click / Space', 'Swing the axe'],
      ['E', 'Gather berries'],
      ['Q', 'Eat (cooked meat, then berries)'],
      ['F', 'Feed the fire with wood'],
      ['C', 'Cook raw meat at the fire'],
      ['R', 'Stone ring (5 stone) — slower burn'],
      ['Shift', 'Sprint (hunger drains faster)'],
      ['P / M', 'Pause / Mute'],
    ];
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(VIEW.width / 2 - 300, 286, 600, rows.length * 26 + 20, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.stroke();
    ctx.font = `15px ${FONT}`;
    rows.forEach(([key, desc], i) => {
      const y = 312 + i * 26;
      ctx.fillStyle = PALETTE.gold;
      ctx.textAlign = 'right';
      ctx.fillText(key, VIEW.width / 2 - 14, y);
      ctx.fillStyle = PALETTE.text;
      ctx.textAlign = 'left';
      ctx.fillText(desc, VIEW.width / 2 + 14, y);
    });

    if (best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`Best score: ${best}`, VIEW.width / 2, 286 + rows.length * 26 + 48);
    }
    const blink = 0.6 + 0.4 * Math.sin(now * 3);
    ctx.globalAlpha = blink;
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 20px ${FONT_DISPLAY}`;
    ctx.fillText('Press Enter or click to begin', VIEW.width / 2, 286 + rows.length * 26 + 84);
    ctx.globalAlpha = 1;
  }

  function drawOver(game, best) {
    ctx.fillStyle = 'rgba(6, 8, 18, 0.82)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hp;
    ctx.font = `bold 56px ${FONT_DISPLAY}`;
    ctx.fillText('THE LONG NIGHT TOOK YOU', VIEW.width / 2, 220);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `20px ${FONT}`;
    const cause = game.player.warmth <= 0 ? 'You froze in the dark.' : game.player.hunger <= 0 ? 'Hunger wore you down.' : 'The wolves had their meal.';
    ctx.fillText(cause, VIEW.width / 2, 258);
    ctx.font = `bold 22px ${FONT_DISPLAY}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(`SCORE  ${game.score}`, VIEW.width / 2, 320);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `17px ${FONT}`;
    ctx.fillText(`Days survived: ${game.day}    ·    Kills: ${game.kills}    ·    Wood gathered: ${game.gathered}`, VIEW.width / 2, 356);
    if (game.score >= best && game.score > 0) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 17px ${FONT_DISPLAY}`;
      ctx.fillText('NEW BEST SCORE', VIEW.width / 2, 392);
    } else {
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`Best score: ${best}`, VIEW.width / 2, 392);
    }
    const blink = 0.6 + 0.4 * Math.sin(performance.now() / 300);
    ctx.globalAlpha = blink;
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 20px ${FONT_DISPLAY}`;
    ctx.fillText('Press Enter or click to try again', VIEW.width / 2, 452);
    ctx.globalAlpha = 1;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(6, 10, 24, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 52px ${FONT_DISPLAY}`;
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
    ctx.font = `17px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('P or Esc to keep going', VIEW.width / 2, VIEW.height / 2 + 30);
  }

  // ---------- the frame ----------

  function drawWorld(game, now) {
    const cam = cameraFor(game);
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    drawGround(game, cam, now);
    // Depth order: bushes, rocks, fire, animals, player, then pines (they
    // tower over everything and overlap the player when walked behind).
    const night = nightFactor(game);
    for (const b of game.world.bushes) drawBush(b);
    for (const r of game.world.rocks) drawRock(r);
    drawFire(game, now);
    for (const r of game.world.rabbits) drawRabbit(r);
    for (const w of game.wolves) drawWolf(w, now, night);
    for (const b of game.bears) drawBear(b);
    drawPlayer(game, now);
    const pines = [...game.world.trees].sort((a, b) => a.y - b.y);
    for (const t of pines) drawPine(t, now);
    ctx.restore();
    drawNight(game, now);
    drawSnow(game, now);
    // A storm whites the edges out.
    if (game.storm && game.stormTime > 0) {
      ctx.fillStyle = 'rgba(230, 238, 248, 0.12)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  function draw({ screen, game, now, best }) {
    beginFrame();
    if (screen === SCREEN_TITLE) {
      drawTitle(game, now, best);
    } else if (screen === SCREEN_OVER) {
      drawWorld(game, now);
      drawHUD(game);
      drawOver(game, best);
    } else if (screen === SCREEN_PAUSED) {
      drawWorld(game, now);
      drawHUD(game);
      drawPaused();
    } else {
      drawWorld(game, now);
      drawHUD(game);
    }
  }

  return { draw, resize };
}
