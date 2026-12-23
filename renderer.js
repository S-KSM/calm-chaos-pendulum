import { tipCoords } from './physics.js';

export const PRESETS = [
  { name: 'Lotus', t1: 120, t2: 138 },
  { name: 'High arc', t1: 156, t2: 168 },
  { name: 'Lantern', t1: 108, t2: -146 },
  { name: 'Drift', t1: 132, t2: 96 },
];

export const PALETTES = {
  nebula: {
    label: 'Aurora',
    bgInner: '#0f1636',
    bgOuter: '#050712',
    ring: 'rgba(130, 175, 255, 0.12)',
    rod: 'rgba(218, 232, 255, 0.56)',
    rodTwin: 'rgba(255, 168, 198, 0.34)',
    bob1: '#cfe6ff',
    bob2: '#7ce8ff',
    bobTwin: '#ff9ec4',
    caption: 'rgba(240, 244, 255, 0.55)',
    additive: true,
    fadeRgb: '6, 9, 20',
    trailColor(speedNorm, twin) {
      if (twin) {
        const h = 328 + 32 * speedNorm;
        return `hsla(${h.toFixed(1)}, 92%, ${(66 + 12 * speedNorm).toFixed(1)}%, ${(0.42 + 0.36 * speedNorm).toFixed(3)})`;
      }
      const h = 192 + 95 * speedNorm;
      return `hsla(${h.toFixed(1)}, 96%, ${(62 + 16 * speedNorm).toFixed(1)}%, ${(0.46 + 0.38 * speedNorm).toFixed(3)})`;
    },
    sparkColor(speedNorm) {
      return speedNorm > 0.72 ? `rgba(255, 214, 152, ${((speedNorm - 0.65) * 0.55).toFixed(3)})` : null;
    },
  },
  ember: {
    label: 'Ember',
    bgInner: '#281a12',
    bgOuter: '#0f0b08',
    ring: 'rgba(244, 196, 106, 0.12)',
    rod: 'rgba(248, 224, 184, 0.55)',
    rodTwin: 'rgba(182, 198, 220, 0.34)',
    bob1: '#f5d7a8',
    bob2: '#f4b756',
    bobTwin: '#a8c7e8',
    caption: 'rgba(248, 235, 218, 0.55)',
    additive: true,
    fadeRgb: '18, 14, 11',
    trailColor(speedNorm, twin) {
      if (twin) {
        return `hsla(${(210 + 18 * speedNorm).toFixed(1)}, 65%, ${(66 + 10 * speedNorm).toFixed(1)}%, ${(0.38 + 0.32 * speedNorm).toFixed(3)})`;
      }
      const h = 22 + 24 * speedNorm;
      return `hsla(${h.toFixed(1)}, 92%, ${(54 + 18 * speedNorm).toFixed(1)}%, ${(0.44 + 0.38 * speedNorm).toFixed(3)})`;
    },
    sparkColor(speedNorm) {
      return speedNorm > 0.75 ? `rgba(255, 232, 182, ${((speedNorm - 0.7) * 0.5).toFixed(3)})` : null;
    },
  },
  paper: {
    label: 'Watercolor',
    bgInner: '#fffbf2',
    bgOuter: '#f2e8d6',
    ring: 'rgba(26, 26, 26, 0.09)',
    rod: 'rgba(42, 38, 32, 0.55)',
    rodTwin: 'rgba(196, 78, 72, 0.34)',
    bob1: '#2f2a22',
    bob2: '#1a7a7e',
    bobTwin: '#d65d58',
    caption: 'rgba(30, 26, 20, 0.55)',
    additive: false,
    fadeRgb: '250, 243, 229',
    trailColor(speedNorm, twin) {
      if (twin) {
        return `hsla(${(6 + 14 * speedNorm).toFixed(1)}, 66%, ${(52 - 6 * speedNorm).toFixed(1)}%, ${(0.26 + 0.24 * speedNorm).toFixed(3)})`;
      }
      const h = 178 - 18 * speedNorm;
      return `hsla(${h.toFixed(1)}, 58%, ${(34 + 10 * speedNorm).toFixed(1)}%, ${(0.24 + 0.24 * speedNorm).toFixed(3)})`;
    },
    sparkColor(speedNorm) {
      return speedNorm > 0.72 ? `rgba(206, 148, 46, ${((speedNorm - 0.65) * 0.24).toFixed(3)})` : null;
    },
  },
};

