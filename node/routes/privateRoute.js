const express = require("express");
const net = require('net');
const path = require('path');
const router = express.Router();
const { requireAuth } = require('../middleware/authMiddleware');
const UserSshRepository = require('../models/user.ssh.js');
const { provisionKey } = require('../controlador_ssh/provision.ssh.js');
const describeSshError = require('../utils/sshErrors');
const HttpError = require('../utils/httpError');

// Estas páginas NO están en /public: solo salen de acá, después de pasar por requireAuth.
const PRIVATE_VIEWS = path.join(__dirname, '../views/private');

const HOST_RE = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/i;
const LINUX_USER_RE = /^[a-z_][a-z0-9_-]{0,31}$/i;

// ---------- Conectar / ver métricas ----------
router.get("/conectar", requireAuth, async (req, res) => {
    const ssh = await UserSshRepository.findSSH(req.user.nombre);
    const view = ssh ? 'estadisticas.html' : 'conectar.html';
    res.sendFile(path.join(PRIVATE_VIEWS, view));
});

// ---------- PRIMERA conexión: contraseña -> instala la clave -> listo ----------
// Después de esto el usuario NUNCA más manda la contraseña: las conexiones siguientes
// (el WebSocket de métricas) usan la clave privada guardada.
router.post("/sshConect", requireAuth, async (req, res) => {
    const { host, usuario: serverName, password } = req.body;
    const port = req.body.port ? Number(req.body.port) : 22;

    if (!host || !serverName || !password) {
        throw new HttpError(400, 'Completá servidor, usuario y contraseña');
    }
    if (!(net.isIP(host) || HOST_RE.test(host))) {
        throw new HttpError(400, 'El host no es una IP ni un nombre válido');
    }
    if (!LINUX_USER_RE.test(serverName)) {
        throw new HttpError(400, 'El nombre de usuario del servidor no es válido');
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new HttpError(400, 'El puerto debe estar entre 1 y 65535');
    }
    if (password.length > 1024) {
        throw new HttpError(400, 'La contraseña es demasiado larga');
    }
    if (await UserSshRepository.findSSH(req.user.nombre)) {
        throw new HttpError(409, 'Ya tenés un servidor configurado');
    }

    let claves;
    try {
        claves = await provisionKey({ host, port, username: serverName, password });
    } catch (err) {
        const { status, message } = describeSshError(err);
        console.error(`[SSH] provisión fallida para ${req.user.nombre} -> ${host}:${port}: ${err.message}`);
        throw new HttpError(status, message);
    }

    await UserSshRepository.save(req.user.nombre, { host, port, serverName, ...claves });

    // La contraseña ya cumplió su función: no se guardó ni se logueó. Solo queda la clave.
    res.json({ success: true, redirect: '/conectar' });
});

module.exports = router;
