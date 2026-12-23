import {
  L1,
  L2,
  H,
  TWIN_OFFSET_RAD,
  ENERGY_SCALE,
  rk4Step,
  energy,
  energyBreakdown,
  tipCoords,
  normDeg,
} from './physics.js';
import {
  PRESETS,
  PALETTES,
  paintBackground,
  fadeTrail,
  drawSmoothRibbon,
  renderPendulumOverlay,
  exportPng,
} from './renderer.js';
import { CalmAudioEngine } from './audio.js';

const stage = document.getElementById('stage');
const trailCanvas = document.getElementById('trail-canvas');
const uiCanvas = document.getElementById('ui-canvas');
const trailCtx = trailCanvas.getContext('2d');
const uiCtx = uiCanvas.getContext('2d');

const hudReadout = document.getElementById('hud-readout');
const stageHint = document.getElementById('stage-hint');
const statusLabel = document.getElementById('status-label');

const btnRun = document.getElementById('btn-run');
const btnSound = document.getElementById('btn-sound');
const volSlider = document.getElementById('vol-slider');
const btnTwin = document.getElementById('btn-twin');
const btnFade = document.getElementById('btn-fade');
const btnPreset = document.getElementById('btn-preset');
const btnClear = document.getElementById('btn-clear');
const btnPngArms = document.getElementById('btn-png-arms');
const btnSave = document.getElementById('btn-save');
const btnTryTwin = document.getElementById('btn-try-twin');

const paletteBtns = Array.from(document.querySelectorAll('[data-set-palette]'));
const voiceBtns = Array.from(document.querySelectorAll('[data-set-voice]'));

const mathDriftPill = document.getElementById('math-drift-pill');
const statT1 = document.getElementById('stat-t1');
const statT2 = document.getElementById('stat-t2');
const statW1 = document.getElementById('stat-w1');
const statW2 = document.getElementById('stat-w2');
const statT = document.getElementById('stat-T');
const statV = document.getElementById('stat-V');
const statE = document.getElementById('stat-E');
const statTime = document.getElementById('stat-time');
const energyBarT = document.getElementById('energy-bar-t');

const REDUCED_MOTION = !!(
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
);

const audio = new CalmAudioEngine();

const cfg = {
  theta1Deg: PRESETS[0].t1,
  theta2Deg: PRESETS[0].t2,
  palette: 'nebula',
  musicVoice: 'bowls',
  soundOn: false,
  trailMode: 'persist',
  twin: false,
  includeArmsInPng: true,
  running: !REDUCED_MOTION,
  preset: 0,
};

let width = 960;
let height = 560;
let dpr = 1;
let pivotX = 480;
let pivotY = 246;
let armPx = 110;

let state = [(cfg.theta1Deg * Math.PI) / 180, 0, (cfg.theta2Deg * Math.PI) / 180, 0];
let stateTwin = [state[0] + TWIN_OFFSET_RAD, 0, state[2], 0];
let e0 = energy(state);

let lastTip = null;
let lastMid = null;
let lastTipTwin = null;
let lastMidTwin = null;

let dragTarget = null; // 1 | 2 | null
let accumulator = 0;
let lastFrameMs = 0;
let lastReadoutMs = 0;
let prevW2 = 0;
let prevT2Sin = Math.sin(state[2]);
let simTime = 0;
let lastExportInfo = null;

function clearTrail() {
  paintBackground(trailCtx, width, height, pivotX, pivotY, armPx, PALETTES[cfg.palette]);
  lastTip = null;
  lastMid = null;
  lastTipTwin = null;
  lastMidTwin = null;
}

function stepPhysics(dt, emitSound) {
  accumulator += dt;
  while (accumulator >= H) {
    state = rk4Step(state, H);
    if (cfg.twin) stateTwin = rk4Step(stateTwin, H);
    accumulator -= H;
    simTime += H;
  }

  const pal = PALETTES[cfg.palette];
  const c = tipCoords(state, pivotX, pivotY, armPx);
  const speed = Math.hypot(
    L1 * state[1] * Math.cos(state[0]) + L2 * state[3] * Math.cos(state[2]),
    L1 * state[1] * Math.sin(state[0]) + L2 * state[3] * Math.sin(state[2])
  );
  const speedNorm = Math.min(1, speed / 9.5);
  const heightNorm = Math.max(
    0,
    Math.min(1, (2 - (Math.cos(state[0]) + Math.cos(state[2]))) / 4)
  );

  if (lastTip) {
    lastMid = drawSmoothRibbon(trailCtx, lastTip, lastMid, c, speedNorm, pal, false);
  }
  lastTip = c;

  if (cfg.twin) {
    const ct = tipCoords(stateTwin, pivotX, pivotY, armPx);
    const spT = Math.min(1, Math.hypot(stateTwin[1], stateTwin[3]) / 10);
    if (lastTipTwin) {
      lastMidTwin = drawSmoothRibbon(trailCtx, lastTipTwin, lastMidTwin, ct, spT, pal, true);
    }
    lastTipTwin = ct;
  }

  if (emitSound) {
    audio.modulate(speedNorm, heightNorm);
    const s2 = Math.sin(state[2]);
    const turned = (prevW2 > 0 && state[3] <= 0) || (prevW2 < 0 && state[3] >= 0);
    const crossed = (prevT2Sin < 0 && s2 >= 0) || (prevT2Sin > 0 && s2 <= 0);
    if (turned || (cfg.musicVoice === 'chimes' && crossed)) {
      const angleNorm = (Math.sin(state[2]) + 1) * 0.5;
      audio.trigger(angleNorm, speedNorm);
    }
    prevW2 = state[3];
    prevT2Sin = s2;
  }
}

