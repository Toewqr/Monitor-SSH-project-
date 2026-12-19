// tempChart.js — línea con gradiente + zonas de WARN (65°C) y CRIT (80°C)
import {
  T, gradientFill, timeAxis, axisStyle,
  baseCursor, baseLegend, thresholdLine,
} from './theme.js';

export function createTempChart(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return null;

  const opts = {
    title: "Temperatura del CPU",
width: 600,

    height: 300,
    legend: baseLegend(),
    cursor: baseCursor(),
    scales: {
      x: { time: true },
      y: { range: [20, 100] },
    },
    axes: [
      timeAxis(),
      axisStyle({
        size: 50,
        values: (u, vals) => vals.map(v => v + ' °C'),
      }),
    ],
    series: [
      {},
      {
        label:  "Temperatura CPU (°C)",
        stroke: T.orange,
        width:  2,
        fill:   gradientFill(T.orange, 0.35),
        points: { show: false },
        value:  (u, v) => v.toFixed(1) + ' °C',
      },
    ],
    hooks: {
      draw: [
        thresholdLine(65, T.yellow, 'WARN'),
        thresholdLine(80, T.red,    'CRIT'),
      ],
    },
  };

  return new uPlot(opts, [[], []], container);
}

export function updateTempChart(chart, newTemp) {
  if (!chart || newTemp == null) return;
  const data = chart.data.map(a => [...a]);
  const now  = Math.floor(Date.now() / 1000);

  data[0].push(now);
  data[1].push(Number(newTemp));

  if (data[0].length > 40) data.forEach(a => a.shift());
  chart.setData(data);
}