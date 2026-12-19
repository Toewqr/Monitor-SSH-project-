// CpuChart.js — barras por núcleo (mucho más legible que 16 líneas)
import { T, gradientFill, axisStyle, baseCursor, baseLegend } from './theme.js';

export function createCpuChart(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return null;

  const opts = {
    title: "Uso de CPU por núcleo",
   width: 600,

    height: 300,
    legend: baseLegend(),
    cursor: baseCursor(),
    scales: {
      x: { time: false, range: (u, min, max) => [min - 0.5, max + 0.5] },
      y: { range: [0, 100] },
    },
    axes: [
      axisStyle({
        incrs: [1],
        space: 15,
        values: (u, vals) => vals.map(v => `C${Math.round(v)}`),
      }),
      axisStyle({
        size: 48,
        values: (u, vals) => vals.map(v => v + '%'),
      }),
    ],
    series: [
      { label: "Núcleo" },
      {
        label:  "Uso (%)",
        stroke: T.cyan,
        fill:   gradientFill(T.cyan, 0.7),
        width:  0,
        paths:  uPlot.paths.bars({ size: [0.7, 50] }),
        points: { show: false },
        value:  (u, v) => v.toFixed(1) + ' %',
      },
    ],
  };

  return new uPlot(opts, [[0], [0]], container);
}

export function updateCpuChart(chart, cpuData) {
  if (!chart || !cpuData?.usage) return;
  const usage   = cpuData.usage.map(Number);
  const indices = usage.map((_, i) => i);
  chart.setData([indices, usage]);
}