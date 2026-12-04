// EMBERFALL — input.js
// One job: keys and mouse. It keeps the held keys, turns clicks into
// axe swings and placements, and turns number keys into hotbar use and
// build-menu crafting. It never draws and never moves the player itself.

// Held keys, by KeyboardEvent.code. main.js reads this every frame.
EF.keys = {};

// Mouse position in canvas pixels, and whether the button is down.
EF.mouse = { x: 640, y: 360, down: false };

// Wire the listeners to a canvas and a game. `hooks` is what the loop
// hands back: onSwing, onPlace, onStart — main.js supplies them.
EF.bindInput = function (canvas, g, hooks) {
  window.addEventListener('keydown', (e) => {
    EF.ensureAudio();
    if (e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    EF.keys[e.code] = true;
    if (g.status === 'title' && (e.code === 'Enter' || e.code === 'Space')) { hooks.onStart(); return; }
    if ((g.status === 'dead' || g.status === 'rescued') && e.code === 'KeyR') { hooks.onRestart(); return; }
    if (g.status !== 'playing') return;
    if (e.code === 'KeyB') { g.buildMenu = !g.buildMenu; g.placing = null; EF.playSound('click'); return; }
    if (e.code === 'Escape') { g.buildMenu = false; g.placing = null; return; }
    if (e.code === 'KeyE') { EF.interactStructure(g); return; }
    if (e.code === 'KeyM') { EF.audio.muted = !EF.audio.muted; return; }
    if (e.code === 'Space') { EF.swingAxe(g); return; }
    // Hotbar 1-8: use the item in that slot.
    if (/^Digit[1-8]$/.test(e.code)) {
      const idx = Number(e.code.slice(5)) - 1;
      // While the build menu is open, 1-5 craft instead of using.
      if (g.buildMenu && idx < EF.RECIPES.length) {
        const recipe = EF.RECIPES[idx];
        if (EF.craft(g, recipe.id)) EF.playSound('craft');
        return;
      }
      EF.useSlot(g, idx);
      return;
    }
    // Build menu open: 1-5 craft the recipe of that number.
    if (g.buildMenu && /^Digit[1-5]$/.test(e.code)) return; // handled above
  });
  window.addEventListener('keyup', (e) => { EF.keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k of Object.keys(EF.keys)) EF.keys[k] = false; });

  const toCanvas = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (EF.W / r.width), y: (e.clientY - r.top) * (EF.H / r.height) };
  };
  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvas(e);
    EF.mouse.x = p.x; EF.mouse.y = p.y;
    if (g.status === 'playing') EF.faceMouse(g, p.x, p.y);
  });
  canvas.addEventListener('mousedown', (e) => {
    EF.ensureAudio();
    const p = toCanvas(e);
    EF.mouse.x = p.x; EF.mouse.y = p.y; EF.mouse.down = true;
    if (g.status === 'title') { hooks.onStart(); return; }
    if (g.status === 'dead' || g.status === 'rescued') { hooks.onRestart(); return; }
    if (g.status !== 'playing') return;
    EF.faceMouse(g, p.x, p.y);
    // A click on the build menu crafts; a click on the island places or swings.
    if (g.buildMenu && EF.buildMenuHit(g, p.x, p.y)) return;
    if (g.placing) {
      if (EF.placeStructure(g, g.placing, p.x, p.y)) EF.playSound('craft');
      else EF.floater(g, p.x, p.y - 20, 'Cannot build here', '#e4572e');
      return;
    }
    EF.swingAxe(g);
  });
  canvas.addEventListener('mouseup', () => { EF.mouse.down = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
};

// Was the click on a recipe row of the build menu? Craft it if so.
// The menu's rows are laid out by render.js; this mirrors that layout.
EF.buildMenuHit = function (g, x, y) {
  const menu = EF.buildMenuRect();
  if (x < menu.x || x > menu.x + menu.w || y < menu.y || y > menu.y + menu.h) return false;
  const rowH = 62;
  const idx = Math.floor((y - menu.y - 34) / rowH);
  if (idx < 0 || idx >= EF.RECIPES.length) return true; // inside the menu, not on a row
  const recipe = EF.RECIPES[idx];
  if (EF.craft(g, recipe.id)) EF.playSound('craft');
  return true;
};

// The build menu's rectangle, shared with render.js so clicks and paint agree.
EF.buildMenuRect = function () {
  return { x: 390, y: 150, w: 500, h: 34 + EF.RECIPES.length * 62 + 16 };
};
