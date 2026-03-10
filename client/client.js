/**
 * ═══════════════════════════════════════════════════════════════════════
 *  NODO REGIONAL — Cliente TCP para Storage Cluster (CNS)
 * ═══════════════════════════════════════════════════════════════════════
 *
 *  Uso:  node client.js --id regional-1 --host 127.0.0.1 --port 5000
 *
 *  Sin dependencias externas: usa solo módulos built-in de Node.js.
 * ═══════════════════════════════════════════════════════════════════════
 */

const net = require('net');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// ─── Parsear argumentos CLI ────────────────────────────────────────────
function parseArgs() {
    const args = process.argv.slice(2);
    const config = {
        id: 'regional-1',
        host: '127.0.0.1',
        port: 5000,
        interval: 5000, // ms entre envíos de métricas
    };

    for (let i = 0; i < args.length; i += 2) {
        switch (args[i]) {
            case '--id': config.id = args[i + 1]; break;
            case '--host': config.host = args[i + 1]; break;
            case '--port': config.port = parseInt(args[i + 1]); break;
            case '--interval': config.interval = parseInt(args[i + 1]); break;
        }
    }

    return config;
}

// ─── Obtener métricas del primer disco del sistema ─────────────────────
function getDiskMetrics() {
    const platform = os.platform();

    try {
        if (platform === 'win32') {
            // Windows: usar wmic
            const output = execSync(
                'wmic logicaldisk get Caption,DriveType,Size,FreeSpace /format:csv',
                { encoding: 'utf8', timeout: 5000 }
            );

            const lines = output.trim().split('\n').filter((l) => l.trim());
            // Primera línea es header, buscar el primer disco con datos
            for (let i = 1; i < lines.length; i++) {
                const parts = lines[i].trim().split(',');
                // CSV: Node, Caption, DriveType, FreeSpace, Size
                if (parts.length >= 5 && parts[4] && parseInt(parts[4]) > 0) {
                    const sizeBytes = parseInt(parts[4]);
                    const freeBytes = parseInt(parts[3]) || 0;
                    const capacityGB = parseFloat((sizeBytes / (1024 ** 3)).toFixed(2));
                    const freeGB = parseFloat((freeBytes / (1024 ** 3)).toFixed(2));
                    const usedGB = parseFloat((capacityGB - freeGB).toFixed(2));

                    // DriveType: 2=Removable, 3=Local, 4=Network, 5=CD
                    const driveType = parseInt(parts[2]);
                    const diskType = driveType === 2 ? 'USB' : 'HDD/SSD';

                    return {
                        diskName: parts[1] || 'C:',
                        diskType,
                        capacity: capacityGB,
                        used: usedGB,
                        free: freeGB,
                    };
                }
            }
        } else {
            // Linux/Mac: usar df
            const output = execSync('df -B1 --output=source,fstype,size,used,avail / 2>/dev/null || df -k /', {
                encoding: 'utf8',
                timeout: 5000,
            });

            const lines = output.trim().split('\n');
            if (lines.length >= 2) {
                const parts = lines[1].trim().split(/\s+/);
                const sizeBytes = parseInt(parts[2]) || 0;
                const usedBytes = parseInt(parts[3]) || 0;
                const availBytes = parseInt(parts[4]) || 0;

                return {
                    diskName: parts[0] || '/dev/sda1',
                    diskType: 'HDD/SSD',
                    capacity: parseFloat((sizeBytes / (1024 ** 3)).toFixed(2)),
                    used: parseFloat((usedBytes / (1024 ** 3)).toFixed(2)),
                    free: parseFloat((availBytes / (1024 ** 3)).toFixed(2)),
                };
            }
        }
    } catch (err) {
        console.error('[DISK] Error obteniendo métricas del disco:', err.message);
    }

    // Fallback
    return {
        diskName: os.platform() === 'win32' ? 'C:' : '/dev/sda1',
        diskType: 'HDD/SSD',
        capacity: 500,
        used: 250,
        free: 250,
    };
}

