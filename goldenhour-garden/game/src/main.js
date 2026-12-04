// GOLDENHOUR GARDEN — Rooftop Plot 7: main loop, event wiring, self-test.
// A complete gardening game: till, plant, water, harvest through a 7-day season
// on a city rooftop at golden hour. Mouse + keyboard, desktop Chrome, offline.

import { W, H } from './config.js';
import { newGame, tick, computeScore } from './state.js';
import { draw, burst, sparkle, updateFx } from './render.js';
import { createUi, attachInput } from './input.js';
import { sfx, setMuted } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

// ---- entry point: a staged ?shot= scene, the self-test, or a live game ----
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 7);
let game;
if (shot) {
  game = stageShot(shot, seed);
  // The cover needs petals already drifting and a bloom burst mid-air.
  if (shot === 'cover') {
    burst(420, 380, '#ffb3c8', 30);
    burst(300, 420, '#ffd97a', 22);
    burst(520, 400, '#ff6b9d', 22);
    sparkle(300, 400, '#bfe9ff', 14);
  }
} else {
  game = newGame(seed);
}
const ui = createUi();

function drainEvents() {
  for (const ev of game.events) {
    const bedX = ev.c !== undefined ? 96 + ev.c * 80 + 31 : 320;
    const bedY = ev.r !== undefined ? 300 + ev.r * 68 + 26 : 380;
    if (ev.type === 'bloom') { burst(bedX, bedY, '#ffb3c8', 26); sfx.bloom(); }
    else if (ev.type === 'water') { sparkle(bedX, bedY, '#bfe9ff', 10); sfx.water(); }
    else if (ev.type === 'harvest') { burst(bedX, bedY, '#ffcf3d', 18, 'coin'); sfx.harvest(); }
    else if (ev.type === 'till') { sparkle(bedX, bedY, '#c9a06a', 8); sfx.till(); }
    else if (ev.type === 'plant') { sparkle(bedX, bedY, '#8fd14f', 8); sfx.plant(); }
    else if (ev.type === 'shoo') { burst(bedX, bedY, '#ffffff', 10, 'dot'); sfx.shoo(); }
    else if (ev.type === 'pest') { sfx.pest(); }
    else if (ev.type === 'buy' || ev.type === 'buyExtra') { sfx.buy(); }
  }
  game.events.length = 0;
}
attachInput(canvas, game, ui, (kind) => {
  if (kind === 'day') sfx.day();
  else if (kind === 'restart') sfx.day();
  else if (kind === 'mute') setMuted(game.muted);
  else if (kind === 'refill') sfx.water();
  else if (kind === 'tool' || kind === 'key') sfx.click();
  else if (kind === 'market') sfx.click();
  drainEvents();
});

// ---- self-test (?selftest=1): boots the real rules headlessly, reports ----
function selfTest() {
  const results = [];
  const check = (name, ok) => results.push({ name, ok: !!ok });
  try {
    const g = newGame(11);
    check('boots with 24 beds', g.beds.length === 24);
    check('starts day 1 with 24 coins', g.day === 1 && g.coins === 24);
    check('forecast covers 7 days', g.forecast.length === 7);
    const bed = g.beds[0];
    check('till works', (() => { const { till } = window.__testHooks; return till(g, bed); })());
    check('plant works', (() => { const { plant } = window.__testHooks; g.selectedCrop = 'carrot'; return plant(g, bed); })());
    check('water works', (() => { const { water } = window.__testHooks; return water(g, bed); })());
    check('moisture drains in sun', (() => {
      const { nextDay } = window.__testHooks;
      const before = bed.moisture;
      nextDay(g);
      return bed.moisture < before || g.weather.rain;
    })());
    check('crop grows through stages', bed.stage > 0 || bed.progress > 0);
    check('market buy spends coins', (() => {
      const { buySeeds } = window.__testHooks;
      const before = g.coins;
      return buySeeds(g, 'tomato', 1) && g.coins === before - 4;
    })());
    check('pest can be shooed', (() => {
      const { shooPest } = window.__testHooks;
      bed.pest = 'aphid';
      return shooPest(g, bed) && !bed.pest;
    })());
    check('harvest pays coins', (() => {
      const { harvest } = window.__testHooks;
      bed.stage = 4;
      const before = g.coins;
      return harvest(g, bed) && g.coins > before;
    })());
    check('day advances and festival scores on day 7', (() => {
      const { nextDay, computeScore } = window.__testHooks;
      while (g.day < 7) nextDay(g);
      nextDay(g);
      return g.phase === 'festival' && computeScore(g) >= 0;
    })());
    check('staged shots build', ['cover', 'plant', 'pest', 'end'].every((s) => { const sg = stageShot(s, 3); return sg && sg.beds.length === 24; }));
    check('no network requests (static files only)', performance.getEntriesByType('resource').every((r) => r.name.startsWith('http://localhost') || r.name.startsWith('file:') || !r.name.startsWith('http')));
  } catch (err) {
    results.push({ name: `threw: ${err.message}`, ok: false });
  }
  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  window.__selftest = { passed, total: results.length, failed: failed.map((f) => f.name), results };
  if (statusEl) statusEl.textContent = `Self-test ${passed}/${results.length} passed${failed.length ? `: failed ${failed.map((f) => f.name).join('; ')}` : ''}`;
  return window.__selftest;
}
// Expose the real rule functions to the self-test (same module scope, no eval).
window.__testHooks = null; // set below after imports resolve
import('./state.js').then((state) => {
  window.__testHooks = state;
  if (params.get('selftest') === '1') {
    const r = selfTest();
    // Draw the verdict on the canvas too, so a screenshot proves it.
    ctx.fillStyle = '#18202c';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = r.failed.length ? '#ff9d9d' : '#bfe9b0';
    ctx.font = '700 34px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`SELF-TEST ${r.passed}/${r.total} PASSED`, W / 2, 90);
    ctx.font = '16px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#fff6e0';
    r.results.forEach((res, i) => {
      ctx.textAlign = 'left';
      ctx.fillStyle = res.ok ? '#bfe9b0' : '#ff9d9d';
      ctx.fillText(`${res.ok ? '✓' : '✗'} ${res.name}`, 90, 140 + i * 28);
    });
  }
});

// ---- loop ----------------------------------------------------------------
let last = performance.now();
let t = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  t += dt;
  if (params.get('selftest') !== '1') {
    if (!shot) tick(game, dt); // staged shots freeze the moment; live games run the clock
    updateFx(dt);
    drainEvents();
    game.score = game.phase === 'festival' ? game.score : computeScore(game);
    draw(ctx, game, ui, t);
    if (game.phase === 'play') {
      const ripe = game.beds.filter((b) => b.crop && b.stage === 4 && !b.wilted).length;
      const pests = game.beds.filter((b) => b.pest).length;
      statusEl.textContent = `Day ${game.day} of 7, ${game.weather.name}, ${game.coins} coins, ${ripe} ripe, ${pests} pests.`;
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
