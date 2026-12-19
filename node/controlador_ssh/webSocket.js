const WebSocket = require("ws");
const crypto = require("crypto");
const cookie = require("cookie");
const SshClient = require("./control.ssh");
const sshUser = require("../models/user.ssh.js");
const { verifyToken } = require("../middleware/authMiddleware");
const describeSshError = require("../utils/sshErrors");

const activeSessions = new Map();

module.exports = function createMetricsWSS(server) {
    const wss = new WebSocket.Server({ noServer: true });
    console.log("WebSocket Server de métricas iniciado");

    // ---------- PORTERO ----------
    server.on("upgrade", (req, socket, head) => {
        const rechazar = (codigo, texto) => {
            socket.write(`HTTP/1.1 ${codigo} ${texto}\r\nConnection: close\r\n\r\n`);
            socket.destroy();
        };
        const { pathname } = new URL(req.url, "http://localhost");
        if (pathname !== "/ws/metricas") return rechazar(404, "Not Found");

        const origin = req.headers.origin;
        if (origin) {
            let hostOrigen;
            try { hostOrigen = new URL(origin).host; } catch { return rechazar(403, "Forbidden"); }
            if (hostOrigen !== req.headers.host) return rechazar(403, "Forbidden");
        }

        try {
            const { access_token } = cookie.parse(req.headers.cookie || "");
            req.user = verifyToken(access_token);
        } catch {
            return rechazar(401, "Unauthorized");
        }

        wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
    });

    const sesionVencida = (session) => Date.now() / 1000 >= session.exp;

    wss.on("connection", (ws, req) => {
        const username = req.user.nombre;
        const sessionId = crypto.randomUUID();
activeSessions.set(sessionId, {
    ws,
    username,
    exp: req.user.exp,
    interval: null,
    client: null,
    connected: false,
    prevNet: null,
    prevDisk: null,
});

        ws.on("message", async (msg) => {
            const messageStr = msg.toString();
            const sesion = activeSessions.get(sessionId);
            if (sesion && sesionVencida(sesion)) {
                ws.close(1008, "Sesión vencida");
                return;
            }

            if (messageStr === "start_metrics") {
                await startMetrics(sessionId);
            } else if (messageStr.startsWith("cmd:")) {
                const command = messageStr.slice(4);
                const session = activeSessions.get(sessionId);
                if (session && session.connected && session.client) {
                    try {
                        const output = await session.client.exec(command);
                        ws.send(JSON.stringify({ type: "cmd_output", output }));
                    } catch (err) {
                        ws.send(JSON.stringify({ type: "cmd_error", error: err.message }));
                    }
                } else {
                    ws.send(JSON.stringify({
                        type: "cmd_error",
                        error: "No hay conexión SSH activa o el cliente no está listo."
                    }));
                }
            }
        });

        ws.on("close", () => {
            const session = activeSessions.get(sessionId);
            if (session) {
                if (session.interval) clearInterval(session.interval);
                if (session.client) session.client.end();
                activeSessions.delete(sessionId);
                console.log(`[WS] Sesión ${sessionId} limpiada`);
            }
        });
    });

    async function startMetrics(sessionId) {
        const session = activeSessions.get(sessionId);
        if (!session) return;

        if (session.interval) clearInterval(session.interval);
        if (session.client) {
            try { session.client.end(); } catch (e) { }
            session.client = null;
        }
        session.connected = false;
  session.prevNet = null;
session.prevDisk = null;

        try {
            const sshData = await sshUser.findSSH(session.username);
            if (!sshData) {
                session.ws.send(JSON.stringify({ redirect: "/conectar" }));
                return;
            }

            console.log(`[SSH] Conectando a ${sshData.host}:${sshData.port} como ${sshData.username}`);
            const client = new SshClient();
            session.client = client;
            await client.connect({
                host: sshData.host,
                port: sshData.port,
                username: sshData.username,
                privateKey: sshData.privateKey,
                expectedFingerprint: sshData.hostFingerprint,
                timeout: 18000
            });

            session.connected = true;
            session.ws.send(JSON.stringify({ status: "ssh_connected" }));

            // ──────────────────────────────────────────
            // Loop de métricas (cada 2s)
            // ──────────────────────────────────────────
            session.interval = setInterval(async () => {
                if (!session.connected || session.ws.readyState !== WebSocket.OPEN) {
                    clearInterval(session.interval);
                    return;
                }
                if (sesionVencida(session)) {
                    session.ws.close(1008, "Sesión vencida");
                    return;
                }

                try {
                    const [cpuRaw, ramRaw, diskRaw, tempRaw, sshUsersRaw, netRaw] =
    await Promise.all([
        client.exec(getCpuCommand()),
        client.exec(getRamCommand()),
        client.exec(getDiskCommand()),
        client.exec(getTempCommand()),
        client.exec(getSshUsersCommand()),
        client.exec(getNetTotalsCommand())
    ]);

const cpu  = JSON.parse(cpuRaw   || '{}');
const ram  = JSON.parse(ramRaw   || '{}');
const disk = JSON.parse(diskRaw  || '{}');
const temp = parseFloat(tempRaw) || 0;
const ssh  = JSON.parse(sshUsersRaw || '{"connected":0,"users":[]}');

// Parseo defensivo del net (evita NaN si el JSON viene raro)
let net = { received_mb: 0, sent_mb: 0 };
try {
    const raw = (netRaw || '').trim();
    const parsed = raw ? JSON.parse(raw) : {};
    net = {
        received_mb: Number(parsed.received_mb) || 0,
        sent_mb:     Number(parsed.sent_mb)     || 0,
    };
} catch (e) {
    console.warn('[SSH] netRaw inválido:', JSON.stringify(netRaw).slice(0, 200));
}


const now = Date.now();

// Network rates (delta entre polls → MB/s)
let netRxRate = 0, netTxRate = 0;
if (session.prevNet) {
    const dt = (now - session.prevNet.ts) / 1000;
    if (dt > 0) {
        const dRx = (net.received_mb - session.prevNet.received_mb) / dt;
        const dTx = (net.sent_mb     - session.prevNet.sent_mb)     / dt;
        if (Number.isFinite(dRx)) netRxRate = Math.max(0, dRx);
        if (Number.isFinite(dTx)) netTxRate = Math.max(0, dTx);
    }
}
session.prevNet = {
    received_mb: net.received_mb,
    sent_mb:     net.sent_mb,
    ts:          now,
};

// Disk IO rates (sectores * 512 bytes / 1048576 = MB)
let diskReadRate = 0, diskWriteRate = 0;
if (session.prevDisk) {
    const dt = (now - session.prevDisk.ts) / 1000;
    if (dt > 0) {
        diskReadRate  = Math.max(0, (disk.read_sectors  - session.prevDisk.read_sectors ) * 512 / 1048576 / dt);
        diskWriteRate = Math.max(0, (disk.write_sectors - session.prevDisk.write_sectors) * 512 / 1048576 / dt);
    }
}
session.prevDisk = { read_sectors: disk.read_sectors, write_sectors: disk.write_sectors, ts: now };

console.log('[DEBUG] netRaw:', JSON.stringify(netRaw));
console.log('[DEBUG] net:', JSON.stringify(net));
console.log('[DEBUG] netRxRate:', netRxRate, '| netTxRate:', netTxRate);
console.log('[DEBUG] temp:', temp);

session.ws.send(JSON.stringify({

    temperature: { cpu: temp, gpu: null, ssd: null },
    cpu: {
        usage:  cpu.usage  || 0,
        user:   cpu.user   || 0,
        system: cpu.system || 0,
        iowait: cpu.iowait || 0,
        cores:  cpu.cores  || []
    },
    ram: {
        used_gb:  ram.used_gb  || 0,
        free_gb:  ram.free_gb  || 0,
        total_gb: ram.total_gb || 0,
        swap_gb:  ram.swap_gb  || 0
    },
    disk: {
        used_gb:    disk.used_gb  || 0,
        free_gb:    disk.free_gb  || 0,
        total_gb:   disk.total_gb || 0,
        read_mb_s:  +diskReadRate.toFixed(2),
        write_mb_s: +diskWriteRate.toFixed(2)
    },
    ssh: ssh,
    network: {
        rx_mb_s:     +netRxRate.toFixed(3),
        tx_mb_s:     +netTxRate.toFixed(3),
        received_mb: net.received_mb || 0,
        sent_mb:     net.sent_mb     || 0
    }
}));
                } catch (err) {
                    console.error("[SSH] Error ejecutando comandos:", err.message);
                }
            }, 2000);

        } catch (sshError) {
            console.error(`[SSH] Error conectando a ${session.username}:`, sshError.message);
            const userFriendlyMessage = describeSshError(sshError).message;
            if (session.ws.readyState === WebSocket.OPEN) {
                session.ws.send(JSON.stringify({
                    error: "ssh_connection_failed",
                    message: userFriendlyMessage
                }));
            }
        }
    }
};

