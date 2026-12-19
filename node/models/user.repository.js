const DBlocal = require("db-local");
const { Schema } = new DBlocal({ path: './mongoDB' });
const bcrypt = require('bcrypt');
const HttpError = require('../utils/httpError');

const User = Schema('User', {
    nombre: { type: String, required: true },
    mail: { type: String, required: true },
    password: { type: String, required: true },
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

class UserRepository {

    // Devuelve { _id, nombre, mail } o lanza HttpError (400 / 409)
    static async create({ userName, Usermail, password }) {
        if (!userName || !Usermail || !password) {
            throw new HttpError(400, "Todos los campos son requeridos");
        }
        if (!EMAIL_RE.test(Usermail)) {
            throw new HttpError(400, "El email no tiene un formato válido");
        }
        if (password.length < MIN_PASSWORD) {
            throw new HttpError(400, `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres`);
        }

        if (User.findOne({ nombre: userName })) {
            throw new HttpError(409, "El nombre de usuario ya existe");
        }
        if (User.findOne({ mail: Usermail })) {
            throw new HttpError(409, "El email ya está registrado");
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const saved = User.create({
            nombre: userName,
            mail: Usermail,
            password: hashedPassword
        }).save();

        // Nunca devolvemos (ni logueamos) el hash
        return { _id: saved._id, nombre: saved.nombre, mail: saved.mail };
    }

    // Devuelve { _id, nombre, mail } o lanza HttpError(401)
    static async login({ userName, password }) {
        if (!userName || !password) {
            throw new HttpError(400, "Usuario y contraseña son requeridos");
        }

        const user = User.findOne({ nombre: userName });

        // Mismo mensaje si el usuario no existe o si la contraseña está mal:
        // así nadie puede descubrir qué usuarios existen.
        const ok = user && await bcrypt.compare(password, user.password);
        if (!ok) throw new HttpError(401, "Credenciales incorrectas");

        return { _id: user._id, nombre: user.nombre, mail: user.mail };
    }
}

module.exports = UserRepository;
