// TUMBLEYARD main: game loop, HUD wiring, toolbar, challenges and shots.
// A physics sandbox: build contraptions from parts, break them, rebuild them.
import { createWorld, step } from './physics.js';
import { SCENES, YARD } from './scenes.js';
import { CHALLENGES, createChallengeState, updateChallenge } from './challenges.js';
import { createAudio } from './audio.js';
import { createParticles, burst, stepParticles, render } from './render.js';
import { TOOLS, createToolState, ghostFor, pointerDown, pointerUp, updateGrab, setGrabTarget } from './tools.js';
import { materialNames, MATERIALS } from './materials.js';

const params = new URLSearchParams(location.search);
const shot = params.get('shot') || '';
const seed = Number(params.get('seed') || '20261129');
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const VIEW = { w: YARD.w, h: YARD.h };
let scale = 1, offsetX = 0, offsetY = 0;

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const availW = window.innerWidth, availH = window.innerHeight;
  scale = Math.min(availW / VIEW.w, availH / VIEW.h);
  const cssW = VIEW.w * scale, cssH = VIEW.h * scale;
  offsetX = (availW - cssW) / 2;
  offsetY = (availH - cssH) / 2;
  canvas.style.width = cssW + 'px';
  canvas.style.height = cssH + 'px';
  canvas.style.left = offsetX + 'px';
  canvas.style.top = offsetY + 'px';
  canvas.width = Math.round(VIEW.w * scale * dpr);
  canvas.height = Math.round(VIEW.h * scale * dpr);
  ctx.setTransform(canvas.width / VIEW.w, 0, 0, canvas.height / VIEW.h, 0, 0);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const audio = createAudio();
const particles = createParticles();
const tools = createToolState();
const ui = { shake: 0, particles, ghost: null, grab: null };

// ---- world and scene ------------------------------------------------------
let world = createWorld({ seed });
let scene = null;
let challengeState = createChallengeState('tower');
let sceneName = 'tower';

function loadScene(name) {
  world = createWorld({ seed });
  const build = SCENES[name] ?? SCENES.tower;
  scene = build(world);
  sceneName = name;
  challengeState = createChallengeState(CHALLENGES[name] ? name : 'sandbox');
  challengeState.startedAt = world.time;
  updateChallengePanel();
  setStatus(CHALLENGES[challengeState.id].blurb);
}

function resetScene() {
  loadScene(sceneName);
  say('Scene reset.');
}

// ---- HUD ------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const statusEl = $('status');
const toastEl = $('toast');
const scoreEl = $('score');
const partsEl = $('parts');
const challengeTitle = $('challenge-title');
const challengeBlurb = $('challenge-blurb');
const challengeBar = $('challenge-bar');
const challengePct = $('challenge-pct');
const challengeStars = $('challenge-stars');

