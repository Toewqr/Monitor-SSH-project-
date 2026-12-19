// Traduce los errores técnicos de ssh2 / red a un mensaje entendible + un código HTTP.
// Lo usan tanto la ruta POST /sshConect como el WebSocket de métricas.
function describeSshError(err) {
    const msg = err?.message || '';

    if (err?.code === 'HOSTKEY_MISMATCH') {
        return {
            status: 502,
            message: 'La huella del servidor cambió desde la primera conexión. ' +
                     'Si no reinstalaste el servidor, podría ser un ataque: no se envió ninguna credencial.'
        };
    }
    if (err?.code === 'KEY_NOT_ACCEPTED') {
        return {
            status: 502,
            message: 'La clave se instaló pero el servidor no la aceptó. Revisá que sshd tenga ' +
                     '"PubkeyAuthentication yes" y que tu carpeta personal no sea escribible por otros.'
        };
    }
    if (err?.level === 'client-authentication' || /authentication methods failed|Authentication failed/i.test(msg)) {
        return {
            status: 422,
            message: 'El servidor rechazó el usuario o la contraseña. Si solo permite claves, ' +
                     'tiene deshabilitado "PasswordAuthentication" y no se puede instalar la clave automáticamente.'
        };
    }
    if (err?.code === 'ENOTFOUND' || /ENOTFOUND/.test(msg)) {
        return { status: 502, message: 'No se pudo encontrar el servidor. Verificá que el nombre o la IP sean correctos.' };
    }
    if (err?.code === 'ECONNREFUSED' || /ECONNREFUSED/.test(msg)) {
        return { status: 502, message: 'El servidor rechazó la conexión en ese puerto. ¿El servicio SSH está corriendo?' };
    }
    if (/timed out|timeout/i.test(msg)) {
        return { status: 504, message: 'Tiempo de espera agotado. El servidor no responde: revisá la IP, el puerto y el firewall.' };
    }
    return { status: 502, message: `Error de conexión SSH: ${msg}` };
}

module.exports = describeSshError;
