const express = require("express");
const path = require('path');
const router = express.Router();

const PAGES = path.join(__dirname, '../public/Páginas');

// Contenido público: no requiere sesión ni conectar un servidor.
// URL -> archivo. (Express no distingue mayúsculas en las rutas por defecto:
// /sabermas y /saberMas llegan al mismo lugar.)
const publicPages = {
    "/":          "index.html",
    "/About":     "aboutus.html",
    "/tutorial":  "tutorialFINAL.html",   // Tutorial para abrir el servidor
    "/saberMas":  "sabermas.html"
};

for (const [url, file] of Object.entries(publicPages)) {
    router.get(url, (req, res) => res.sendFile(path.join(PAGES, file)));
}

// El front (navBar.js, metricas.js) pregunta acá si hay sesión.
// Es PÚBLICO a propósito: un visitante sin sesión recibe loginAuth:false (no un 401).
// Solo devolvemos lo que el front necesita (nada de email, iat, exp...).
router.get("/auth-status", (req, res) => {
    res.json({
        loginAuth: !!req.user,
        user: req.user ? { nombre: req.user.nombre } : null
    });
});

module.exports = router;
