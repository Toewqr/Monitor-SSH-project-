require("dotenv").config();
const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');
const { authMiddleware } = require('./middleware/authMiddleware');
const HttpError = require('./utils/httpError');

const indexRoutes = require('./routes/indexRoute.js');
const authRoutes = require('./routes/authRoute.js');
const privateRoutes = require('./routes/privateRoute.js');
const createMetricsWSS = require('./controlador_ssh/webSocket.js');

if (!process.env.SECRET_JWT_KEY) {
    console.error("Falta SECRET_JWT_KEY en el .env (mirá .env.example). Abortando.");
    process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3000;

// ---------- Middlewares globales (el orden importa) ----------
app.use(express.static(path.join(__dirname, 'public'))); // solo archivos públicos: css, js, imágenes, páginas abiertas
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(authMiddleware);                                  // lee la cookie y deja req.user (o null)

// ---------- Rutas ----------
app.use("/", indexRoutes);
app.use("/", authRoutes);
app.use("/", privateRoutes);

// ---------- 404 y manejador central de errores (SIEMPRE al final) ----------
app.use((req, res) => {
    res.status(404).send('Página no encontrada');
});

// Express 5 manda acá cualquier error lanzado en un handler async.
app.use((err, req, res, next) => {
    const status = err.status || 500;
    const esperable = err instanceof HttpError;          // errores que lanzamos nosotros a propósito
    if (status >= 500 && !esperable) console.error(err); // solo los bugs inesperados ensucian la consola
    res.status(status).json({
        success: false,
        message: (esperable || status < 500) ? err.message : 'Error interno del servidor'
    });
});

const server = app.listen(PORT, () => {
    console.log(`Servidor ejecutándose en http://localhost:${PORT}`);
});

createMetricsWSS(server);
