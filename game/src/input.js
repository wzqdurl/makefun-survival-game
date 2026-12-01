// Keyboard, mouse and touch input. The game reads a snapshot each step:
// movement (-1..1 on each axis), the aim point in world coordinates, and
// edge-triggered actions (swing, interact, eat, feed, cook, upgrade).

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  KeyE: 'interact',
  KeyQ: 'eat',
  KeyF: 'feed',
  KeyC: 'cook',
  KeyR: 'upgrade',
  Enter: 'confirm',
  Space: 'swing',
  KeyP: 'pause', Escape: 'pause',
  KeyM: 'mute',
};

export function createInput(canvas, toWorld) {
  const held = new Set();
  const pressed = new Set();
  let mouseX = 0;
  let mouseY = 0;
  let mouseDown = false;
  let mousePressed = false;
  // Touch: drag to move toward the finger, quick tap to swing at that point.
  let touchId = null;
  let touchX = 0;
  let touchY = 0;
  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartTime = 0;
  let touchActive = false;
  let touchTap = false;

  function keyName(event) {
    return KEYMAP[event.code] ?? null;
  }

  window.addEventListener('keydown', (event) => {
    const name = keyName(event);
    if (!name) return;
    if (['up', 'down', 'left', 'right', 'swing'].includes(name)) event.preventDefault();
    if (!event.repeat) pressed.add(name);
    held.add(name);
  });
  window.addEventListener('keyup', (event) => {
    const name = keyName(event);
    if (name) held.delete(name);
  });
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    mouseDown = true;
    mousePressed = true;
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
  });
  window.addEventListener('mouseup', () => { mouseDown = false; });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  canvas.addEventListener('touchstart', (event) => {
    event.preventDefault();
    const t = event.changedTouches[0];
    if (touchId !== null) return;
    touchId = t.identifier;
    const rect = canvas.getBoundingClientRect();
    touchX = t.clientX - rect.left;
    touchY = t.clientY - rect.top;
    touchStartX = touchX;
    touchStartY = touchY;
    touchStartTime = performance.now();
    touchActive = true;
  }, { passive: false });
  canvas.addEventListener('touchmove', (event) => {
    event.preventDefault();
    for (const t of event.changedTouches) {
      if (t.identifier !== touchId) continue;
      const rect = canvas.getBoundingClientRect();
      touchX = t.clientX - rect.left;
      touchY = t.clientY - rect.top;
    }
  }, { passive: false });
  canvas.addEventListener('touchend', (event) => {
    event.preventDefault();
    for (const t of event.changedTouches) {
      if (t.identifier !== touchId) continue;
      const moved = Math.hypot(touchX - touchStartX, touchY - touchStartY);
      if (performance.now() - touchStartTime < 250 && moved < 24) touchTap = true;
      touchId = null;
      touchActive = false;
    }
  }, { passive: false });

  function takeActions() {
    let menu = 0;
    if (pressed.has('confirm')) menu |= ACTION_CONFIRM;
    if (pressed.has('pause')) menu |= ACTION_PAUSE;
    if (pressed.has('mute')) menu |= ACTION_MUTE;
    pressed.clear();
    return { menu };
  }

  /**
   * One step's input. `view` is {width, height, scale, ox, oy}: the logical
   * view size (1280x720) and how it maps onto the canvas in CSS pixels.
   * `camera` is the world-space top-left of the view.
   */
  function readStep(view, camera) {
    const toLogicalX = (px) => (px - (view.ox ?? 0)) / view.scale;
    const toLogicalY = (py) => (py - (view.oy ?? 0)) / view.scale;
    let mx = 0;
    let my = 0;
    if (held.has('left')) mx -= 1;
    if (held.has('right')) mx += 1;
    if (held.has('up')) my -= 1;
    if (held.has('down')) my += 1;
    let aimScreenX = toLogicalX(mouseX);
    let aimScreenY = toLogicalY(mouseY);
    if (touchActive) {
      // Drag: walk toward the finger; aim at it too.
      const cx = view.width / 2;
      const cy = view.height / 2;
      const tx = toLogicalX(touchX);
      const ty = toLogicalY(touchY);
      const dx = tx - cx;
      const dy = ty - cy;
      const len = Math.hypot(dx, dy);
      if (len > 30) {
        mx = dx / len;
        my = dy / len;
      }
      aimScreenX = tx;
      aimScreenY = ty;
    }
    const aim = toWorld(aimScreenX, aimScreenY, camera);
    const swing = pressed.has('swing') || mousePressed || touchTap;
    const input = {
      mx, my,
      sprint: held.has('sprint'),
      aimX: aim.x,
      aimY: aim.y,
      swing,
      interact: pressed.has('interact'),
      eat: pressed.has('eat'),
      feed: pressed.has('feed'),
      cook: pressed.has('cook'),
      upgrade: pressed.has('upgrade'),
      confirm: pressed.has('confirm'),
    };
    pressed.clear();
    mousePressed = false;
    touchTap = false;
    return input;
  }

  return { takeActions, readStep };
}
