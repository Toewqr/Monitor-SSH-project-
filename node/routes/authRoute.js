const express = require("express");
const path = require('path');
const router = express.Router();
const UserRepository = require('../models/user.repository.js');
const { requireGuest, setSessionCookie, clearSessionCookie } = require('../middleware/authMiddleware');

const PAGES = path.join(__dirname, '../public/Páginas');

// ---------- Páginas (solo para NO logueados) ----------
router.get("/ingresar", requireGuest, (req, res) => {
    res.sendFile(path.join(PAGES, 'ingresar.html'));
});

router.get("/registrarse", requireGuest, (req, res) => {
    res.sendFile(path.join(PAGES, 'registrarse.html'));
});

// ---------- Registro ----------
// Si algo falla, el repositorio lanza HttpError (400 / 409) y el manejador
// central de server.js arma la respuesta. No hace falta try/catch (Express 5).
router.post("/registrarse", requireGuest, async (req, res) => {
    const { usuario, email, password } = req.body;

    const user = await UserRepository.create({
        userName: usuario,
        Usermail: email,
        password
    });

    setSessionCookie(res, user).redirect('/');
});

// ---------- Login ----------
router.post("/loginusuario", requireGuest, async (req, res) => {
    const { usuario, password } = req.body;
    const user = await UserRepository.login({ userName: usuario, password });
    setSessionCookie(res, user).redirect('/');
});

// ---------- Logout ----------
// Sin requireAuth a propósito: cerrar sesión estando ya deslogueado no es un error.
router.post("/logout", (req, res) => {
    clearSessionCookie(res).json({ success: true, message: 'Logout exitoso' });
});

module.exports = router;
