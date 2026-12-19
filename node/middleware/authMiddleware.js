const jwt = require('jsonwebtoken');
const COOKIE_NAME = 'access_token';

// Opciones de la cookie en UN solo lugar (se usan al crearla y al borrarla)
const cookieOptions = {
    httpOnly: true,                                   // JS del navegador no puede leerla
    sameSite: 'strict',                               // no viaja en requests desde otros sitios
    secure: process.env.NODE_ENV === 'production',    // solo por HTTPS en producción
    maxAge: 60 * 60 * 1000,                           // 1 hora
    path: '/'    
};

// ---------- Helpers de token (también los usa el WebSocket) ----------
// Devuelve los datos del token o LANZA error si es falso / vencido.
function verifyToken(token) {
    return jwt.verify(token, process.env.SECRET_JWT_KEY, { algorithms: ['HS256'] });
}

// Crea el JWT y lo deja en la cookie. Devuelve `res` para poder encadenar:
//   setSessionCookie(res, user).redirect('/') ??? estoy mandando mail y nombre estoy es una mala practica de seguridad
function setSessionCookie(res, user) {
    const token = jwt.sign(
        { id: user._id, nombre: user.nombre, email: user.mail }, // mismo formato en login y registro
        process.env.SECRET_JWT_KEY,
        { expiresIn: '1h', algorithm: 'HS256' }
    );
    return res.cookie(COOKIE_NAME, token, cookieOptions);
}

function clearSessionCookie(res) {
    return res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: undefined });
}

// ---------- Middlewares ----------

// Corre en TODAS las requests: solo "lee" quién sos. Nunca bloquea.
//   token válido    -> req.user = { id, nombre, email }
//   sin token / malo -> req.user = null (y si era un token malo, se borra la cookie)
const authMiddleware = (req, res, next) => {
    req.user = null;
    const token = req.cookies?.[COOKIE_NAME];

    if (token) {
        try {
            req.user = verifyToken(token);
        } catch {
            clearSessionCookie(res); // vencido o adulterado: no lo dejamos pudriéndose en el navegador
        }
    }
    next();
};

// Para PÁGINAS que exigen login: si no hay sesión, te manda a /ingresar.
const requireAuth = (req, res, next) => {
    if (req.user) return next();
    res.redirect('/ingresar');
};

// Para endpoints de DATOS (fetch): si no hay sesión, responde 401 en JSON.
// (un fetch no sabe qué hacer con una redirección a una página HTML)
const requireAuthApi = (req, res, next) => {
    if (req.user) return next();
    res.status(401).json({ success: false, message: 'No autenticado' });
};

// Para /ingresar y /registrarse: si ya tenés sesión, no tiene sentido mostrarlas.
const requireGuest = (req, res, next) => {
    if (req.user) return res.redirect('/');
    next();
};

module.exports = {
    authMiddleware,
    requireAuth,
    requireAuthApi,
    requireGuest,
    verifyToken,
    setSessionCookie,
    clearSessionCookie
};
