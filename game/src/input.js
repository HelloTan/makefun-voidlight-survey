// Input for Voidlight Survey: keyboard thrust/turn/scan/survey and mouse nav-target
// clicks. The world reads a plain object each step; the page reads edge actions.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

export function createInput(canvas, onNavigate) {
  const keys = new Set();
  let actions = 0;
  let scanQueued = false;
  let navTarget = null;

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space') scanQueued = true;
    if (event.code === 'Space' || event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onBlur() {
    keys.clear();
  }

  function onClick(event) {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    navTarget = { x, y };
    if (onNavigate) onNavigate(x, y);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('click', onClick);

  return {
    /** The world step input for this frame. */
    read() {
      const left = keys.has('KeyA') || keys.has('ArrowLeft');
      const right = keys.has('KeyD') || keys.has('ArrowRight');
      return {
        thrust: keys.has('KeyW') || keys.has('ArrowUp'),
        turn: (left ? -1 : 0) + (right ? 1 : 0),
        brake: keys.has('KeyS') || keys.has('ArrowDown'),
        scan: false, // scans are edge-triggered: see takeScan
        survey: keys.has('KeyE'),
        dock: keys.has('KeyE'),
      };
    },
    /** True once per Space press: the scan fires on the press, not the hold. */
    takeScan() {
      const queued = scanQueued;
      scanQueued = false;
      return queued;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    get navTarget() {
      return navTarget;
    },
    clearNav() {
      navTarget = null;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('click', onClick);
    },
  };
}
