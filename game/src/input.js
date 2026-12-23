// Keyboard and mouse input. Keys: arrows/WASD drive, Space uses the item, Shift drifts,
// P/Esc pauses, R restarts, H help, M mute, Enter confirms. On-screen hold buttons
// (drawn by the renderer) let the mouse drive too; their rectangles live here so the
// renderer and the hit-testing always agree.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_HELP = 8;
export const ACTION_MUTE = 16;

/** Hold-button rectangles in screen space, given the canvas size. */
export function holdButtons(w, h) {
  const r = 34;
  return [
    { id: 'left', label: '◀', x: 58, y: h - 58, r },
    { id: 'right', label: '▶', x: 140, y: h - 58, r },
    { id: 'down', label: '▼', x: w - 140, y: h - 58, r },
    { id: 'up', label: '▲', x: w - 58, y: h - 58, r },
    { id: 'drift', label: 'DRIFT', x: w - 58, y: h - 140, r: 30 },
    { id: 'item', label: 'ITEM', x: w - 140, y: h - 140, r: 30 },
  ];
}

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'drift', ShiftRight: 'drift',
};

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false, drift: false };
  const mouseHeld = new Set();
  let actions = 0;
  let itemQueued = false;
  let clickPoint = null;

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const dir = KEYMAP[e.code];
    if (dir) { held[dir] = true; e.preventDefault(); return; }
    if (e.code === 'Space') { itemQueued = true; actions |= ACTION_CONFIRM; e.preventDefault(); }
    else if (e.code === 'Enter') actions |= ACTION_CONFIRM;
    else if (e.code === 'KeyP' || e.code === 'Escape') actions |= ACTION_PAUSE;
    else if (e.code === 'KeyR') actions |= ACTION_RESTART;
    else if (e.code === 'KeyH') actions |= ACTION_HELP;
    else if (e.code === 'KeyM') actions |= ACTION_MUTE;
  });
  window.addEventListener('keyup', (e) => {
    const dir = KEYMAP[e.code];
    if (dir) held[dir] = false;
  });
  window.addEventListener('blur', () => {
    for (const k of Object.keys(held)) held[k] = false;
    mouseHeld.clear();
  });

  function pointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }
  canvas.addEventListener('pointerdown', (e) => {
    const p = pointerPos(e);
    clickPoint = p;
    for (const b of holdButtons(canvas.width, canvas.height)) {
      if (Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 6) {
        if (b.id === 'item') itemQueued = true;
        else mouseHeld.add(b.id);
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    actions |= ACTION_CONFIRM;
  });
  const release = (e) => {
    const p = pointerPos(e);
    for (const b of holdButtons(canvas.width, canvas.height)) {
      if (Math.hypot(p.x - b.x, p.y - b.y) <= b.r + 14) mouseHeld.delete(b.id);
    }
    if (e.type === 'pointerup' || e.type === 'pointercancel') mouseHeld.clear();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  return {
    /** Current driving controls; `item` is an edge trigger consumed by reading. */
    controls() {
      const item = itemQueued;
      itemQueued = false;
      return {
        up: held.up || mouseHeld.has('up'),
        down: held.down || mouseHeld.has('down'),
        left: held.left || mouseHeld.has('left'),
        right: held.right || mouseHeld.has('right'),
        drift: held.drift || mouseHeld.has('drift'),
        item,
      };
    },
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
    takeClick() {
      const c = clickPoint;
      clickPoint = null;
      return c;
    },
    mouseHeld,
  };
}
