// theme.js — paleta y helpers compartidos

export const T = {
  bg:       '#0a0e14',
  cardBg:   '#0d1117',
  grid:     'rgba(48, 54, 61, 0.5)',
  axis:     '#8b949e',
  text:     '#c9d1d9',
  green:    '#3fb950',
  cyan:     '#58a6ff',
  yellow:   '#d29922',
  orange:   '#ff7b72',
  red:      '#f85149',
  purple:   '#bc8cff',
  pink:     '#f778ba',
  teal:     '#56d4dd',
};

export const hexToRgba = (hex, alpha) => {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

// FIX: defensivo contra bbox inválido / NaN / Infinity / height <= 0
export const gradientFill = (color, alphaTop = 0.35) => (u) => {
  const bbox = u && u.bbox;
  const top    = Number(bbox && bbox.top);
  const height = Number(bbox && bbox.height);

  // console.warn('gradientFill bbox:', { top, height, ctx: !!u?.ctx });  // debug opcional

  if (!Number.isFinite(top) || !Number.isFinite(height) || height <= 0 || !u || !u.ctx) {
    return hexToRgba(color, alphaTop);
  }

  const g = u.ctx.createLinearGradient(0, top, 0, top + height);
  g.addColorStop(0, hexToRgba(color, alphaTop));
  g.addColorStop(1, hexToRgba(color, 0));
  return g;
};

export const axisStyle = (extra = {}) => ({
  stroke: T.axis,
  font:   "10px 'JetBrains Mono', 'Courier New', monospace",
  grid:   { stroke: T.grid, width: 1 },
  ticks:  { stroke: T.grid, width: 1, size: 3 },
  ...extra,
});

export const timeAxis = () => axisStyle({
  space: 75,
  values: (u, vals) => vals.map(v => {
    const d = new Date(v * 1000);
    return d.toLocaleTimeString('es-ES', {
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    });
  }),
});

export const percentAxis = () => axisStyle({
  size: 48,
  values: (u, vals) => vals.map(v => v + '%'),
});

export const baseCursor = () => ({
  y: false,
  points: { size: 6, width: 2 },
  drag: { setScale: false },
});

export const baseLegend = () => ({
  show: true,
  live: true,
});

export const thresholdLine = (value, color, label) => (u) => {
  const ctx = u.ctx;
  const { top, height, left, width } = u.bbox;
  const y = u.valToPos(value, 'y');
  if (y < top || y > top + height) return;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(left + width, y);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.fillStyle = color;
  ctx.font = '9px monospace';
  ctx.globalAlpha = 0.9;
  ctx.textAlign = 'right';
  ctx.fillText(label, left + width - 4, y - 3);
  ctx.restore();
};