let toastTimer = 0;
function say(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

function setStatus(msg) { statusEl.textContent = msg; }

function updateChallengePanel() {
  const c = CHALLENGES[challengeState.id];
  challengeSel.value = challengeState.id;
  challengeTitle.textContent = c.title;
  challengeBlurb.textContent = c.blurb;
  renderChallenge();
}

function renderChallenge() {
  const c = CHALLENGES[challengeState.id];
  const pct = Math.round(challengeState.progress * 100);
  challengeBar.style.width = pct + '%';
  challengePct.textContent = challengeState.done ? 'Done!' : pct + '%';
  const stars = c.stars(challengeState);
  challengeStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  scoreEl.textContent = '★'.repeat(stars) + (stars ? '  ' : '') + (challengeState.done ? 'Challenge complete!' : 'Build, break, rebuild.');
}

// Toolbar buttons.
const toolbar = $('toolbar');
for (const t of TOOLS) {
  const b = document.createElement('button');
  b.className = 'tool';
  b.dataset.tool = t.id;
  b.title = `${t.name}  [${t.key}] — ${t.hint}`;
  b.innerHTML = `<span class="tool-key">${t.key.toUpperCase()}</span><span class="tool-name">${t.name}</span>`;
  b.addEventListener('click', () => selectTool(t.id));
  toolbar.appendChild(b);
}

function selectTool(id) {
  tools.active = id;
  tools.jointFrom = null;
  tools.grabbed = null;
  document.querySelectorAll('.tool').forEach((el) => el.classList.toggle('active', el.dataset.tool === id));
  const t = TOOLS.find((x) => x.id === id);
  setStatus(t.hint);
  audio.click();
}
selectTool('grab');

// Material picker.
const matRow = $('materials');
for (const name of materialNames()) {
  const m = MATERIALS[name];
  const b = document.createElement('button');
  b.className = 'mat';
  b.dataset.mat = name;
  b.title = `${m.name} — ${m.blurb}`;
  b.innerHTML = `<span class="swatch" style="background:${m.color};border-color:${m.edge}"></span>${m.name}`;
  b.addEventListener('click', () => {
    tools.material = name;
    document.querySelectorAll('.mat').forEach((el) => el.classList.toggle('active', el.dataset.mat === name));
    setStatus(m.blurb);
    audio.click();
  });
  matRow.appendChild(b);
}
document.querySelector('.mat[data-mat="wood"]').classList.add('active');

// Challenge selector.
const challengeSel = $('challenge-select');
for (const c of Object.values(CHALLENGES)) {
  const o = document.createElement('option');
  o.value = c.id; o.textContent = c.title;
  challengeSel.appendChild(o);
}
challengeSel.value = 'tower';
challengeSel.addEventListener('change', () => {
  loadScene(challengeSel.value);
  audio.click();
});

// Buttons: pause, step, gravity, sound, clear, reset.
let paused = false;
let timeScale = 1;
$('btn-pause').addEventListener('click', () => {
  paused = !paused;
  $('btn-pause').textContent = paused ? '▶ Play' : '⏸ Pause';
  setStatus(paused ? 'Paused. Press Space to resume.' : 'Running.');
});
$('btn-step').addEventListener('click', () => { paused = true; $('btn-pause').textContent = '▶ Play'; stepOnce(); });
$('btn-clear').addEventListener('click', () => {
  const keep = world.bodies.filter((b) => b.isStatic);
  world.bodies = keep;
  world.joints = [];
  world.wells = [];
  say('Yard cleared. Build something new.');
});
$('btn-reset').addEventListener('click', () => { resetScene(); });
$('btn-sound').addEventListener('click', () => {
  audio.setMuted(!audio.isMuted());
  $('btn-sound').textContent = audio.isMuted() ? '🔇 Sound off' : '🔊 Sound on';
});
const gravitySlider = $('gravity');
gravitySlider.addEventListener('input', () => {
  world.gravity = Number(gravitySlider.value);
  $('gravity-val').textContent = Math.round(world.gravity / 98) / 10 + 'g';
});
const speedSlider = $('speed');
speedSlider.addEventListener('input', () => {
  timeScale = Number(speedSlider.value);
  $('speed-val').textContent = timeScale.toFixed(1) + '×';
});

// Keyboard shortcuts.
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT')) return;
  const t = TOOLS.find((x) => x.key === e.key.toLowerCase());
  if (t) { selectTool(t.id); return; }
  if (e.code === 'Space') { e.preventDefault(); $('btn-pause').click(); }
  if (e.key === 'c' || e.key === 'C') $('btn-clear').click();
  if (e.key === 'r' || e.key === 'R') resetScene();
  if (e.key === 'w' || e.key === 'W') { tools.windHeld = true; }
});
window.addEventListener('keyup', (e) => {
  if (e.key === 'w' || e.key === 'W') { tools.windHeld = false; world.wind = 0; }
});

// ---- pointer ---------------------------------------------------------------
function toWorld(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) / rect.width * VIEW.w,
    y: (e.clientY - rect.top) / rect.height * VIEW.h,
  };
}

canvas.addEventListener('pointerdown', (e) => {
  audio.resume();
  canvas.setPointerCapture(e.pointerId);
  const p = toWorld(e);
  tools.mouse.x = p.x; tools.mouse.y = p.y;
  const msg = pointerDown(world, tools, p.x, p.y, audio);
  if (msg) say(msg);
});
canvas.addEventListener('pointermove', (e) => {
  const p = toWorld(e);
  tools.mouse.x = p.x; tools.mouse.y = p.y;
  setGrabTarget(tools, p.x, p.y);
  updateGhost();
});
canvas.addEventListener('pointerup', (e) => {
  const p = toWorld(e);
  const msg = pointerUp(world, tools, p.x, p.y, audio, () => { challengeState.partsUsed++; });
  if (msg) say(msg);
  updateGhost();
});
canvas.addEventListener('pointerleave', () => { ui.ghost = null; });

