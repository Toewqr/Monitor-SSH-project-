// DiskChart.js — área apilada: Uso (fondo) + Libre (arriba)
import {
  T, hexToRgba, gradientFill, timeAxis, percentAxis,
  baseCursor, baseLegend,
} from './theme.js';

export function createDiskChart(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return null;

  const opts = {
    title: "Uso del Disco Duro",
    width: 600,

    height: 300,
    legend: baseLegend(),
    cursor: baseCursor(),
    scales: {
      x: { time: true },
      y: { range: [0, 100] },
    },
    axes: [ timeAxis(), percentAxis() ],
    series: [
      {},
      {
        label:  "Sistema (Uso)",
        stroke: T.orange,
        width:  1.5,
        fill:   gradientFill(T.orange, 0.5),
        points: { show: false },
        value:  (u, v) => v.toFixed(1) + ' %',
      },
      {
        label:  "Espacio Libre",
        stroke: T.teal,
        width:  1.5,
        points: { show: false },
        value:  (u, v, sidx, idx) => {
          if (idx == null) return v.toFixed(1) + ' %';
          const prev = u.data[sidx - 1]?.[idx] ?? 0;
          return (v - prev).toFixed(1) + ' %';
        },
      },
    ],
    bands: [
      { series: [1, 2], fill: hexToRgba(T.teal, 0.28) },
    ],
  };

  return new uPlot(opts, [[], [], []], container);
}

export function updateDiskChart(chart, diskData) {
  if (!chart || !diskData) return;
  const data   = chart.data.map(a => [...a]);
  const now    = Math.floor(Date.now() / 1000);
  const system = Number(diskData.system) || 0;
  const total  = system + (Number(diskData.free) || 0);

  data[0].push(now);
  data[1].push(system);
  data[2].push(total);

  if (data[0].length > 40) data.forEach(a => a.shift());
  chart.setData(data);
}