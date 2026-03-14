const express = require('express');
const Metric = require('./models/Metric');
const MetricHistory = require('./models/MetricHistory');
const { sendCommandToClient, getConnectedClientIds } = require('./socketServer');

const router = express.Router();

// ─── Nombres de las 9 administraciones regionales CNS ─────────────────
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

/**
 * GET /api/status
 * Retorna los datos de todos los nodos y los totales globales del cluster.
 */
router.get('/status', async (req, res) => {
    try {
        const metrics = await Metric.find({}).lean();
        const connectedIds = getConnectedClientIds();

        const nodes = metrics.map((m) => ({
            clientId: m.clientId,
            regionalName: REGIONAL_NAMES[m.clientId] || m.clientId,
            diskName: m.diskName,
            type: m.type,
            capacity: m.capacity,
            used: m.used,
            free: m.free,
            deviceCount: m.deviceCount || 0,
            storageDevices: m.storageDevices || [],
            iops: m.iops,
            status: m.status,
            connected: connectedIds.includes(m.clientId),
            timestamp: m.timestamp,
            lastSeen: m.lastSeen,
        }));

        // ── Cálculo de totales globales del cluster ────────────────────
        const totalCapacity = metrics.reduce((sum, m) => sum + (m.capacity || 0), 0);
        const totalUsed = metrics.reduce((sum, m) => sum + (m.used || 0), 0);
        const totalFree = metrics.reduce((sum, m) => sum + (m.free || 0), 0);
        const totalDevices = metrics.reduce((sum, m) => sum + (m.deviceCount || 0), 0);
        const utilization = totalCapacity > 0
            ? ((totalUsed / totalCapacity) * 100).toFixed(1)
            : 0;

        const activeNodes = metrics.filter((m) => m.status === 'Activo').length;
        const totalNodes = metrics.length;

        res.json({
            cluster: {
                totalCapacity,
                totalUsed,
                totalFree,
                totalDevices,
                utilization: parseFloat(utilization),
                activeNodes,
                totalNodes,
            },
            nodes,
        });
    } catch (err) {
        console.error('[API] Error en /api/status:', err.message);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

/**
 * GET /api/history/:clientId
 * Retorna el historial de métricas de la última hora para una regional.
 */
router.get('/history/:clientId', async (req, res) => {
    try {
        const { clientId } = req.params;
        const hoursBack = parseInt(req.query.hours) || 1;
        const since = new Date(Date.now() - hoursBack * 60 * 60 * 1000);

        // Datos históricos
        const history = await MetricHistory.find({
            clientId,
            timestamp: { $gte: since },
        })
            .sort({ timestamp: 1 })
            .lean();

        // Estado actual
        const current = await Metric.findOne({ clientId }).lean();
        const connectedIds = getConnectedClientIds();

        res.json({
            clientId,
            regionalName: REGIONAL_NAMES[clientId] || clientId,
            current: current
                ? {
                    ...current,
                    connected: connectedIds.includes(clientId),
                    regionalName: REGIONAL_NAMES[clientId] || clientId,
                }
                : null,
            history,
            totalRecords: history.length,
        });
    } catch (err) {
        console.error('[API] Error en /api/history:', err.message);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

/**
 * POST /api/command
 * Envía un mensaje al cliente especificado a través del socket TCP.
 */
router.post('/command', (req, res) => {
    const { clientId, message } = req.body;

    if (!clientId || !message) {
        return res.status(400).json({ error: 'Se requieren clientId y message' });
    }

    const result = sendCommandToClient(clientId, message);
    res.json(result);
});

module.exports = router;
