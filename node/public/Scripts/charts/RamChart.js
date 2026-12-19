// RamChart.js — área apilada: Used (fondo) → Cache (medio) → Free (arriba)
import {
  T, hexToRgba, gradientFill, timeAxis, percentAxis,
  baseCursor, baseLegend,
} from './theme.js';

export function createRamChart(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return null;

  // value callback para mostrar el delta de cada banda (no el acumulado)
  const deltaValue = (u, v, sidx, idx) => {
    if (idx == null) return v.toFixed(1) + ' %';
    const prev = u.data[sidx - 1]?.[idx] ?? 0;
    return (v - prev).toFixed(1) + ' %';
  };

  const opts = {
    title: "Historial de Memoria RAM",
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
      {}, // X axis
      {
        label:  "En Uso",
        stroke: T.red,
        width:  1.5,
        fill:   gradientFill(T.red, 0.45),
        points: { show: false },
        value:  (u, v) => v.toFixed(1) + ' %',
      },
      {
        label:  "Caché",
        stroke: T.cyan,
        width:  1.5,
        points: { show: false },
        value:  deltaValue,
      },
      {
        label:  "Disponible",
        stroke: T.yellow,
        width:  1.5,
        points: { show: false },
        value:  deltaValue,
      },
    ],
    // Bandas que rellenan entre series (efecto stack)
    bands: [
      { series: [1, 2], fill: hexToRgba(T.cyan, 0.35) },
      { series: [2, 3], fill: hexToRgba(T.yellow, 0.22) },
    ],
  };

  // 4 arrays vacíos: X, used, used+cache, used+cache+free (total)
  return new uPlot(opts, [[], [], [], []], container);
}

export function updateRamChart(chart, ramData) {
  if (!chart || !ramData) return;
  const data   = chart.data.map(a => [...a]);
  const now    = Math.floor(Date.now() / 1000);

  const used   = Number(ramData.used)  || 0;
  const cache  = Number(ramData.cache) || 0;
  const total  = used + cache + (Number(ramData.free) || 0);

  data[0].push(now);
  data[1].push(used);          // base: used
  data[2].push(used + cache);  // used + cache  → banda [1,2] = cache
  data[3].push(total);         // total        → banda [2,3] = free

  if (data[0].length > 40) data.forEach(a => a.shift());
  chart.setData(data);
}