function updateGhost() {
  if (tools.mouse.down && (tools.active === 'ball' || tools.active === 'crate' || tools.active === 'wheel' || tools.active === 'plank')) {
    ui.ghost = ghostFor(tools.active, tools);
  } else if (!tools.mouse.down && (tools.active === 'ball' || tools.active === 'crate' || tools.active === 'wheel')) {
    ui.ghost = ghostFor(tools.active, tools);
  } else {
    ui.ghost = null;
  }
}

// ---- simulation loop -------------------------------------------------------
const STEP = 1 / 120;
let acc = 0;
let last = performance.now();
let fps = 60;
let fpsTimer = 0;

function stepOnce() {
  updateGrab(world, tools, STEP);
  step(world, STEP);
  drainImpacts();
}

function drainImpacts() {
  for (const imp of world.impacts) {
    if (imp.boom) {
      burst(particles, imp.x, imp.y, 900, '#ffb347', 26);
      burst(particles, imp.x, imp.y, 500, '#666', 14);
      ui.shake = Math.max(ui.shake, 14);
    } else {
      burst(particles, imp.x, imp.y, imp.speed, '#d8c9a8', Math.min(12, Math.round(imp.speed / 90)));
      ui.shake = Math.max(ui.shake, Math.min(7, imp.speed / 130));
    }
    audio.thud(imp.speed);
  }
  world.impacts.length = 0;
}

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  fpsTimer += dt;
  if (fpsTimer > 0.5) { fps = Math.round(1 / Math.max(dt, 0.001)); fpsTimer = 0; }
  if (!paused) {
    acc += dt * timeScale;
    let n = 0;
    while (acc >= STEP && n < 10) { stepOnce(); acc -= STEP; n++; }
    if (n === 10) acc = 0;
  }
  if (tools.windHeld) world.wind = 420 * tools.windDir;
  else if (!tools.mouse.down) world.wind = 0;
  stepParticles(particles, dt);
  ui.shake *= 0.88;
  if (ui.shake < 0.2) ui.shake = 0;
  // Challenge progress.
  const event = updateChallenge(world, challengeState, scene, dt);
  if (event) {
    say(event);
    audio.fanfare();
    renderChallenge();
  } else {
    renderChallenge();
  }
  // Grab line endpoints for the renderer.
  if (tools.grabbed) {
    const b = tools.grabbed.body;
    const c = Math.cos(b.angle), s = Math.sin(b.angle);
    ui.grab = {
      px: tools.grabbed.px, py: tools.grabbed.py,
      bx: b.x + tools.grabbed.lx * c - tools.grabbed.ly * s,
      by: b.y + tools.grabbed.lx * s + tools.grabbed.ly * c,
    };
  } else ui.grab = null;
  partsEl.textContent = `${world.bodies.length} parts · ${fps} fps`;
  render(ctx, world, VIEW, ui);
}

// ---- shots: deterministic staged scenes for screenshots -------------------
// ?shot=cover  tower mid-collapse, wrecking ball swinging in
// ?shot=bridge bridge with the wheel rolling across
// ?shot=bucket ball dropping toward the bucket
// ?shot=yard   free-play yard with catapult, seesaw and trampoline
const SHOT_SCENES = { cover: 'tower', bridge: 'bridge', bucket: 'bucket', yard: 'sandbox' };
const SHOT_PRE_STEPS = { cover: 150, bridge: 170, bucket: 130, yard: 200 };
if (shot && SHOT_SCENES[shot]) {
  loadScene(SHOT_SCENES[shot]);
  // Advance the simulation so the screenshot catches motion, not setup.
  const pre = SHOT_PRE_STEPS[shot] ?? 120;
  for (let i = 0; i < pre; i++) step(world, STEP);
  drainImpacts();
  world.impacts.length = 0;
  // Freeze the staged moment: the screenshot shows this exact frame.
  paused = true;
  document.getElementById('btn-pause').textContent = '▶ Play';
  document.getElementById('shot-badge').style.display = 'block';
} else {
  loadScene('tower');
}

requestAnimationFrame(frame);
window.__tumbleyard = { world, loadScene, resetScene, tools };
