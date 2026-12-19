const crypto = require('crypto');
const { Client } = require('ssh2');

// Se lanza cuando la huella del servidor NO coincide con la que guardamos la primera vez.
// Puede ser un reinstall del servidor... o alguien interponiéndose (ataque "man in the middle").
class HostKeyMismatchError extends Error {
    constructor(esperada, recibida) {
        super('La huella del servidor cambió');
        this.code = 'HOSTKEY_MISMATCH';
        this.esperada = esperada;
        this.recibida = recibida;
    }
}

// Huella en el mismo formato que muestra `ssh-keygen -lf` -> "SHA256:abc..."
function fingerprintOf(hostKey) {
    const b64 = crypto.createHash('sha256').update(hostKey).digest('base64').replace(/=+$/, '');
    return `SHA256:${b64}`;
}

class sshClient {

    constructor() {
        this.ssh = new Client();
        this.connected = false;
        this.hostFingerprint = null; // se completa durante connect()
    }

    /**
     * Conecta por clave privada O por contraseña (una de las dos).
     * - expectedFingerprint: si la pasás, se EXIGE que el servidor tenga esa huella.
     *   Si no la pasás (primera conexión), acepta cualquiera y la deja en this.hostFingerprint
     *   para que la guardes.
     */
    connect({ host, port = 22, username, privateKey, password, expectedFingerprint, timeout = 15000 }) {
        return new Promise((resolve, reject) => {
            if (this.connected) return resolve();

            let mismatch = null;

            const timeoutId = setTimeout(() => {
                this.ssh.end();
                reject(new Error(`Timeout: no se pudo conectar a ${host}:${port}`));
            }, timeout);

            this.ssh.on('ready', () => {
                clearTimeout(timeoutId);
                this.connected = true;
                resolve();
            });

            this.ssh.on('error', (err) => {
                clearTimeout(timeoutId);
                reject(mismatch || err); // si fue por la huella, ese es el error real
            });

            this.ssh.connect({
                host,
                port,
                username,
                privateKey,
                password,
                readyTimeout: timeout,
                hostVerifier: (hostKey) => {
                    const recibida = fingerprintOf(hostKey);
                    this.hostFingerprint = recibida;
                    if (expectedFingerprint && recibida !== expectedFingerprint) {
                        mismatch = new HostKeyMismatchError(expectedFingerprint, recibida);
                        return false; // corta el handshake ANTES de mandar contraseña o clave
                    }
                    return true;
                }
            });
        });
    }

    exec(comando) {
        return new Promise((resolve, reject) => {
            this.ssh.exec(comando, (err, stream) => {
                if (err) return reject(err);

                let datos = '';
                let errores = '';

                stream.on('data', (data) => { datos += data.toString(); });
                stream.stderr.on('data', (data) => { errores += data.toString(); });

                stream.on('close', (code) => {
                    if (code === 0) {
                        resolve(datos.trim());
                    } else {
                        reject(new Error(`Comando falló (código ${code}): ${errores}`));
                    }
                });
            });
        });
    }

    end() {
        this.ssh.end();
        this.connected = false;
    }
}

module.exports = sshClient;
module.exports.HostKeyMismatchError = HostKeyMismatchError;