// ========== COMANDOS SSH ==========
// ========== COMANDOS SSH ==========

// CPU: delta real entre 2 lecturas (0.2s). Devuelve usage/user/system/iowait + array de cores.
function getCpuCommand() {
    return `awk 'BEGIN {
      while ((getline < "/proc/stat") > 0) {
        if ($1 == "cpu") {
          u1=$2; n1=$3; s1=$4; i1=$5; w1=$6; ir1=$7; sir1=$8; st1=$9;
        } else if ($1 ~ /^cpu[0-9]+$/) {
          k=$1;
          if (!(k in seen)) { cores[++nc]=k; seen[k]=1; }
          pt[k]=$2+$3+$4+$5+$6+$7+$8+$9; pi[k]=$5;
        }
      }
      close("/proc/stat");
      system("sleep 0.2");
      while ((getline < "/proc/stat") > 0) {
        if ($1 == "cpu") {
          u2=$2; n2=$3; s2=$4; i2=$5; w2=$6; ir2=$7; sir2=$8; st2=$9;
        } else if ($1 ~ /^cpu[0-9]+$/) {
          k=$1; pt2[k]=$2+$3+$4+$5+$6+$7+$8+$9; pi2[k]=$5;
        }
      }
      close("/proc/stat");
      du=u2-u1; dn=n2-n1; ds=s2-s1; di=i2-i1;
      dw=w2-w1; dir=ir2-ir1; dsir=sir2-sir1; dst=st2-st1;
      dt=du+dn+ds+di+dw+dir+dsir+dst;
      usage=0; user=0; sys=0; iowait=0;
      if (dt > 0) {
        usage=(1-di/dt)*100;
        user=(du+dn)/dt*100;
        sys=(ds+dir+dsir)/dt*100;
        iowait=dw/dt*100;
      }
      printf "{\\"usage\\": %.1f, \\"user\\": %.1f, \\"system\\": %.1f, \\"iowait\\": %.2f, \\"cores\\": [", usage, user, sys, iowait;
      for (i=1; i<=nc; i++) {
        k=cores[i]; dti=pt2[k]-pt[k]; dii=pi2[k]-pi[k];
        cu=(dti>0)?(1-dii/dti)*100:0;
        printf "%.1f%s", cu, (i<nc?",":"");
      }
      printf "]}";
    }'`;
}

