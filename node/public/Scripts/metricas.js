


let activeSocket = null;

async function connectMetricsWebSocket() {
    const errorContainer = document.getElementById("error-ssh-container");
    const errorMensaje = document.getElementById("error-ssh-mensaje");
    const chartsContainer = document.getElementById("metricas-charts-container");
    const btnReintentar = document.getElementById("btn-reintentar-ssh");

    chartsContainer.style.display = "none";
    errorContainer.style.display = "block";
    errorContainer.style.backgroundColor = "#e2e3e5";
    errorContainer.style.color = "#383d41";
    errorMensaje.innerHTML = "Estableciendo conexión con el servidor remoto a través de SSH... Por favor, espera.";
    btnReintentar.style.display = "none";

    if (activeSocket) {
        try { activeSocket.close(); } catch (e) { }
        activeSocket = null;
    }

    // 1. Verificar sesión
    try {
        const resp = await fetch("/auth-status", { credentials: "same-origin" });
        if (!resp.ok) throw new Error("No autenticado");
        const data = await resp.json();
        if (!data.loginAuth || !data.user?.nombre) throw new Error("Usuario no válido");
    } catch (err) {
        errorMensaje.innerHTML = `⚠️ Error de autenticación: ${err.message}. Redirigiendo...`;
        setTimeout(() => { window.location.href = "/ingresar"; }, 2000);
        return;
    }

    // 2. WebSocket
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws/metricas`;
    const socket = new WebSocket(wsUrl);
    activeSocket = socket;

    let connectionTimeout = setTimeout(() => {
        if (socket.readyState !== WebSocket.OPEN) {
            socket.close();
            errorMensaje.innerHTML = "⏱️ El servidor no respondió a tiempo.";
            btnReintentar.style.display = "inline-block";
        }
    }, 12000);

    socket.onopen = () => {
        clearTimeout(connectionTimeout);
        console.log("WebSocket abierto, enviando start_metrics");
        socket.send("start_metrics");
        const responseTimeout = setTimeout(() => {
            if (errorContainer.style.display !== "none") {
                socket.close();
                errorMensaje.innerHTML = "⏱️ El servidor tardó demasiado en establecer la conexión SSH.";
                btnReintentar.style.display = "inline-block";
            }
        }, 10000);
        socket.responseTimer = responseTimeout;
    };

    socket.onmessage = (event) => {
        try {
            const msg = JSON.parse(event.data);
            if (socket.responseTimer) clearTimeout(socket.responseTimer);

            if (msg.type === "cmd_output") { appendToTerminal(msg.output); return; }
            if (msg.type === "cmd_error") { appendToTerminal(`❌ ${msg.error}`, true); return; }
            if (msg.redirect) { window.location.href = msg.redirect; return; }

            if (msg.error === "ssh_connection_failed") {
                errorMensaje.innerHTML = `<strong>⚠️ Error de Conexión SSH:</strong><br>${msg.message}`;
                errorContainer.style.backgroundColor = "#f8d7da";
                errorContainer.style.color = "#721c24";
                btnReintentar.style.display = "inline-block";
                chartsContainer.style.display = "none";
                return;
            }

        if (msg.status === "ssh_connected") {

    errorContainer.style.display = "none";

    // Mostrar dashboard ASCII
    chartsContainer.style.display = "grid";

    // Forzar actualización del layout
    void chartsContainer.offsetWidth;

    return;
}
            // Actualizar métricas
// ACTUALIZAR DASHBOARD ASCII
if (chartsContainer.style.display !== "none") {

    const dashboardData = {};

    // CPU
    if (msg.cpu !== undefined) {
        dashboardData.cpu = msg.cpu;
    }

    // RAM
    if (msg.ram !== undefined) {
        dashboardData.ram = msg.ram;
    }

    // DISCO
    if (msg.disk !== undefined) {
        dashboardData.disk = msg.disk;
    }

    // TEMPERATURA
    // TEMPERATURA — el WS manda msg.temperature = { cpu, gpu, ssd }
    if (msg.temperature !== undefined) {
        dashboardData.temperature = msg.temperature;
    }
    // SSH: sesiones activas
    if (msg.ssh !== undefined) {
        dashboardData.ssh = msg.ssh;
    }

    // RED
       // RED — el WS manda msg.network = { rx_mb_s, tx_mb_s, received_mb, sent_mb }
    if (msg.network !== undefined) {
        dashboardData.network = msg.network;
    }

    // Enviar datos al renderizador
    if (Object.keys(dashboardData).length > 0) {

        window.LinuxAsciiDashboard.update(dashboardData);

    }
}
        } catch (err) {
            console.error("Error parseando mensaje WS", err);
        }
    };

    socket.onerror = () => {
        clearTimeout(connectionTimeout);
        errorMensaje.innerHTML = "❌ No se pudo conectar al servidor WebSocket.";
        btnReintentar.style.display = "inline-block";
    };

    socket.onclose = () => {
        if (errorContainer.style.display !== "none" && btnReintentar.style.display === "none") {
            errorMensaje.innerHTML = "🔌 La conexión con el servidor se cerró inesperadamente.";
            btnReintentar.style.display = "inline-block";
        }
        activeSocket = null;
    };

    btnReintentar.onclick = () => {
        if (activeSocket) activeSocket.close();
        connectMetricsWebSocket();
    };
}

// ============= TERMINAL SSH =============
let terminalVisible = false;
const terminalDiv = document.getElementById('matrix-terminal');
const toggleBtn = document.getElementById('toggle-terminal');
const terminalOutput = document.getElementById('terminal-output');
const terminalInput = document.getElementById('terminal-input');

function appendToTerminal(text, isError = false) {
    const line = document.createElement('div');
    line.textContent = text;
    line.style.color = isError ? '#f44' : '#0f0';
    line.style.whiteSpace = 'pre-wrap';
    line.style.fontFamily = 'monospace';
    terminalOutput.appendChild(line);
    terminalOutput.scrollTop = terminalOutput.scrollHeight;
}

function sendCommand(command) {
    if (!activeSocket || activeSocket.readyState !== WebSocket.OPEN) {
        appendToTerminal('⚠️ No hay conexión WebSocket.', true);
        return;
    }
    activeSocket.send(`cmd:${command}`);
    appendToTerminal(`$ ${command}`);
}

toggleBtn.onclick = () => {
    terminalVisible = !terminalVisible;
    terminalDiv.style.display = terminalVisible ? 'flex' : 'none';
    if (terminalVisible) terminalInput.focus();
};

terminalInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        const cmd = terminalInput.value.trim();
        if (cmd) { sendCommand(cmd); terminalInput.value = ''; }
    }
});

const header = document.getElementById('terminal-header');
let isDragging = false;
let offsetX, offsetY;

header.addEventListener('mousedown', (e) => {
    isDragging = true;
    offsetX = e.clientX - terminalDiv.offsetLeft;
    offsetY = e.clientY - terminalDiv.offsetTop;
    terminalDiv.style.position = 'fixed';
    terminalDiv.style.margin = '0';
});

window.addEventListener('mousemove', (e) => {
    if (isDragging) {
        terminalDiv.style.left = (e.clientX - offsetX) + 'px';
        terminalDiv.style.top = (e.clientY - offsetY) + 'px';
        terminalDiv.style.right = 'auto';
        terminalDiv.style.bottom = 'auto';
    }
});
window.addEventListener('mouseup', () => isDragging = false);

document.addEventListener('DOMContentLoaded', connectMetricsWebSocket);