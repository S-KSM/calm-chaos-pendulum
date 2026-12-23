import test from 'node:test';
import assert from 'node:assert/strict';
import {
  G,
  H,
  STEP_HZ,
  ENERGY_SCALE,
  TWIN_OFFSET_RAD,
  deriv,
  rk4Step,
  energy,
  energyBreakdown,
  tipCoords,
} from '../physics.js';

test('equilibrium states have zero derivatives (intent: exact Euler-Lagrange resting points)', () => {
  const down = deriv([0, 0, 0, 0]);
  for (const x of down) assert.ok(Math.abs(x) < 1e-15);

  const up = deriv([Math.PI, 0, Math.PI, 0]);
  for (const x of up) assert.ok(Math.abs(x) < 1e-14);
});

test('mirror symmetry: negating angles and velocities negates deriv (intent: parity invariance)', () => {
  const s = [1.23, -0.75, -0.84, 1.42];
  const dPlus = deriv(s);
  const dMinus = deriv(s.map((v) => -v));
  for (let i = 0; i < 4; i++) {
    assert.ok(Math.abs(dPlus[i] + dMinus[i]) < 1e-13, `component ${i} broke symmetry`);
  }
});

test('small-angle in-phase normal mode matches analytical period (intent: linearized physics check)', () => {
  // For m1 = m2 = 1, L1 = L2 = 1: omega_- = sqrt((2 - sqrt(2)) * g / L), eigenvector theta2 = sqrt(2) * theta1
  const omegaMinus = Math.sqrt((2 - Math.SQRT2) * G);
  const expectedPeriod = (2 * Math.PI) / omegaMinus;
  const amp = 0.01;
  let s = [amp, 0, amp * Math.SQRT2, 0];

  let prevW1 = s[1];
  const zeroCrossings = [];
  const totalSteps = Math.ceil(6.0 * STEP_HZ);
  for (let i = 1; i <= totalSteps; i++) {
    s = rk4Step(s, H);
    if (prevW1 >= 0 && s[1] < 0) {
      // Positive peak (max theta1) occurs every period
      zeroCrossings.push(i * H);
    }
    prevW1 = s[1];
  }

  assert.ok(zeroCrossings.length >= 2, 'expected at least 2 full periods in 6 s');
  const measuredPeriod = zeroCrossings[1] - zeroCrossings[0];
  assert.ok(
    Math.abs(measuredPeriod - expectedPeriod) < 0.005,
    `measured period ${measuredPeriod.toFixed(4)} s vs expected ${expectedPeriod.toFixed(4)} s`
  );
});

test('RK4 at 480 Hz conserves energy within 0.001% over 60 s of chaotic motion (intent: 480 Hz stability spec)', () => {
  let s = [2.1, 0, 2.4, 0];
  const e0 = energy(s);
  const steps = 60 * STEP_HZ;
  let maxDriftPct = 0;

  for (let i = 0; i < steps; i++) {
    s = rk4Step(s, H);
    const driftPct = (Math.abs(energy(s) - e0) / ENERGY_SCALE) * 100;
    if (driftPct > maxDriftPct) maxDriftPct = driftPct;
  }

  assert.ok(
    maxDriftPct < 0.001,
    `max energy drift ${maxDriftPct.toFixed(6)}% exceeded 0.001% threshold`
  );
  assert.ok(
    maxDriftPct < 0.0001,
    `expected < 0.0001% drift at 480 Hz, got ${maxDriftPct.toFixed(6)}%`
  );
});

test('energyBreakdown returns T + V === E (intent: live math readout consistency)', () => {
  const s = [1.4, 2.2, -0.9, -1.7];
  const { T, V, E } = energyBreakdown(s);
  assert.ok(T > 0);
  assert.ok(Math.abs(T + V - E) < 1e-14);
});

test('twin pendulum (+0.05 deg) diverges chaotically from (2.1, 2.4) rad (intent: butterfly-effect spec)', () => {
  let sA = [2.1, 0, 2.4, 0];
  let sB = [2.1 + TWIN_OFFSET_RAD, 0, 2.4, 0];

  const distAt = (secTarget) => {
    const cA = tipCoords(sA, 0, 0, 1);
    const cB = tipCoords(sB, 0, 0, 1);
    return Math.hypot(cA.x2 - cB.x2, cA.y2 - cB.y2);
  };

  let d2 = 0;
  let d12 = 0;
  const steps = 12 * STEP_HZ;
  for (let i = 1; i <= steps; i++) {
    sA = rk4Step(sA, H);
    sB = rk4Step(sB, H);
    if (i === 2 * STEP_HZ) d2 = distAt(2);
    if (i === 12 * STEP_HZ) d12 = distAt(12);
  }

  assert.ok(d2 < 0.02, `expected small divergence at 2 s, got ${d2.toFixed(4)} m`);
  assert.ok(d12 > 0.4, `expected chaotic divergence by 12 s, got ${d12.toFixed(4)} m`);
});

test('tipCoords maps cardinal angles to expected canvas coordinates (intent: pointer drag & render geometry)', () => {
  const down = tipCoords([0, 0, 0, 0], 100, 50, 40);
  assert.ok(Math.abs(down.x1 - 100) < 1e-12);
  assert.ok(Math.abs(down.y1 - 90) < 1e-12);
  assert.ok(Math.abs(down.x2 - 100) < 1e-12);
  assert.ok(Math.abs(down.y2 - 130) < 1e-12);

  const right = tipCoords([Math.PI / 2, 0, 0, 0], 100, 50, 40);
  assert.ok(Math.abs(right.x1 - 140) < 1e-12);
  assert.ok(Math.abs(right.y1 - 50) < 1e-12);
  assert.ok(Math.abs(right.x2 - 140) < 1e-12);
  assert.ok(Math.abs(right.y2 - 90) < 1e-12);
});
