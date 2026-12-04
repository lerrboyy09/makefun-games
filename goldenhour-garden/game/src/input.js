// GOLDENHOUR GARDEN — input: mouse + keyboard, hit-testing beds, market and buttons.

import { W, H, GRID, COLS, ROWS, CROPS, cropById, TOOLS, EXTRAS } from './config.js';
import { bedAt, useToolOn, water, buySeeds, buyExtra, nextDay, restart } from './state.js';

export function createUi() {
  return {
    mouse: { x: -1, y: -1, inside: false, down: false },
    hoverBtn: null,
  };
}

export function bedAtPoint(x, y) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const bx = GRID.x + c * (GRID.w + GRID.gapX);
      const by = GRID.y + r * (GRID.h + GRID.gapY);
      if (x >= bx && x <= bx + GRID.w && y >= by && y <= by + GRID.h) return { c, r };
    }
  }
  return null;
}
function inRect(x, y, rx, ry, rw, rh) { return x >= rx && x <= rx + rw && y >= ry && y <= ry + rh; }

// Market packet hit-test (mirrors render.js drawMarket layout).
export function marketHit(x, y) {
  const x0 = 620, y0 = 290;
  for (let i = 0; i < CROPS.length; i++) {
    const px = x0 + 16 + (i % 6) * 104;
    const py = y0 + 56 + Math.floor(i / 6) * 62;
    if (inRect(x, y, px, py, 96, 54)) return { kind: 'seed', crop: CROPS[i].id };
  }
  for (let i = 0; i < EXTRAS.length; i++) {
    const px = x0 + 16 + i * 210;
    const py = y0 + 188;
    if (inRect(x, y, px, py, 200, 34)) return { kind: 'extra', extra: EXTRAS[i].id };
  }
  return null;
}
export function toolbarHit(x, y) {
  for (let i = 0; i < TOOLS.length; i++) {
    const px = 108 + i * 122;
    if (inRect(x, y, px, 550, 112, 46)) return TOOLS[i].id;
  }
  return null;
}

export function attachInput(canvas, g, ui, onEvent) {
  const toGame = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (W / rect.width),
      y: (e.clientY - rect.top) * (H / rect.height),
    };
  };
  const clickBed = (x, y) => {
    const cell = bedAtPoint(x, y);
    if (!cell) return false;
    const bed = bedAt(g, cell.c, cell.r);
    // Clicking the water tank refills the can.
    if (useToolOn(g, bed)) return true;
    return true; // a bed click always counts as handled (even a no-op till on tilled soil)
  };
  canvas.addEventListener('pointerdown', (e) => {
    const p = toGame(e);
    ui.mouse.down = true;
    if (g.phase === 'festival') {
      if (inRect(p.x, p.y, 540, 570, 200, 44)) { restart(g); onEvent('restart'); }
      return;
    }
    if (inRect(p.x, p.y, 1060, 18, 96, 40)) { nextDay(g); onEvent('day'); return; }
    if (inRect(p.x, p.y, 1166, 18, 44, 40)) { g.muted = !g.muted; onEvent('mute'); return; }
    // Water tank refill.
    if (inRect(p.x, p.y, 14, 322, 64, 138)) { g.can = 100; onEvent('refill'); return; }
    const tool = toolbarHit(p.x, p.y);
    if (tool) { g.tool = tool; onEvent('tool'); return; }
    const m = marketHit(p.x, p.y);
    if (m) {
      if (m.kind === 'seed') {
        if (g.selectedCrop === m.crop && g.tool === 'seed') buySeeds(g, m.crop, 1);
        else { g.selectedCrop = m.crop; g.tool = 'seed'; }
        onEvent('market');
      } else if (m.kind === 'extra') { buyExtra(g, m.extra); onEvent('market'); }
      return;
    }
    if (g.tool === 'can') { const cell = bedAtPoint(p.x, p.y); if (cell) water(g, bedAt(g, cell.c, cell.r)); }
    else clickBed(p.x, p.y);
    onEvent('action');
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = toGame(e);
    ui.mouse.x = p.x; ui.mouse.y = p.y; ui.mouse.inside = true;
    ui.hoverBtn = inRect(p.x, p.y, 1060, 18, 96, 40) ? 'next'
      : inRect(p.x, p.y, 1166, 18, 44, 40) ? 'mute' : null;
    // Drag the watering can across beds.
    if (ui.mouse.down && g.tool === 'can' && g.phase === 'play') {
      const cell = bedAtPoint(p.x, p.y);
      if (cell) water(g, bedAt(g, cell.c, cell.r));
    }
  });
  canvas.addEventListener('pointerup', () => { ui.mouse.down = false; });
  canvas.addEventListener('pointerleave', () => { ui.mouse.inside = false; ui.mouse.down = false; });
  window.addEventListener('keydown', (e) => {
    if (e.key === '1') g.tool = 'trowel';
    else if (e.key === '2') g.tool = 'seed';
    else if (e.key === '3') g.tool = 'can';
    else if (e.key === '4') g.tool = 'hand';
    else if (e.key === 'n' || e.key === 'N') { if (g.phase === 'play') { nextDay(g); onEvent('day'); } }
    else if (e.key === 'r' || e.key === 'R') { restart(g); onEvent('restart'); }
    else if (e.key === 'm' || e.key === 'M') { g.muted = !g.muted; onEvent('mute'); }
    else if (e.key === 'b' || e.key === 'B') { g.tool = 'seed'; }
    else return;
    onEvent('key');
  });
}