function prewarmTrail(frames) {
  if (frames <= 0) return;
  const savedRun = cfg.running;
  cfg.running = true;
  for (let i = 0; i < frames; i++) {
    stepPhysics(1 / 60, false);
  }
  cfg.running = savedRun;
}

function updateReadouts(force = false) {
  const now = performance.now();
  if (!force && !dragTarget && now - lastReadoutMs < 100) return;
  lastReadoutMs = now;

  const { T, V, E } = energyBreakdown(state);
  const driftPct = (Math.abs(E - e0) / ENERGY_SCALE) * 100;
  const t1d = normDeg(state[0]);
  const t2d = normDeg(state[2]);

  hudReadout.textContent = `θ₁ ${t1d}° · θ₂ ${t2d}° · ΔE ${driftPct.toFixed(4)}%`;
  mathDriftPill.textContent = `ΔE ${driftPct.toFixed(5)}%`;
  statT1.textContent = `${t1d.toFixed(1)}°`;
  statT2.textContent = `${t2d.toFixed(1)}°`;
  statW1.textContent = `${state[1].toFixed(2)} rad/s`;
  statW2.textContent = `${state[3].toFixed(2)} rad/s`;
  statT.textContent = `${T.toFixed(2)} J`;
  statV.textContent = `${V.toFixed(2)} J`;
  statE.textContent = `${E.toFixed(2)} J`;
  statTime.textContent = `${simTime.toFixed(1)} s`;

  // Shift V above its minimum (-ENERGY_SCALE) so kinetic share is intuitive on [0%, 100%]
  const vShifted = Math.max(0, V + ENERGY_SCALE);
  const totalShifted = Math.max(1e-6, T + vShifted);
  const tPct = Math.max(0, Math.min(100, (T / totalShifted) * 100));
  energyBarT.style.width = `${tPct.toFixed(1)}%`;
}

function renderUI(forceReadout = false) {
  renderPendulumOverlay({
    uiCtx,
    width,
    height,
    pivotX,
    pivotY,
    armPx,
    state,
    stateTwin,
    twinOn: cfg.twin,
    dragTarget,
    pal: PALETTES[cfg.palette],
  });
  updateReadouts(forceReadout);
}

function syncButtons() {
  document.documentElement.setAttribute('data-palette', cfg.palette);
  btnRun.textContent = cfg.running ? 'Pause' : 'Play';
  btnRun.setAttribute('aria-pressed', String(cfg.running));
  btnSound.textContent = cfg.soundOn ? 'Music on' : 'Music off';
  btnSound.setAttribute('aria-pressed', String(cfg.soundOn));
  btnTwin.setAttribute('aria-pressed', String(cfg.twin));
  btnFade.textContent = cfg.trailMode === 'fade' ? 'Fade on' : 'Fade off';
  btnFade.setAttribute('aria-pressed', String(cfg.trailMode === 'fade'));
  btnPngArms.setAttribute('aria-pressed', String(cfg.includeArmsInPng));
  btnPngArms.classList.toggle('is-active', cfg.includeArmsInPng);

  for (const b of paletteBtns) {
    b.classList.toggle('is-active', b.getAttribute('data-set-palette') === cfg.palette);
  }
  for (const b of voiceBtns) {
    b.classList.toggle('is-active', b.getAttribute('data-set-voice') === cfg.musicVoice);
  }
}

function defaultStatusText() {
  if (!cfg.running) return 'Paused';
  if (cfg.soundOn) {
    const label = cfg.musicVoice === 'ambient_pad' ? 'pad' : cfg.musicVoice;
    return `Audio: ${label}`;
  }
  return 'RK4 480 Hz';
}

