const net = require('net');
const fs = require('fs');
const path = require('path');
const Metric = require('./models/Metric');
const MetricHistory = require('./models/MetricHistory');

const REGIONAL_NAMES = {
    'regional-1': 'Oruro',
    'regional-2': 'La Paz',
    'regional-3': 'Santa Cruz',
    'regional-4': 'Beni',
    'regional-5': 'Tarija',
    'regional-6': 'Pando',
    'regional-7': 'Cochabamba',
    'regional-8': 'Chuquisaca',
    'regional-9': 'Potosí',
};

const LOG_FILE = path.join(__dirname, '..', 'nodos_caidos.log');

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
                            fecha_hora: message.fecha_hora || new Date().toISOString(),
                            ip: message.ip || socket.remoteAddress,
                            mac: message.mac || '00:00:00:00:00:00',
                            diskName: message.diskName || 'N/A',
                            type: message.diskType || 'HDD',
                            capacity: message.capacity || 0,
                            used: message.used || 0,
                            free: message.free || 0,
                            iops: message.iops || 0,
                        };

                        // MODIFICACIÓN 1: Sincronización de Tiempo
                        if (message.fecha_hora) {
                            const clientTime = new Date(message.fecha_hora).getTime();
                            const serverTime = Date.now();
                            const diffSeconds = Math.abs(serverTime - clientTime) / 1000;

                            if (diffSeconds > 30) {
                                console.log(`[SYNC] Diferencia de ${diffSeconds.toFixed(1)}s con ${clientId}. Enviando comando actualización...`);
                                // Enviar comando automático
                                const payloadSync = JSON.stringify({
                                    type: 'command',
                                    message: 'Actualización de configuración'
                                }) + '\n';
                                socket.write(payloadSync);
                            }
                        }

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

                        console.log(`[TCP] Métricas de ${clientId} — Disco: ${message.diskName}, IP: ${metricData.ip}, MAC: ${metricData.mac}`);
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

// ─── Detección de Fallos y Log Historial ─────────────────────────────────
function startFaultDetection(timeoutMs) {
    const interval = Math.max(timeoutMs / 2, 5000);

    setInterval(async () => {
        const cutoff = new Date(Date.now() - timeoutMs);

        try {
            // Buscar los nodos que no han reportado para loguearlos antes de actualizarlos
            const nodosCaidos = await Metric.find({
                lastSeen: { $lt: cutoff },
                status: 'Activo'
            }).lean();

            if (nodosCaidos.length > 0) {
                // MODIFICACIÓN 2: Log de Historial de Caídas
                for (const nodo of nodosCaidos) {
                    const regional = REGIONAL_NAMES[nodo.clientId] || nodo.clientId;
                    const ip = nodo.ip || '0.0.0.0';
                    const mac = nodo.mac || '00:00:00:00:00:00';

                    // Formato: [2026-03-03] [16:05] [Santa Cruz] [122.456.789.013] [00:1A:2B:3C:4D:5E] No Reporta.
                    const now = new Date();
                    const fecha = now.toISOString().split('T')[0]; // YYYY-MM-DD
                    const hora = now.toTimeString().split(' ')[0].substring(0, 5); // HH:mm

                    const logLine = `[${fecha}] [${hora}] [${regional}] [${ip}] [${mac}] No Reporta.\n`;

                    fs.appendFile(LOG_FILE, logLine, (err) => {
                        if (err) console.error('[LOG] Error guardando historial de caídas:', err);
                    });
                }

                // Cambiar estado a 'No Reporta'
                const result = await Metric.updateMany(
                    { clientId: { $in: nodosCaidos.map(n => n.clientId) } },
                    { $set: { status: 'No Reporta' } }
                );

                console.log(`[FAULT] ⚠️  ${result.modifiedCount} nodo(s) marcado(s) como "No Reporta"`);
            }
        } catch (err) {
            console.error('[FAULT] Error en detección de fallos:', err);
        }
    }, interval);

    console.log(`[FAULT] 🔍 Detección de fallos y log de historial activos (timeout: ${timeoutMs / 1000}s)`);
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