export function paintBackground(ctx, w, h, pivotX, pivotY, armPx, pal) {
  const grad = ctx.createRadialGradient(
    pivotX,
    pivotY,
    armPx * 0.15,
    pivotX,
    pivotY,
    Math.max(w, h) * 0.72
  );
  grad.addColorStop(0, pal.bgInner);
  grad.addColorStop(1, pal.bgOuter);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.strokeStyle = pal.ring;
  ctx.lineWidth = 1;
  for (const r of [armPx, armPx * 2]) {
    ctx.beginPath();
    ctx.arc(pivotX, pivotY, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function fadeTrail(trailCtx, width, height, pal) {
  trailCtx.save();
  trailCtx.globalCompositeOperation = 'source-over';
  trailCtx.fillStyle = `rgba(${pal.fadeRgb}, 0.032)`;
  trailCtx.fillRect(0, 0, width, height);
  trailCtx.restore();
}

export function drawSmoothRibbon(trailCtx, prev, prevMid, curr, speedNorm, pal, twin) {
  const mid = { x2: (prev.x2 + curr.x2) * 0.5, y2: (prev.y2 + curr.y2) * 0.5 };
  const start = prevMid || prev;

  trailCtx.save();
  trailCtx.globalCompositeOperation = pal.additive ? 'lighter' : 'source-over';
  trailCtx.lineCap = 'butt';
  trailCtx.lineJoin = 'round';
  trailCtx.strokeStyle = pal.trailColor(speedNorm, twin);
  trailCtx.lineWidth = twin ? 1.25 + speedNorm * 0.9 : 1.7 + speedNorm * 1.4;
  trailCtx.beginPath();
  trailCtx.moveTo(start.x2, start.y2);
  trailCtx.quadraticCurveTo(prev.x2, prev.y2, mid.x2, mid.y2);
  trailCtx.stroke();

  if (!twin && pal.additive) {
    trailCtx.lineWidth = 5.4 + speedNorm * 3.4;
    trailCtx.globalAlpha = 0.16;
    trailCtx.stroke();
  }

  const spark = !twin && pal.sparkColor(speedNorm);
  if (spark) {
    trailCtx.fillStyle = spark;
    trailCtx.beginPath();
    trailCtx.arc(mid.x2, mid.y2, 1.4 + speedNorm * 1.1, 0, Math.PI * 2);
    trailCtx.fill();
  }

  trailCtx.restore();
  return mid;
}

export function renderPendulumOverlay({
  uiCtx,
  width,
  height,
  pivotX,
  pivotY,
  armPx,
  state,
  stateTwin,
  twinOn,
  dragTarget,
  pal,
}) {
  uiCtx.clearRect(0, 0, width, height);

  if (twinOn) {
    const ct = tipCoords(stateTwin, pivotX, pivotY, armPx);
    uiCtx.save();
    uiCtx.strokeStyle = pal.rodTwin;
    uiCtx.lineWidth = 1.6;
    uiCtx.beginPath();
    uiCtx.moveTo(pivotX, pivotY);
    uiCtx.lineTo(ct.x1, ct.y1);
    uiCtx.lineTo(ct.x2, ct.y2);
    uiCtx.stroke();

    uiCtx.fillStyle = pal.bobTwin;
    uiCtx.beginPath();
    uiCtx.arc(ct.x2, ct.y2, 4.5, 0, Math.PI * 2);
    uiCtx.fill();
    uiCtx.restore();
  }

  const c = tipCoords(state, pivotX, pivotY, armPx);
  uiCtx.save();
  uiCtx.strokeStyle = pal.rod;
  uiCtx.lineWidth = dragTarget ? 2.4 : 1.9;
  uiCtx.lineCap = 'round';
  uiCtx.lineJoin = 'round';
  if (dragTarget) uiCtx.setLineDash([5, 4]);
  uiCtx.beginPath();
  uiCtx.moveTo(pivotX, pivotY);
  uiCtx.lineTo(c.x1, c.y1);
  uiCtx.lineTo(c.x2, c.y2);
  uiCtx.stroke();
  uiCtx.setLineDash([]);

  uiCtx.fillStyle = pal.bob1;
  uiCtx.beginPath();
  uiCtx.arc(pivotX, pivotY, 3.5, 0, Math.PI * 2);
  uiCtx.fill();

  const bobs = [
    { x: c.x1, y: c.y1, r: 6.5, color: pal.bob1, active: dragTarget === 1 },
    { x: c.x2, y: c.y2, r: 8.5, color: pal.bob2, active: dragTarget === 2 },
  ];

  for (const b of bobs) {
    uiCtx.beginPath();
    uiCtx.arc(b.x, b.y, b.active ? b.r + 9 : b.r + 6, 0, Math.PI * 2);
    uiCtx.strokeStyle = b.active ? b.color : pal.ring;
    uiCtx.lineWidth = b.active ? 2 : 1.2;
    uiCtx.stroke();

    uiCtx.beginPath();
    uiCtx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    uiCtx.fillStyle = b.color;
    uiCtx.fill();
  }

  uiCtx.restore();
}

export function exportPng({
  trailCanvas,
  uiCanvas,
  width,
  height,
  palette,
  theta1Deg,
  theta2Deg,
  simTime,
  includeArms,
}) {
  const pal = PALETTES[palette] || PALETTES.nebula;
  const maxDim = Math.max(width, height);
  const scale = Math.min(2, 3200 / maxDim);
  const outW = Math.round(width * scale);
  const outH = Math.round(height * scale);

  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const octx = out.getContext('2d');

  octx.drawImage(trailCanvas, 0, 0, outW, outH);
  if (includeArms) {
    octx.drawImage(uiCanvas, 0, 0, outW, outH);
  }

  octx.save();
  octx.scale(scale, scale);
  octx.font = '12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  octx.fillStyle = pal.caption;
  const timeText = simTime > 0 ? ` · ${simTime.toFixed(1)} s` : '';
  octx.fillText(
    `Calm Chaos · θ₁ ${theta1Deg}° · θ₂ ${theta2Deg}°${timeText}`,
    16,
    height - 16
  );
  octx.restore();

  const filename = `calm-chaos-t1-${theta1Deg}-t2-${theta2Deg}.png`;

  return new Promise((resolve, reject) => {
    out.toBlob((blob) => {
      if (!blob) {
        reject(new Error('PNG export failed to create blob'));
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.download = filename;
      a.href = url;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      resolve({
        blob,
        filename,
        byteLength: blob.size,
        width: outW,
        height: outH,
      });
    }, 'image/png');
  });
}