function resetToAngles(t1Deg, t2Deg, warmFrames) {
  cfg.theta1Deg = t1Deg;
  cfg.theta2Deg = t2Deg;
  state = [(t1Deg * Math.PI) / 180, 0, (t2Deg * Math.PI) / 180, 0];
  stateTwin = [state[0] + TWIN_OFFSET_RAD, 0, state[2], 0];
  e0 = energy(state);
  accumulator = 0;
  simTime = 0;
  prevW2 = 0;
  prevT2Sin = Math.sin(state[2]);
  clearTrail();
  if (warmFrames > 0) prewarmTrail(warmFrames);
  renderUI(true);
}

function resize() {
  const rect = stage.getBoundingClientRect();
  const newW = Math.max(280, Math.round(rect.width));
  const newH = Math.max(240, Math.round(rect.height));
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (newW === width && newH === height && trailCanvas.width === Math.round(newW * dpr)) return;

  width = newW;
  height = newH;
  trailCanvas.width = Math.round(width * dpr);
  trailCanvas.height = Math.round(height * dpr);
  uiCanvas.width = Math.round(width * dpr);
  uiCanvas.height = Math.round(height * dpr);
  trailCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  uiCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  pivotX = width * 0.5;
  pivotY = height * 0.45;
  armPx = Math.min(width, height) * 0.21;

  clearTrail();
  prewarmTrail(150);
  renderUI(true);
}

