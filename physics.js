export const G = 9.81;
export const M1 = 1;
export const M2 = 1;
export const L1 = 1;
export const L2 = 1;
export const STEP_HZ = 480;
export const H = 1 / STEP_HZ;
export const TWIN_OFFSET_RAD = (0.05 * Math.PI) / 180;

export const DEFAULT_PARAMS = Object.freeze({
  g: G,
  m1: M1,
  m2: M2,
  l1: L1,
  l2: L2,
});

export const ENERGY_SCALE = G * (M1 + M2) * L1 + G * M2 * L2;

/**
 * Exact planar double-pendulum Euler-Lagrange time derivative.
 * State: [theta1, omega1, theta2, omega2], angles measured from downward vertical.
 */
export function deriv(s, params = DEFAULT_PARAMS) {
  const { g, m1, m2, l1, l2 } = params;
  const t1 = s[0];
  const w1 = s[1];
  const t2 = s[2];
  const w2 = s[3];

  const d = t1 - t2;
  const sinD = Math.sin(d);
  const cosD = Math.cos(d);
  const den = 2 * m1 + m2 - m2 * Math.cos(2 * d);

  const a1 =
    (-g * (2 * m1 + m2) * Math.sin(t1) -
      m2 * g * Math.sin(t1 - 2 * t2) -
      2 * sinD * m2 * (w2 * w2 * l2 + w1 * w1 * l1 * cosD)) /
    (l1 * den);

  const a2 =
    (2 * sinD * (w1 * w1 * l1 * (m1 + m2) + g * (m1 + m2) * Math.cos(t1) + w2 * w2 * l2 * m2 * cosD)) /
    (l2 * den);

  return [w1, a1, w2, a2];
}

export function rk4Step(s, h = H, params = DEFAULT_PARAMS) {
  const k1 = deriv(s, params);
  const k2 = deriv(
    [s[0] + 0.5 * h * k1[0], s[1] + 0.5 * h * k1[1], s[2] + 0.5 * h * k1[2], s[3] + 0.5 * h * k1[3]],
    params
  );
  const k3 = deriv(
    [s[0] + 0.5 * h * k2[0], s[1] + 0.5 * h * k2[1], s[2] + 0.5 * h * k2[2], s[3] + 0.5 * h * k2[3]],
    params
  );
  const k4 = deriv(
    [s[0] + h * k3[0], s[1] + h * k3[1], s[2] + h * k3[2], s[3] + h * k3[3]],
    params
  );

  return [
    s[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
    s[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
    s[2] + (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]),
    s[3] + (h / 6) * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3]),
  ];
}

export function energyBreakdown(s, params = DEFAULT_PARAMS) {
  const { g, m1, m2, l1, l2 } = params;
  const t1 = s[0];
  const w1 = s[1];
  const t2 = s[2];
  const w2 = s[3];

  const T =
    0.5 * (m1 + m2) * l1 * l1 * w1 * w1 +
    0.5 * m2 * l2 * l2 * w2 * w2 +
    m2 * l1 * l2 * w1 * w2 * Math.cos(t1 - t2);

  const V = -(m1 + m2) * g * l1 * Math.cos(t1) - m2 * g * l2 * Math.cos(t2);
  return { T, V, E: T + V };
}

export function energy(s, params = DEFAULT_PARAMS) {
  return energyBreakdown(s, params).E;
}

export function tipCoords(s, pivotX = 0, pivotY = 0, armPx = 1, params = DEFAULT_PARAMS) {
  const { l1, l2 } = params;
  const x1 = pivotX + l1 * armPx * Math.sin(s[0]);
  const y1 = pivotY + l1 * armPx * Math.cos(s[0]);
  const x2 = x1 + l2 * armPx * Math.sin(s[2]);
  const y2 = y1 + l2 * armPx * Math.cos(s[2]);
  return { x1, y1, x2, y2 };
}

export function normDeg(rad) {
  let deg = Math.round(((rad * 180) / Math.PI) % 360);
  if (deg > 180) deg -= 360;
  if (deg < -180) deg += 360;
  return deg;
}
