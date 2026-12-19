// NetworkChart.js — RX/TX throughput
import {
    T, hexToRgba, gradientFill, timeAxis, axisStyle, baseCursor, baseLegend
} from './theme.js';

export function createNetworkChart(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return null;

    const opts = {
        title: "Tráfico de Red",
        width:  Math.max(container.clientWidth, 400),
        height: 300,
        legend: baseLegend(),
        cursor: baseCursor(),
        scales: {
            x: { time: true },
            y: { range: [0, (u, min, max) => Math.max(0.5, max * 1.4)] },
        },
        axes: [
            timeAxis(),
            axisStyle({
                size: 48,
                values: (u, vals) => vals.map(v => v.toFixed(1) + ' MB'),
            }),
        ],
        series: [
            {},
            {
                label:  "RX",
                stroke: T.purple,
                fill:   gradientFill(T.purple, 0.35),
                width:  1.5,
                points: { show: false },
                value:  (u, v) => v.toFixed(3) + ' MB/s',
            },
            {
                label:  "TX",
                stroke: T.pink,
                fill:   gradientFill(T.pink, 0.35),
                width:  1.5,
                points: { show: false },
                value:  (u, v) => v.toFixed(3) + ' MB/s',
            },
        ],
    };

    return new uPlot(opts, [[], [], []], container);
}

export function updateNetworkChart(chart, data) {
    if (!chart || !data) return;
    const d = chart.data.map(a => [...a]);
    const now = Math.floor(Date.now() / 1000);

    d[0].push(now);
    d[1].push(data.rx ?? 0);
    d[2].push(data.tx ?? 0);

    if (d[0].length > 40) d.forEach(a => a.shift());
    chart.setData(d);
}