function pointerPos(e) {
  const r = uiCanvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function updateDrag(p) {
  if (!dragTarget) return;
  if (dragTarget === 1) {
    const t1 = Math.atan2(p.x - pivotX, p.y - pivotY);
    state = [t1, 0, state[2], 0];
  } else {
    const c = tipCoords(state, pivotX, pivotY, armPx);
    const t2 = Math.atan2(p.x - c.x1, p.y - c.y1);
    state = [state[0], 0, t2, 0];
  }
  cfg.theta1Deg = normDeg(state[0]);
  cfg.theta2Deg = normDeg(state[2]);
  stateTwin = [state[0] + TWIN_OFFSET_RAD, 0, state[2], 0];
  e0 = energy(state);
  simTime = 0;
  clearTrail();
  renderUI(true);
}

uiCanvas.addEventListener('pointerdown', (e) => {
  const p = pointerPos(e);
  const c = tipCoords(state, pivotX, pivotY, armPx);
  const d1 = Math.hypot(p.x - c.x1, p.y - c.y1);
  const d2 = Math.hypot(p.x - c.x2, p.y - c.y2);
  dragTarget = d1 <= 38 && d1 < d2 ? 1 : 2;
  uiCanvas.setPointerCapture(e.pointerId);
  uiCanvas.classList.add('is-dragging');
  audio.syncRun(false);
  stageHint.style.opacity = '0';
  updateDrag(p);
});

uiCanvas.addEventListener('pointermove', (e) => {
  if (!dragTarget) return;
  updateDrag(pointerPos(e));
});

function endDrag() {
  if (!dragTarget) return;
  dragTarget = null;
  uiCanvas.classList.remove('is-dragging');
  accumulator = 0;
  simTime = 0;
  prevW2 = 0;
  prevT2Sin = Math.sin(state[2]);
  cfg.running = true;
  audio.syncRun(true);
  syncButtons();
  statusLabel.textContent = defaultStatusText();
}

uiCanvas.addEventListener('pointerup', endDrag);
uiCanvas.addEventListener('pointercancel', endDrag);

// Keyboard angle nudges on canvas
uiCanvas.addEventListener('keydown', (e) => {
  const stepDeg = e.shiftKey ? 1 : 3;
  let handled = true;
  if (e.key === 'ArrowLeft') {
    cfg.theta1Deg = normDeg(state[0] - (stepDeg * Math.PI) / 180);
  } else if (e.key === 'ArrowRight') {
    cfg.theta1Deg = normDeg(state[0] + (stepDeg * Math.PI) / 180);
  } else if (e.key === 'ArrowUp') {
    cfg.theta2Deg = normDeg(state[2] + (stepDeg * Math.PI) / 180);
  } else if (e.key === 'ArrowDown') {
    cfg.theta2Deg = normDeg(state[2] - (stepDeg * Math.PI) / 180);
  } else {
    handled = false;
  }

  if (handled) {
    e.preventDefault();
    stageHint.style.opacity = '0';
    resetToAngles(cfg.theta1Deg, cfg.theta2Deg, 0);
  }
});

function toggleRun() {
  cfg.running = !cfg.running;
  audio.syncRun(cfg.running);
  syncButtons();
  statusLabel.textContent = defaultStatusText();
}

function toggleSound() {
  cfg.soundOn = !cfg.soundOn;
  const ok = audio.setEnabled(cfg.soundOn, cfg.running);
  if (!ok) {
    cfg.soundOn = false;
    statusLabel.textContent = 'Web Audio unavailable';
  } else {
    statusLabel.textContent = defaultStatusText();
  }
  syncButtons();
}

btnRun.addEventListener('click', toggleRun);
btnSound.addEventListener('click', toggleSound);

volSlider.addEventListener('input', () => {
  audio.setVolume(Number(volSlider.value) / 100);
});

btnTwin.addEventListener('click', () => {
  cfg.twin = !cfg.twin;
  stateTwin = [state[0] + TWIN_OFFSET_RAD, state[1], state[2], state[3]];
  lastTipTwin = null;
  lastMidTwin = null;
  syncButtons();
  renderUI(true);
});

if (btnTryTwin) {
  btnTryTwin.addEventListener('click', () => {
    if (!cfg.twin) {
      cfg.twin = true;
      stateTwin = [state[0] + TWIN_OFFSET_RAD, state[1], state[2], state[3]];
      lastTipTwin = null;
      lastMidTwin = null;
      syncButtons();
      renderUI(true);
    }
    window.scrollTo({ top: 0, behavior: REDUCED_MOTION ? 'auto' : 'smooth' });
  });
}

btnFade.addEventListener('click', () => {
  cfg.trailMode = cfg.trailMode === 'fade' ? 'persist' : 'fade';
  syncButtons();
});

btnPreset.addEventListener('click', () => {
  cfg.preset = (cfg.preset + 1) % PRESETS.length;
  const pr = PRESETS[cfg.preset];
  statusLabel.textContent = `Arc: ${pr.name}`;
  stageHint.style.opacity = '0';
  resetToAngles(pr.t1, pr.t2, 120);
});

btnClear.addEventListener('click', () => {
  clearTrail();
  statusLabel.textContent = 'Trail cleared';
});

btnPngArms.addEventListener('click', () => {
  cfg.includeArmsInPng = !cfg.includeArmsInPng;
  syncButtons();
});

btnSave.addEventListener('click', async () => {
  statusLabel.textContent = 'Rendering PNG...';
  try {
    const info = await exportPng({
      trailCanvas,
      uiCanvas,
      width,
      height,
      palette: cfg.palette,
      theta1Deg: cfg.theta1Deg,
      theta2Deg: cfg.theta2Deg,
      simTime,
      includeArms: cfg.includeArmsInPng,
    });
    lastExportInfo = {
      filename: info.filename,
      byteLength: info.byteLength,
      width: info.width,
      height: info.height,
    };
    statusLabel.textContent = `Saved ${info.filename}`;
  } catch (_) {
    statusLabel.textContent = 'PNG export failed';
  }
});

for (const b of paletteBtns) {
  b.addEventListener('click', () => {
    cfg.palette = b.getAttribute('data-set-palette');
    syncButtons();
    clearTrail();
    prewarmTrail(120);
    renderUI(true);
  });
}

for (const b of voiceBtns) {
  b.addEventListener('click', () => {
    cfg.musicVoice = b.getAttribute('data-set-voice');
    audio.setVoice(cfg.musicVoice);
    statusLabel.textContent = defaultStatusText();
    syncButtons();
  });
}

// Global shortcuts: M mutes/unmutes music, Space toggles Play/Pause when not in a control
window.addEventListener('keydown', (e) => {
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.key === 'm' || e.key === 'M') {
    e.preventDefault();
    toggleSound();
  } else if (e.key === ' ' && e.target !== btnRun && e.target !== btnSound) {
    if (e.target === document.body || e.target === uiCanvas) {
      e.preventDefault();
      toggleRun();
    }
  }
});

function loop(now) {
  if (!lastFrameMs) lastFrameMs = now;
  const dt = Math.min(0.05, Math.max(0, (now - lastFrameMs) / 1000));
  lastFrameMs = now;

  if (cfg.running && !dragTarget) {
    if (cfg.trailMode === 'fade') {
      fadeTrail(trailCtx, width, height, PALETTES[cfg.palette]);
    }
    stepPhysics(dt, true);
  }
  renderUI(false);
  requestAnimationFrame(loop);
}

window.__calmChaosDebug = () => ({
  cfg: { ...cfg },
  state: [...state],
  simTime,
  driftPct: (Math.abs(energy(state) - e0) / ENERGY_SCALE) * 100,
  audio: audio.getDebugState(),
  lastExportInfo,
});

syncButtons();
statusLabel.textContent = defaultStatusText();
resize();
window.addEventListener('resize', resize);
requestAnimationFrame(loop);
