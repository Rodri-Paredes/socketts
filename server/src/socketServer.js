const net = require('net');
const Metric = require('./models/Metric');
const MetricHistory = require('./models/MetricHistory');

// ─── Estado en memoria ───────────────────────────────────────────────
// Map<clientId, { socket, lastSeen }>
const connectedClients = new Map();

/**
 * Inicia el servidor TCP puro usando la librería `net` de Node.js.
 * Escucha en 0.0.0.0 para permitir conexiones desde cualquier IP en la LAN.
 * Maneja múltiples conexiones concurrentes (una por cliente).
 */
function startSocketServer(port, host) {
    const bindHost = host || '0.0.0.0';

    const server = net.createServer((socket) => {
        let clientId = null;
        let buffer = '';

        console.log(`[TCP] Nueva conexión desde ${socket.remoteAddress}:${socket.remotePort}`);

        // ── Recibir datos ──────────────────────────────────────────────
        socket.on('data', async (data) => {
            buffer += data.toString();

            // Procesar mensajes delimitados por newline
            let boundary;
            while ((boundary = buffer.indexOf('\n')) !== -1) {
                const rawMsg = buffer.substring(0, boundary).trim();
                buffer = buffer.substring(boundary + 1);

                if (!rawMsg) continue;

                try {
                    const message = JSON.parse(rawMsg);

                    // ── ACK de confirmación del cliente ────────────────────
                    if (message.type === 'ACK') {
                        console.log(`[TCP] ACK recibido de ${clientId}: ${message.message}`);
                        continue;
                    }

                    // ── Métricas del cliente ───────────────────────────────
                    if (message.type === 'metrics') {
                        clientId = message.clientId;

                        // Registrar socket en el mapa de clientes conectados
                        connectedClients.set(clientId, { socket, lastSeen: new Date() });

                        const metricData = {
                            clientId,
                            diskName: message.diskName || 'N/A',
                            type: message.diskType || 'HDD',
                            capacity: message.capacity || 0,
                            used: message.used || 0,
                            free: message.free || 0,
                            iops: message.iops || 0,
                        };

                        // 1. Upsert estado actual (Adición Automática de clientes)
                        await Metric.findOneAndUpdate(
                            { clientId },
                            {
                                ...metricData,
                                status: 'Activo',
                                timestamp: new Date(),
                                lastSeen: new Date(),
                            },
                            { upsert: true, new: true }
                        );

                        // 2. Guardar snapshot en historial
                        await MetricHistory.create({
                            ...metricData,
                            timestamp: new Date(),
                        });

                        console.log(`[TCP] Métricas recibidas de ${clientId} — Disco: ${message.diskName}, Usado: ${message.used} GB`);
                    }
                } catch (err) {
                    console.error(`[TCP] Error procesando mensaje: ${err.message}`);
                }
            }
        });

        // ── Desconexión ──────────────────────────────────────────────────
        socket.on('end', () => {
            console.log(`[TCP] Cliente desconectado: ${clientId || 'desconocido'}`);
            if (clientId) connectedClients.delete(clientId);
        });

        socket.on('error', (err) => {
            console.error(`[TCP] Error en socket de ${clientId || 'desconocido'}: ${err.message}`);
            if (clientId) connectedClients.delete(clientId);
        });
    });

    server.on('error', (err) => {
        console.error(`[TCP] Error en servidor TCP: ${err.message}`);
    });

    server.listen(port, bindHost, () => {
        console.log(`[TCP] 🚀 Servidor de Sockets TCP escuchando en ${bindHost}:${port}`);
    });

    return server;
}

// ─── Detección de Fallos ───────────────────────────────────────────────
function startFaultDetection(timeoutMs) {
    const interval = Math.max(timeoutMs / 2, 5000);

    setInterval(async () => {
        const cutoff = new Date(Date.now() - timeoutMs);

        try {
            const result = await Metric.updateMany(
                { lastSeen: { $lt: cutoff }, status: 'Activo' },
                { $set: { status: 'No Reporta' } }
            );

            if (result.modifiedCount > 0) {
                console.log(`[FAULT] ⚠️  ${result.modifiedCount} nodo(s) marcado(s) como "No Reporta"`);
            }
        } catch (err) {
            console.error('[FAULT] Error en detección de fallos:', err.message);
        }
    }, interval);

    console.log(`[FAULT] 🔍 Detección de fallos activa (timeout: ${timeoutMs / 1000}s)`);
}

// ─── Enviar comando a un cliente específico ────────────────────────────
function sendCommandToClient(clientId, message) {
    const client = connectedClients.get(clientId);
    if (!client || !client.socket || client.socket.destroyed) {
        return { success: false, error: 'Cliente no conectado' };
    }

    try {
        const payload = JSON.stringify({ type: 'command', message }) + '\n';
        client.socket.write(payload);
        return { success: true };
    } catch (err) {
        return { success: false, error: err.message };
    }
}

// ─── Obtener lista de clientes conectados ──────────────────────────────
function getConnectedClientIds() {
    return Array.from(connectedClients.keys());
}

module.exports = {
    startSocketServer,
    startFaultDetection,
    sendCommandToClient,
    getConnectedClientIds,
};
