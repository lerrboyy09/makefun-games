// NEON VOID — keyboard and mouse. One object holds the live input so
// the update loop never touches the DOM: keys, mouse position in canvas
// coordinates, firing state and the one-frame dash press.

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    moveX: 0,
    moveY: 0,
    mouseX: 640,
    mouseY: 300,
    firing: false,
    dashPressed: false,
    paused: false,
    restartPressed: false,
    startPressed: false,
    anyKey: false,
  };

  function refreshMove() {
    const left = input.keys.has('KeyA') || input.keys.has('ArrowLeft');
    const right = input.keys.has('KeyD') || input.keys.has('ArrowRight');
    const up = input.keys.has('KeyW') || input.keys.has('ArrowUp');
    const down = input.keys.has('KeyS') || input.keys.has('ArrowDown');
    let x = (right ? 1 : 0) - (left ? 1 : 0);
    let y = (down ? 1 : 0) - (up ? 1 : 0);
    const len = Math.hypot(x, y);
    if (len > 0) { x /= len; y /= len; }
    input.moveX = x;
    input.moveY = y;
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    input.keys.add(event.code);
    input.anyKey = true;
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') input.dashPressed = true;
    if (event.code === 'KeyP') input.paused = !input.paused;
    if (event.code === 'KeyR') input.restartPressed = true;
    if (event.code === 'Enter' || event.code === 'Space') input.startPressed = true;
    refreshMove();
  });

  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
    refreshMove();
  });

  canvas.addEventListener('mousemove', (event) => {
    const point = canvasPoint(event);
    input.mouseX = point.x;
    input.mouseY = point.y;
  });

  canvas.addEventListener('mousedown', (event) => {
    const point = canvasPoint(event);
    input.mouseX = point.x;
    input.mouseY = point.y;
    if (event.button === 0) input.firing = true;
    input.anyKey = true;
  });

  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) input.firing = false;
  });

  // The canvas never takes keyboard focus from the page, and a lost
  // window never leaves a key stuck down.
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.firing = false;
    refreshMove();
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  return input;
}
