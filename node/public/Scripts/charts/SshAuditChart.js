// SshAuditChart.js — fallos de login por intervalo
import { T, gradientFill, timeAxis, axisStyle, baseCursor, baseLegend } from './theme.js';

export function createSshAuditChart(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return null;

    const opts = {
        title: "Intentos SSH fallidos",
        width:  Math.max(container.clientWidth, 400),
        height: 300,
        legend: baseLegend(),
        cursor: baseCursor(),
        scales: {
            x: { time: true },
            y: { range: [0, (u, min, max) => Math.max(5, Math.ceil(max * 1.5))] },
        },
        axes: [
            timeAxis(),
            axisStyle({
                size: 40,
                values: (u, vals) => vals.map(v => v + ''),
            }),
        ],
        series: [
            {},
            {
                label:  "Fallos/intervalo",
                stroke: T.red,
                fill:   gradientFill(T.red, 0.5),
                width:  0,
                paths:  uPlot.paths.bars({ size: [0.7, 30] }),
                points: { show: false },
                value:  (u, v) => v + ' intentos',
            },
        ],
    };

    return new uPlot(opts, [[], []], container);
}

export function updateSshAuditChart(chart, data) {
    if (!chart || !data) return;
    const d = chart.data.map(a => [...a]);
    const now = Math.floor(Date.now() / 1000);

    d[0].push(now);
    d[1].push(data.delta ?? 0);

    if (d[0].length > 40) d.forEach(a => a.shift());
    chart.setData(d);
}