// RAM: valores en GB desde /proc/meminfo
function getRamCommand() {
    return `awk '
      /^MemTotal:/     { total=$2 }
      /^MemAvailable:/ { avail=$2 }
      /^SwapTotal:/    { stotal=$2 }
      /^SwapFree:/     { sfree=$2 }
      END {
        used = total - avail;
        swap = stotal - sfree;
        printf "{\\"used_gb\\": %.2f, \\"free_gb\\": %.2f, \\"total_gb\\": %.2f, \\"swap_gb\\": %.2f}",
          used/1048576, avail/1048576, total/1048576, swap/1048576;
      }' /proc/meminfo`;
}

// Disco: uso de / en GB + acumulado de sectores leídos/escritos desde el boot
function getDiskCommand() {
    return `DF=$(df -B1 / | awk 'NR==2 {printf "%.2f %.2f %.2f", $3/1073741824, $4/1073741824, $2/1073741824}')
IO=$(awk '$3 ~ /^(sd[a-z]+|nvme[0-9]+n[0-9]+|vd[a-z]+|xvd[a-z]+)$/ { r+=$6; w+=$10 } END { printf "%d %d", r+0, w+0 }' /proc/diskstats)
echo "$DF $IO" | awk '{ printf "{\\"used_gb\\": %s, \\"free_gb\\": %s, \\"total_gb\\": %s, \\"read_sectors\\": %s, \\"write_sectors\\": %s}", $1, $2, $3, $4, $5 }'`;
}

// Temp CPU: máximo de todas las thermal_zone* + fallback a sensors
function getTempCommand() {
    return `T=$(cat /sys/class/thermal/thermal_zone*/temp 2>/dev/null | awk 'BEGIN{m=0}{t=$1/1000; if(t>m && t<120 && t>0) m=t}END{printf "%.1f", m}')
      if [ -z "$T" ] || [ "$T" = "0.0" ]; then
        T=$(sensors 2>/dev/null | grep -E 'Package id 0|Tctl|Tdie|Core 0' | head -1 | grep -oE '[0-9]+\\.[0-9]+' | head -1)
      fi
      echo "\${T:-0}"`;
}

// SSH users: lista de sesiones activas (name, ip, duration)
function getSshUsersCommand() {
    return `who 2>/dev/null | awk '
      {
        n++;
        line=$0;
        ip="local";
        if (match(line, /\\(([^)]+)\\)/)) {
          ip=substr(line, RSTART+1, RLENGTH-2);
        }
        gsub(/"/, "", ip);
        gsub(/"/, "", $1);
        users[n] = sprintf("{\\"name\\":\\"%s\\",\\"ip\\":\\"%s\\",\\"duration\\":\\"%s %s\\"}", $1, ip, $3, $4);
      }
      END {
        printf "{\\"connected\\":%d,\\"users\\":[", n;
        for (i=1; i<=n; i++) printf "%s%s", (i>1?",":""), users[i];
        printf "]}";
      }'`;
}

// AUDIT 2: total RX/TX acumulados desde boot (MB)
function getNetTotalsCommand() {
    return `awk 'NR>2{rx+=$2; tx+=$10} END{printf "{\\"received_mb\\":%.2f,\\"sent_mb\\":%.2f}", rx/1048576, tx/1048576}' /proc/net/dev`;
}
// (Opcional) los viejos getSshFailCommand y getNetConnsCommand ya no se usan en el nuevo flujo,
// pero podés dejarlos si querés usarlos después. Si querés borrarlos, ok.