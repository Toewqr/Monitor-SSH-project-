
/* Linux ASCII Dashboard
 * Actualiza seis contenedores HTML con datos recibidos por WebSocket.
 * Dependencias: ninguna.
 */
(() => {
  'use strict';

  // --------------------------- CONFIGURACION ---------------------------

  const defaults = {
    wsUrl: '', // Ej.: ws://localhost:8080/ws/metrics
    reconnectMs: 3000,
    maxSamples: 48,
    graphWidth: 42,
    ids: {
      temperature: 'temperature-chart',
      cpu: 'cpu-chart',
      ram: 'ram-chart',
      disk: 'disk-chart',
      ssh: 'ssh-chart',
      network: 'network-chart'
    }
  };

  const supplied = window.LINUX_DASHBOARD_CONFIG || {};
  const config = {
    ...defaults,
    ...supplied,
    ids: { ...defaults.ids, ...(supplied.ids || {}) }
  };

  const state = {
    data: {},
    history: {
      temperatureCpu: [], temperatureGpu: [], temperatureSsd: [],
      cpu: [], ram: [], disk: [], networkRx: [], networkTx: []
    },
    socket: null,
    reconnectTimer: null,
    manuallyClosed: false
  };

  // --------------------------- UTILIDADES ---------------------------

  const isNumber = value => typeof value === 'number' && Number.isFinite(value);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function num(value, fallback = NaN) {
    const parsed = typeof value === 'string' ? Number(value) : value;
    return isNumber(parsed) ? parsed : fallback;
  }

  function pick(object, keys, fallback = undefined) {
    if (!object || typeof object !== 'object') return fallback;
    for (const key of keys) {
      if (object[key] !== undefined && object[key] !== null) return object[key];
    }
    return fallback;
  }

  const fmt = (value, decimals = 1) => isNumber(value) ? value.toFixed(decimals) : '--';

  function bar(percent, width = 16) {
    if (!isNumber(percent)) return '[' + '?'.repeat(width) + ']';
    const filled = Math.round(clamp(percent, 0, 100) / 100 * width);
    return '[' + '#'.repeat(filled) + '.'.repeat(width - filled) + ']';
  }

  function sparkline(samples, width = config.graphWidth) {
    if (!samples.length) return '(sin muestras)';
    const values = samples.slice(-width);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const chars = ' .:-=+*#%@';

    if (min === max) return chars[4].repeat(values.length);

    return values.map(value => {
      const level = Math.round((value - min) / (max - min) * (chars.length - 1));
      return chars[level];
    }).join('');
  }

  function addSample(key, value) {
    if (!isNumber(value)) return;
    const samples = state.history[key];
    samples.push(value);
    if (samples.length > config.maxSamples) samples.shift();
  }

  // Mezcla actualizaciones parciales sin borrar valores anteriores.
  function merge(previous, incoming) {
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return previous;

    const result = { ...previous };

    for (const [key, value] of Object.entries(incoming)) {
      if (value === undefined) continue;

      if (value && typeof value === 'object' && !Array.isArray(value)) {
        result[key] = merge(result[key] || {}, value);
      } else {
        result[key] = value;
      }
    }

    return result;
  }

  // ------------------------ NORMALIZACION JSON ----------------------

  // Si tu backend usa otros nombres, adaptalos en esta funcion.

  function normalize(raw) {
    let src = raw || {};

    if (src.metrics && typeof src.metrics === 'object') src = src.metrics;
    else if (src.data && typeof src.data === 'object') src = src.data;
    else if (src.payload && typeof src.payload === 'object') src = src.payload;

    const t = pick(src, ['temperature', 'temperatures', 'thermal'], {});
    const c = pick(src, ['cpu', 'processor'], {});
    const r = pick(src, ['ram', 'memory', 'mem'], {});
    const d = pick(src, ['disk', 'storage'], {});
    const s = pick(src, ['ssh', 'sessions'], {});
    const n = pick(src, ['network', 'net'], {});

    return {
      temperature: {
        cpu: pick(t, ['cpu', 'cpu_c', 'cpu_temp']),
        gpu: pick(t, ['gpu', 'gpu_c', 'gpu_temp']),
        ssd: pick(t, ['ssd', 'disk', 'ssd_c', 'disk_temp'])
      },

      cpu: {
        usage: pick(c, ['usage', 'percent', 'percentage', 'total', 'usage_percent']),
        user: pick(c, ['user', 'user_percent']),
        system: pick(c, ['system', 'system_percent']),
        iowait: pick(c, ['iowait', 'io_wait']),
        cores: pick(c, ['cores', 'per_core'])
      },

      ram: {
        used: pick(r, ['used_gb', 'used', 'usedGB']),
        free: pick(r, ['free_gb', 'free', 'available_gb', 'available']),
        total: pick(r, ['total_gb', 'total', 'totalGB']),
        swap: pick(r, ['swap_gb', 'swap'])
      },

      disk: {
        used: pick(d, ['used_gb', 'used', 'usedGB']),
        free: pick(d, ['free_gb', 'free', 'available_gb', 'available']),
        total: pick(d, ['total_gb', 'total', 'totalGB']),
        read: pick(d, ['read_mb_s', 'read_mbps', 'read']),
        write: pick(d, ['write_mb_s', 'write_mbps', 'write'])
      },

      ssh: {
        connected: pick(s, ['connected', 'count', 'active']),
        users: pick(s, ['users', 'connections', 'clients'])
      },

      network: {
        rx: pick(n, ['rx_mb_s', 'download_mb_s', 'received_mb_s', 'rx']),
        tx: pick(n, ['tx_mb_s', 'upload_mb_s', 'sent_mb_s', 'tx']),
        received: pick(n, ['received_mb', 'total_received_mb']),
        sent: pick(n, ['sent_mb', 'total_sent_mb'])
      }
    };
  }

  // --------------------------- RENDERIZADO --------------------------

  function writePanel(key, lines) {
    const container = document.getElementById(config.ids[key]);
    if (!container) return;

    let output = container.querySelector('.linux-ascii-output');

    if (!output) {
      output = document.createElement('pre');
      output.className = 'linux-ascii-output';
      container.replaceChildren(output);
    }

    // textContent evita interpretar datos del servidor como HTML.
    output.textContent = lines.join('\n');
    container.classList.add('linux-ascii-panel');
  }

  // --------------------------- TEMPERATURA --------------------------

  function renderTemperature(data) {
    const t = data.temperature || {};

    writePanel('temperature', [
      '+-- TEMPERATURA --------------------------------+',
      ` CPU : ${fmt(num(t.cpu))} C`,
      ` GPU : ${fmt(num(t.gpu))} C`,
      ` SSD : ${fmt(num(t.ssd))} C`,
      '+-- HISTORIAL ----------------------------------+',
      ' CPU : ' + sparkline(state.history.temperatureCpu),
      ' GPU : ' + sparkline(state.history.temperatureGpu),
      ' SSD : ' + sparkline(state.history.temperatureSsd)
    ]);
  }

  // ------------------------------ CPU -------------------------------

  function renderCpu(data) {
    const c = data.cpu || {};
    const usage = num(c.usage);
    const cores = Array.isArray(c.cores) ? c.cores : [];

    const lines = [
      '+-- CPU ----------------------------------------+',
      ` Uso actual : ${fmt(usage)} %`,
      ` ${bar(usage)}`,
      ' Historial  : ' + sparkline(state.history.cpu),
      '+-- DESGLOSE -----------------------------------+',
      ` Usuario    : ${fmt(num(c.user))} %`,
      ` Sistema    : ${fmt(num(c.system))} %`,
      ` I/O wait   : ${fmt(num(c.iowait))} %`,
      '+-- NUCLEOS ------------------------------------+'
    ];

    if (cores.length) {
      cores.slice(0, 16).forEach((core, index) => {
        const value = typeof core === 'object'
          ? pick(core, ['usage', 'percent', 'value']) : core;

        const usageCore = num(value);

        lines.push(
          ` CPU ${String(index).padStart(2, '0')} : ${fmt(usageCore)} % ${bar(usageCore, 10)}`
        );
      });
    } else {
      lines.push(' (sin datos por nucleo)');
    }

    writePanel('cpu', lines);
  }

  // ------------------------------ RAM -------------------------------

  function renderRam(data) {
    const r = data.ram || {};
    const used = num(r.used);
    const free = num(r.free);
    const total = num(r.total);
    const percent = total > 0 ? used / total * 100 : NaN;

    writePanel('ram', [
      '+-- MEMORIA RAM --------------------------------+',
      ` Uso        : ${fmt(percent)} % ${bar(percent)}`,
      ' Historial  : ' + sparkline(state.history.ram),
      ` Usada      : ${fmt(used)} GB`,
      ` Disponible : ${fmt(free)} GB`,
      ` Total      : ${fmt(total)} GB`,
      ` Swap       : ${fmt(num(r.swap))} GB`
    ]);
  }

  // ----------------------------- DISCO -----------------------------

  function renderDisk(data) {
    const d = data.disk || {};
    const used = num(d.used);
    const free = num(d.free);
    const total = num(d.total);
    const percent = total > 0 ? used / total * 100 : NaN;

    writePanel('disk', [
      '+-- DISCO --------------------------------------+',
      ` Uso        : ${fmt(percent)} % ${bar(percent)}`,
      ' Historial  : ' + sparkline(state.history.disk),
      ` Usado      : ${fmt(used)} GB`,
      ` Libre      : ${fmt(free)} GB`,
      ` Total      : ${fmt(total)} GB`,
      '+-- ACTIVIDAD ----------------------------------+',
      ` Lectura    : ${fmt(num(d.read))} MB/s`,
      ` Escritura  : ${fmt(num(d.write))} MB/s`
    ]);
  }

  // --------------------------- USUARIOS SSH -------------------------

  function renderSsh(data) {
    const s = data.ssh || {};
    const users = Array.isArray(s.users) ? s.users : [];
    const connected = isNumber(s.connected) ? s.connected : users.length;

    const lines = [
      '+-- USUARIOS SSH --------------------------------+',
      ` Conectados : ${connected}`,
      '+------------------------------------------------+',
      ' USUARIO         IP                    DURACION',
      '+------------------------------------------------+'
    ];

    if (!users.length) {
      lines.push(' (sin sesiones activas)');
    } else {
      users.slice(0, 12).forEach(user => {
        const name = String(
          pick(user, ['name', 'user', 'username'], 'desconocido')
        ).slice(0, 14);

        const ip = String(
          pick(user, ['ip', 'address', 'remote_ip'], '--')
        ).slice(0, 20);

        const duration = String(
          pick(user, ['duration', 'connected_for', 'since'], '--')
        ).slice(0, 12);

        lines.push(` ${name.padEnd(15)} ${ip.padEnd(21)} ${duration}`);
      });
    }

    writePanel('ssh', lines);
  }

  // ------------------------------- RED -----------------------------

  function renderNetwork(data) {
    const n = data.network || {};

    writePanel('network', [
      '+-- RED -----------------------------------------+',
` RX / descarga : ${fmt(num(n.rx), 3)} MB/s`,
    ` TX / subida   : ${fmt(num(n.tx), 3)} MB/s`, 
      '+-- TRAFICO -------------------------------------+',
      ' RX : ' + sparkline(state.history.networkRx),
      ' TX : ' + sparkline(state.history.networkTx),
      '+-- ACUMULADO -----------------------------------+',
      ` Recibido      : ${fmt(num(n.received))} MB`,
      ` Enviado       : ${fmt(num(n.sent))} MB`
    ]);
  }

  // ------------------------- RENDER GENERAL ------------------------

  function render(data) {
    renderTemperature(data);
    renderCpu(data);
    renderRam(data);
    renderDisk(data);
    renderSsh(data);
    renderNetwork(data);
  }

  // -------------------------- ACTUALIZACION ------------------------

  function update(rawData) {
    const normalized = normalize(rawData);
    state.data = merge(state.data, normalized);

    const d = state.data;

    // Temperaturas.
    addSample('temperatureCpu', num(d.temperature?.cpu));
    addSample('temperatureGpu', num(d.temperature?.gpu));
    addSample('temperatureSsd', num(d.temperature?.ssd));

    // CPU.
    addSample('cpu', num(d.cpu?.usage));

    // RAM: porcentaje calculado automáticamente.
    const ramTotal = num(d.ram?.total);
    const ramUsed = num(d.ram?.used);

    if (ramTotal > 0) {
      addSample('ram', ramUsed / ramTotal * 100);
    }

    // Disco: porcentaje calculado automáticamente.
    const diskTotal = num(d.disk?.total);
    const diskUsed = num(d.disk?.used);

    if (diskTotal > 0) {
      addSample('disk', diskUsed / diskTotal * 100);
    }

    // Trafico de red.
    addSample('networkRx', num(d.network?.rx));
    addSample('networkTx', num(d.network?.tx));

    render(d);
  }

  // ------------------------------- CSS ------------------------------

  function installStyles() {
    if (document.getElementById('linux-ascii-dashboard-styles')) return;

    const style = document.createElement('style');
    style.id = 'linux-ascii-dashboard-styles';

    style.textContent = `
      .linux-ascii-panel {
        box-sizing: border-box;
        min-width: 0;
        overflow: auto;
        padding: 10px 12px;
        border: 1px solid #69737c;
        border-radius: 2px;
        background: #080b0e;
        color: #c2c9cf;
      }

      .linux-ascii-output {
        margin: 0;
        color: inherit;
        font: 12px/1.45 "IBM Plex Mono", "Cascadia Mono", "Consolas", monospace;
        white-space: pre;
        tab-size: 2;
      }

      .linux-ascii-panel:focus-within {
        outline: 1px solid #87939d;
      }
    `;

    document.head.appendChild(style);
  }

  // ----------------------------- WEBSOCKET --------------------------

  function closeSocket() {
    state.manuallyClosed = true;

    if (state.reconnectTimer) {
      clearTimeout(state.reconnectTimer);
    }

    state.reconnectTimer = null;

    if (state.socket) {
      state.socket.onclose = null;
      state.socket.close();
      state.socket = null;
    }
  }

  function connect(url = config.wsUrl) {
    if (!url) {
      console.warn(
        '[LinuxDashboard] Falta wsUrl. Usa connect(url) o attach(socket).'
      );
      return null;
    }

    closeSocket();
    state.manuallyClosed = false;

    const openSocket = () => {
      if (state.manuallyClosed) return;

      const socket = new WebSocket(url);
      state.socket = socket;

      socket.addEventListener('message', event => {
        try {
          update(JSON.parse(event.data));
        } catch (error) {
          console.error(
            '[LinuxDashboard] Mensaje WebSocket no valido:',
            error,
            event.data
          );
        }
      });

      socket.addEventListener('error', error => {
        console.error('[LinuxDashboard] Error de WebSocket:', error);
      });

      socket.addEventListener('close', () => {
        if (!state.manuallyClosed) {
          state.reconnectTimer = setTimeout(
            openSocket,
            config.reconnectMs
          );
        }
      });
    };

    openSocket();
    return state.socket;
  }

  // Para reutilizar una conexion WebSocket ya creada en tu aplicacion.
  function attach(socket) {
    if (!socket || typeof socket.addEventListener !== 'function') {
      throw new TypeError(
        'attach(socket) espera una instancia de WebSocket.'
      );
    }

    closeSocket();
    state.manuallyClosed = false;
    state.socket = socket;

    socket.addEventListener('message', event => {
      try {
        update(JSON.parse(event.data));
      } catch (error) {
        console.error(
          '[LinuxDashboard] Mensaje WebSocket no valido:',
          error,
          event.data
        );
      }
    });

    return socket;
  }

  // ------------------------ INICIO Y API PUBLICA --------------------

  function init() {
    installStyles();

    // Dibuja paneles vacios antes del primer mensaje.
    render(normalize({}));

    if (config.wsUrl) {
      connect(config.wsUrl);
    }
  }

  function destroy() {
    closeSocket();

    Object.values(config.ids).forEach(id => {
      document.getElementById(id)?.classList.remove('linux-ascii-panel');
    });
  }

  // Funciones disponibles desde otros scripts.
  window.LinuxAsciiDashboard = {
    init,
    connect,
    attach,
    update,
    render,
    destroy,
    config
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();

/*
 * EJEMPLO DEL JSON COMPLETO QUE ENVIA EL BACKEND:
 *
 * {
 *   "temperature": { "cpu": 52.5, "gpu": 47.2, "ssd": 39.0 },
 *   "cpu": {
 *     "usage": 37.2,
 *     "user": 28.0,
 *     "system": 9.0,
 *     "iowait": 0.2,
 *     "cores": [41.0, 33.0, 38.0, 36.0]
 *   },
 *   "ram": {
 *     "used_gb": 6.8,
 *     "free_gb": 9.4,
 *     "total_gb": 16.2,
 *     "swap_gb": 0.3
 *   },
 *   "disk": {
 *     "used_gb": 72.0,
 *     "free_gb": 28.0,
 *     "total_gb": 100.0,
 *     "read_mb_s": 12.4,
 *     "write_mb_s": 8.7
 *   },
 *   "ssh": {
 *     "connected": 2,
 *     "users": [
 *       {
 *         "name": "teo",
 *         "ip": "192.168.1.42",
 *         "duration": "00:32:17"
 *       }
 *     ]
 *   },
 *   "network": {
 *     "rx_mb_s": 12.4,
 *     "tx_mb_s": 8.7,
 *     "received_mb": 412.6,
 *     "sent_mb": 587.3
 *   }
 * }
 *
 * Tambien acepta mensajes parciales, por ejemplo:
 * { "cpu": { "usage": 42.5 } }
 */
