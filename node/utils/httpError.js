// Error con código HTTP. Lo lanzás desde cualquier lado y el manejador
// central (en server.js) lo convierte en la respuesta correcta.
//   throw new HttpError(409, "El usuario ya existe");
class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

module.exports = HttpError;