// ─── Generar IOPS aleatorio (100-500) ──────────────────────────────────
function getRandomIOPS() {
    return Math.floor(Math.random() * 401) + 100;
}

// ─── Log de mensajes recibidos ─────────────────────────────────────────
const LOG_FILE = path.join(__dirname, 'archivo.log');

function logMessage(message) {
    const timestamp = new Date().toISOString();
    const entry = `[${timestamp}] ${message}\n`;
    fs.appendFileSync(LOG_FILE, entry, 'utf8');
    console.log(`[LOG] Mensaje guardado en archivo.log: ${message}`);
}

// ════════════════════════════════════════════════════════════════════════
//  CONEXIÓN TCP PRINCIPAL
// ════════════════════════════════════════════════════════════════════════
function connect(config) {
    let metricsInterval = null;
    let buffer = '';

    const client = new net.Socket();

    console.log(`[CLIENT] Conectando a ${config.host}:${config.port} como ${config.id}...`);

    client.connect(config.port, config.host, () => {
        console.log(`[CLIENT] ✅ Conectado al servidor central`);

        // Enviar métricas periódicamente
        sendMetrics(); // Enviar inmediatamente al conectar
        metricsInterval = setInterval(sendMetrics, config.interval);
    });

    function sendMetrics() {
        const disk = getDiskMetrics();
        const payload = {
            type: 'metrics',
            clientId: config.id,
            diskName: disk.diskName,
            diskType: disk.diskType,
            capacity: disk.capacity,
            used: disk.used,
            free: disk.free,
            iops: getRandomIOPS(),
        };

        const message = JSON.stringify(payload) + '\n';
        client.write(message);
        console.log(`[CLIENT] 📤 Métricas enviadas — Disco: ${disk.diskName}, Capacidad: ${disk.capacity} GB, Usado: ${disk.used} GB, IOPS: ${payload.iops}`);
    }

    // ── Recibir mensajes del servidor (comunicación bidireccional) ──────
    client.on('data', (data) => {
        buffer += data.toString();

        let boundary;
        while ((boundary = buffer.indexOf('\n')) !== -1) {
            const rawMsg = buffer.substring(0, boundary).trim();
            buffer = buffer.substring(boundary + 1);

            if (!rawMsg) continue;

            try {
                const msg = JSON.parse(rawMsg);

                if (msg.type === 'command') {
                    console.log(`[CLIENT] 📩 Comando recibido del servidor: "${msg.message}"`);

                    // Guardar en archivo.log
                    logMessage(`Comando del servidor: ${msg.message}`);

                    // Enviar ACK de confirmación
                    const ack = JSON.stringify({
                        type: 'ACK',
                        clientId: config.id,
                        message: `ACK: Comando "${msg.message}" recibido y registrado`,
                    }) + '\n';
                    client.write(ack);

                    console.log(`[CLIENT] ✅ ACK enviado al servidor`);
                }
            } catch (err) {
                console.error('[CLIENT] Error procesando mensaje del servidor:', err.message);
            }
        }
    });

    // ── Manejo de errores y reconexión ────────────────────────────────
    client.on('error', (err) => {
        console.error(`[CLIENT] ❌ Error de conexión: ${err.message}`);
    });

    client.on('close', () => {
        console.log('[CLIENT] 🔌 Conexión cerrada. Reintentando en 5s...');
        if (metricsInterval) clearInterval(metricsInterval);

        setTimeout(() => connect(config), 5000);
    });
}

// ─── Inicio ────────────────────────────────────────────────────────────
const config = parseArgs();
console.log('═══════════════════════════════════════════════════════');
console.log(`  NODO REGIONAL: ${config.id}`);
console.log(`  Servidor: ${config.host}:${config.port}`);
console.log(`  Intervalo: ${config.interval / 1000}s`);
console.log('═══════════════════════════════════════════════════════');
connect(config);
