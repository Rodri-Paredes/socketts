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

function normalizeStorageDevices(storageDevices = []) {
    if (!Array.isArray(storageDevices)) {
        return [];
    }

    return storageDevices
        .filter((device) => device && device.mountpoint)
        .map((device) => ({
            name: device.name || device.mountpoint,
            mountpoint: device.mountpoint,
            type: device.type || 'HDD/SSD',
            capacity: Number(device.capacity) || 0,
            used: Number(device.used) || 0,
            free: Number(device.free) || 0,
        }))
        .sort((left, right) => left.mountpoint.localeCompare(right.mountpoint));
}

function summarizeDeviceChanges(previousDevices = [], currentDevices = []) {
    const previousIndex = new Map(previousDevices.map((device) => [device.mountpoint, device]));
    const currentIndex = new Map(currentDevices.map((device) => [device.mountpoint, device]));
    const added = [];
    const removed = [];

    for (const [mountpoint, device] of currentIndex.entries()) {
        if (!previousIndex.has(mountpoint)) {
            added.push(device.name);
        }
    }

    for (const [mountpoint, device] of previousIndex.entries()) {
        if (!currentIndex.has(mountpoint)) {
            removed.push(device.name);
        }
    }

    if (added.length === 0 && removed.length === 0) {
        return null;
    }

    return { added, removed };
}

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
                    if (rawMsg === 'ACK') {
                        console.log(`[TCP] ACK simple recibido de ${clientId || 'desconocido'}`);
                        continue;
                    }

                    const message = JSON.parse(rawMsg);

                    // ── ACK de confirmación del cliente ────────────────────
                    if (message.type === 'ACK') {
                        console.log(`[TCP] ACK recibido de ${clientId}: ${message.message}`);
                        continue;
                    }

                    // ── Métricas del cliente ───────────────────────────────
                    if (message.type === 'metrics') {
                        clientId = message.clientId;
                        const normalizedDevices = normalizeStorageDevices(message.storageDevices);
                        const previousMetric = await Metric.findOne({ clientId }).lean();

                        // Registrar socket + IP/MAC en el mapa de clientes conectados
                        connectedClients.set(clientId, {
                            socket,
                            lastSeen: new Date(),
                            ip: message.ip || socket.remoteAddress,
                            mac: message.mac || '00:00:00:00:00:00',
                        });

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
                            deviceCount: message.deviceCount || normalizedDevices.length,
                            storageDevices: normalizedDevices,
                            iops: message.iops || 0,
                        };

                        const deviceChanges = previousMetric
                            ? summarizeDeviceChanges(previousMetric.storageDevices, normalizedDevices)
                            : null;

                        if (deviceChanges) {
                            if (deviceChanges.added.length > 0) {
                                console.log(`[STORAGE] ${clientId} conectó: ${deviceChanges.added.join(', ')}`);
                            }
                            if (deviceChanges.removed.length > 0) {
                                console.log(`[STORAGE] ${clientId} desconectó: ${deviceChanges.removed.join(', ')}`);
                            }
                        }

                        // MODIFICACIÓN 1: Sincronización de Tiempo
                        if (message.fecha_hora) {
                            const timestampCliente = new Date(message.fecha_hora).getTime();
                            const diferencia = Math.abs(Date.now() - Number(timestampCliente));
                            console.log(`[SYNC] Diferencia temporal calculada: ${diferencia} ms`);

                            if (diferencia > 30000) {
                                // Enviar como JSON + newline para que el cliente lo parsee
                                const payloadSync = JSON.stringify({
                                    type: 'command',
                                    message: 'Actualización de configuración'
                                }) + '\n';
                                socket.write(payloadSync);
                                console.log(`[SYNC] ⚠️ Enviado 'Actualización de configuración' a ${clientId}`);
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

        // ── Desconexión (NO borrar datos, conservar IP/MAC para el log de caídas)
        socket.on('end', () => {
            console.log(`[TCP] Cliente desconectado: ${clientId || 'desconocido'}`);
            if (clientId && connectedClients.has(clientId)) {
                connectedClients.get(clientId).socket = null;
            }
        });

        socket.on('error', (err) => {
            console.error(`[TCP] Error en socket de ${clientId || 'desconocido'}: ${err.message}`);
            if (clientId && connectedClients.has(clientId)) {
                connectedClients.get(clientId).socket = null;
            }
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

// ─── Detección de Fallos y Log Historial (cada 15 segundos) ──────────────
function startFaultDetection(timeoutMs) {
    const interval = 15000; // Fijo a 15 segundos como pide el PDF

    setInterval(async () => {
        const cutoff = new Date(Date.now() - timeoutMs);

        try {
            // Contar nodos para el resumen del scan
            const totalNodos = await Metric.countDocuments();
            const activos = await Metric.countDocuments({ status: 'Activo' });
            const noReportan = await Metric.countDocuments({ status: 'No Reporta' });
            console.log(`[SCAN] 🔍 Escaneando ${totalNodos} nodos: ${activos} activos, ${noReportan} no reportan`);

            // Solo buscar nodos que ACABAN de caer (Activo -> No Reporta)
            const nuevasCaidas = await Metric.find({
                lastSeen: { $lt: cutoff },
                status: 'Activo'
            }).lean();

            if (nuevasCaidas.length > 0) {
                // Escribir al log SOLO las nuevas caídas
                for (const nodo of nuevasCaidas) {
                    const regional = REGIONAL_NAMES[nodo.clientId] || nodo.clientId;
                    const cachedClient = connectedClients.get(nodo.clientId);
                    const ip = nodo.ip || (cachedClient && cachedClient.ip) || '0.0.0.0';
                    const mac = nodo.mac || (cachedClient && cachedClient.mac) || '00:00:00:00:00:00';

                    const now = new Date();
                    const fecha = now.toISOString().split('T')[0];
                    const hora = now.toTimeString().split(' ')[0].substring(0, 5);

                    const logLine = `[${fecha}] [${hora}] [${regional}] [${ip}] [${mac}] No Reporta.\n`;

                    try {
                        fs.appendFileSync(LOG_FILE, logLine);
                    } catch (err) {
                        console.error('[LOG] Error escribiendo en nodos_caidos.log:', err);
                    }
                }

                // Marcar como No Reporta
                await Metric.updateMany(
                    { clientId: { $in: nuevasCaidas.map(n => n.clientId) } },
                    { $set: { status: 'No Reporta' } }
                );
                console.log(`[FAULT] ⚠️  ${nuevasCaidas.length} nodo(s) marcado(s) como "No Reporta"`);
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
    return Array.from(connectedClients.entries())
        .filter(([, client]) => client.socket && !client.socket.destroyed)
        .map(([clientId]) => clientId);
}

module.exports = {
    startSocketServer,
    startFaultDetection,
    sendCommandToClient,
    getConnectedClientIds,
};
