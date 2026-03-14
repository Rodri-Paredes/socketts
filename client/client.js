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

const WINDOWS_DRIVE_TYPES = {
    2: 'USB',
    3: 'HDD/SSD',
};

const UNIX_EXCLUDED_FILESYSTEMS = new Set([
    'autofs',
    'binfmt_misc',
    'cgroup',
    'cgroup2',
    'configfs',
    'debugfs',
    'devpts',
    'devtmpfs',
    'fusectl',
    'hugetlbfs',
    'iso9660',
    'mqueue',
    'nsfs',
    'overlay',
    'proc',
    'pstore',
    'rpc_pipefs',
    'securityfs',
    'selinuxfs',
    'squashfs',
    'sysfs',
    'tmpfs',
    'tracefs',
]);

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

function buildStorageSignature(storageDevices) {
    return storageDevices
        .map((device) => `${device.mountpoint}:${device.capacity}:${device.free}`)
        .sort()
        .join('|');
}

function aggregateStorageDevices(storageDevices) {
    if (!storageDevices.length) {
        return {
            diskName: os.platform() === 'win32' ? 'C:' : '/dev/sda1',
            diskType: 'HDD/SSD',
            capacity: 500,
            used: 250,
            free: 250,
            deviceCount: 1,
            storageDevices: [],
            storageSignature: 'fallback',
        };
    }

    const capacity = storageDevices.reduce((sum, device) => sum + device.capacity, 0);
    const used = storageDevices.reduce((sum, device) => sum + device.used, 0);
    const free = storageDevices.reduce((sum, device) => sum + device.free, 0);
    const diskTypes = new Set(storageDevices.map((device) => device.type));

    return {
        diskName: storageDevices.map((device) => device.name).join(', '),
        diskType: diskTypes.size === 1 ? storageDevices[0].type : 'Mixto',
        capacity: Number(capacity.toFixed(2)),
        used: Number(used.toFixed(2)),
        free: Number(free.toFixed(2)),
        deviceCount: storageDevices.length,
        storageDevices,
        storageSignature: buildStorageSignature(storageDevices),
    };
}

function getWindowsStorageDevices() {
    const output = execSync(
        'powershell -NoProfile -Command "Get-CimInstance Win32_LogicalDisk | Select-Object DeviceID,DriveType,Size,FreeSpace | ConvertTo-Json -Compress"',
        { encoding: 'utf8', timeout: 5000 }
    );

    const rows = JSON.parse(output);
    const devices = Array.isArray(rows) ? rows : [rows];

    return devices
        .filter((device) => WINDOWS_DRIVE_TYPES[device.DriveType] && Number(device.Size) > 0)
        .map((device) => {
            const sizeBytes = Number(device.Size);
            const freeBytes = Number(device.FreeSpace || 0);
            const usedBytes = Math.max(sizeBytes - freeBytes, 0);
            const mountpoint = `${device.DeviceID}\\`;

            return {
                name: device.DeviceID,
                mountpoint,
                type: WINDOWS_DRIVE_TYPES[device.DriveType],
                capacity: Number((sizeBytes / (1024 ** 3)).toFixed(2)),
                used: Number((usedBytes / (1024 ** 3)).toFixed(2)),
                free: Number((freeBytes / (1024 ** 3)).toFixed(2)),
            };
        })
        .sort((left, right) => left.mountpoint.localeCompare(right.mountpoint));
}

function getUnixStorageDevices() {
    const output = execSync('df -kP', {
        encoding: 'utf8',
        timeout: 5000,
    });

    const lines = output.trim().split('\n').slice(1);
    const seenMountpoints = new Set();

    return lines
        .map((line) => line.trim().split(/\s+/))
        .filter((parts) => parts.length >= 6)
        .map((parts) => ({
            source: parts[0],
            sizeKb: Number(parts[1]),
            usedKb: Number(parts[2]),
            freeKb: Number(parts[3]),
            mountpoint: parts[5],
        }))
        .filter((device) => !UNIX_EXCLUDED_FILESYSTEMS.has(device.source.toLowerCase()))
        .filter((device) => !device.source.startsWith('/dev/loop'))
        .filter((device) => device.sizeKb > 0)
        .filter((device) => {
            if (seenMountpoints.has(device.mountpoint)) {
                return false;
            }

            seenMountpoints.add(device.mountpoint);
            return true;
        })
        .map((device) => ({
            name: device.source,
            mountpoint: device.mountpoint,
            type: 'HDD/SSD',
            capacity: Number((device.sizeKb / (1024 ** 2)).toFixed(2)),
            used: Number((device.usedKb / (1024 ** 2)).toFixed(2)),
            free: Number((device.freeKb / (1024 ** 2)).toFixed(2)),
        }))
        .sort((left, right) => left.mountpoint.localeCompare(right.mountpoint));
}

function describeStorageChanges(previousDevices, currentDevices) {
    const previousIndex = new Map(previousDevices.map((device) => [device.mountpoint, device]));
    const currentIndex = new Map(currentDevices.map((device) => [device.mountpoint, device]));

    for (const [mountpoint, device] of currentIndex.entries()) {
        if (!previousIndex.has(mountpoint)) {
            console.log(`[STORAGE] Nuevo dispositivo detectado: ${device.name}`);
        }
    }

    for (const [mountpoint, device] of previousIndex.entries()) {
        if (!currentIndex.has(mountpoint)) {
            console.log(`[STORAGE] Dispositivo desconectado: ${device.name}`);
        }
    }
}

// ─── Obtener métricas agregadas del almacenamiento ─────────────────────
function getDiskMetrics() {
    const platform = os.platform();

    try {
        if (platform === 'win32') {
            return aggregateStorageDevices(getWindowsStorageDevices());
        }

        return aggregateStorageDevices(getUnixStorageDevices());
    } catch (err) {
        console.error('[DISK] Error obteniendo métricas del almacenamiento:', err.message);
    }

    return aggregateStorageDevices([]);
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
    let lastStorageSignature = null;
    let lastStorageDevices = [];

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
        if (lastStorageSignature && disk.storageSignature !== lastStorageSignature) {
            describeStorageChanges(lastStorageDevices, disk.storageDevices || []);
        }

        lastStorageSignature = disk.storageSignature;
        lastStorageDevices = disk.storageDevices || [];

        const payload = {
            type: 'metrics',
            clientId: config.id,
            diskName: disk.diskName,
            diskType: disk.diskType,
            capacity: disk.capacity,
            used: disk.used,
            free: disk.free,
            deviceCount: disk.deviceCount,
            storageDevices: disk.storageDevices,
            iops: getRandomIOPS(),
        };

        const message = JSON.stringify(payload) + '\n';
        client.write(message);
        console.log(`[CLIENT] 📤 Métricas enviadas — Disco: ${disk.diskName}, Unidades: ${disk.deviceCount}, Capacidad: ${disk.capacity} GB, Usado: ${disk.used} GB, IOPS: ${payload.iops}`);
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
