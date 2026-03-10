require('dotenv').config();
const express = require('express');
const cors = require('cors');
const connectDB = require('./db');
const apiRouter = require('./api');
const { startSocketServer, startFaultDetection } = require('./socketServer');

// ─── Configuración ────────────────────────────────────────────────────
const TCP_PORT = parseInt(process.env.TCP_PORT) || 5000;
const TCP_HOST = process.env.TCP_HOST || '0.0.0.0';
const HTTP_PORT = parseInt(process.env.HTTP_PORT) || 3001;
const FAULT_TIMEOUT = parseInt(process.env.FAULT_TIMEOUT) || 30000;

// ─── Prevenir caídas por errores de socket no capturados ──────────────
process.on('uncaughtException', (err) => {
    console.error('[PROCESS] Excepción no capturada (no fatal):', err.message);
});
process.on('unhandledRejection', (reason) => {
    console.error('[PROCESS] Promesa rechazada no manejada:', reason);
});

async function main() {
    // 1. Conectar a MongoDB
    await connectDB();

    // 2. Iniciar servidor TCP (Sockets puros con net, en 0.0.0.0 para LAN)
    startSocketServer(TCP_PORT, TCP_HOST);

    // 3. Iniciar detección de fallos
    startFaultDetection(FAULT_TIMEOUT);

    // 4. Iniciar servidor HTTP (Express, en 0.0.0.0 para LAN)
    const app = express();
    app.use(cors());
    app.use(express.json());
    app.use('/api', apiRouter);

    // Health check
    app.get('/', (req, res) => {
        res.json({ status: 'ok', service: 'Storage Cluster - Servidor Central' });
    });

    app.listen(HTTP_PORT, '0.0.0.0', () => {
        console.log(`[HTTP] 🌐 API REST escuchando en http://0.0.0.0:${HTTP_PORT}`);
        console.log(`[HTTP] 📊 Dashboard endpoint: http://localhost:${HTTP_PORT}/api/status`);
    });
}

main().catch((err) => {
    console.error('[MAIN] Error fatal:', err);
    process.exit(1);
});
