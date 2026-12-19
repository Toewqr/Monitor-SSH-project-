const DBlocal = require('db-local');
const { Schema } = new DBlocal({ path: "./mongoDB" });

// Una fila por usuario de la página. Las claves las genera controlador.ssh/provision.ssh.js
const UserSSHI = Schema('UserSSHI', {
    username: { type: String, required: true },          // usuario de ESTA página (no del servidor)
    public_key: { type: String, required: true },
    private_key: { type: String, required: true },
    host: { type: String, required: true },
    port: { type: Number, required: true },
    serverName: { type: String, required: true },         // usuario Linux en el servidor remoto
    hostFingerprint: { type: String, required: true }     // huella del servidor, guardada la primera vez
});

class UserSshRepository {

    // Guarda la configuración que devolvió provisionKey()
    static async save(username, { host, port, serverName, publicKey, privateKey, hostFingerprint }) {
        UserSSHI.create({
            username,
            public_key: publicKey,
            private_key: privateKey,
            host,
            port,
            serverName,
            hostFingerprint
        }).save();
    }

    // Devuelve lo que necesita SshClient.connect() o null si el usuario aún no configuró nada
    static async findSSH(username) {
        const row = UserSSHI.findOne({ username });
        if (!row) return null;

        return {
            host: row.host,
            port: row.port,
            username: row.serverName,
            privateKey: row.private_key,
            hostFingerprint: row.hostFingerprint
        };
    }
}

module.exports = UserSshRepository;
