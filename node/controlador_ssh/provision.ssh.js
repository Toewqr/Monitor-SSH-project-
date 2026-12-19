// "ssh-copy-id" hecho en Node.
//
// ssh-copy-id es un programita de consola que hace, en el fondo, 3 cosas:
//   1. se conecta al servidor con tu contraseña
//   2. agrega tu clave PÚBLICA al archivo ~/.ssh/authorized_keys del servidor
//   3. se asegura de que los permisos sean los correctos
// No hace falta llamarlo desde Node (pide la contraseña por teclado, es incómodo de automatizar):
// con ssh2 hacemos exactamente lo mismo, con un exec.

const { utils } = require('ssh2');
const SshClient = require('./control.ssh');

// Una clave pública OpenSSH tiene esta forma: "ssh-ed25519 AAAA... comentario"
const PUBKEY_RE = /^ssh-ed25519 [A-Za-z0-9+/]+={0,2}( [A-Za-z0-9._@-]+)?$/;

function buildInstallCommand(publicKey) {
    // La clave la generamos nosotros, pero igual la validamos antes de meterla
    // dentro de un comando de shell: así es imposible inyectar nada.
    if (!PUBKEY_RE.test(publicKey)) throw new Error('Clave pública con formato inesperado');

    const f = '~/.ssh/authorized_keys';
    return [
        'umask 077',
        'mkdir -p ~/.ssh',
        'chmod 700 ~/.ssh',                 // sshd rechaza la carpeta si otros pueden escribir
        `touch ${f}`,
        `chmod 600 ${f}`,
        // si la clave ya está, no la repite (idempotente, igual que ssh-copy-id)
        `if ! grep -qxF '${publicKey}' ${f}; then` +
        // si el archivo no termina en salto de línea, agregamos uno para no pegar dos claves en la misma línea
        ` [ -z "$(tail -c1 ${f})" ] || echo >> ${f};` +
        ` echo '${publicKey}' >> ${f}; fi`,
        // en sistemas con SELinux (Fedora, RHEL...) hay que restaurar el contexto
        `(command -v restorecon >/dev/null 2>&1 && restorecon -F ~/.ssh ${f}) || true`
    ].join(' && ');
}

/**
 * PRIMERA conexión: entra con contraseña, instala una clave nueva y comprueba que la clave funcione.
 * La contraseña se usa acá y NO se guarda en ningún lado.
 *
 * Devuelve { publicKey, privateKey, hostFingerprint } para guardar en la base.
 */
async function provisionKey({ host, port = 22, username, password }) {
    const { public: publicKey, private: privateKey } =
        utils.generateKeyPairSync('ed25519', { comment: 'auditor-ssh' });

    // --- Paso 1: entrar con contraseña e instalar la clave pública ---
    const porPassword = new SshClient();
    let hostFingerprint;
    try {
        await porPassword.connect({ host, port, username, password });
        hostFingerprint = porPassword.hostFingerprint; // la "huella" del servidor: la guardamos (primera vez = confiamos)
        await porPassword.exec(buildInstallCommand(publicKey));
    } finally {
        porPassword.end();
    }

    // --- Paso 2: comprobar que ahora entra SOLO con la clave (y con la misma huella) ---
    const porClave = new SshClient();
    try {
        await porClave.connect({ host, port, username, privateKey, expectedFingerprint: hostFingerprint });
        await porClave.exec('echo ok');
    } catch (err) {
        const e = new Error('La clave se instaló pero el servidor no la aceptó: ' + err.message);
        e.code = 'KEY_NOT_ACCEPTED';
        throw e;
    } finally {
        porClave.end();
    }

    return { publicKey, privateKey, hostFingerprint };
}

module.exports = { provisionKey, buildInstallCommand };
