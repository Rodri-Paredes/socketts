"""
═══════════════════════════════════════════════════════════════════════
 NODO REGIONAL — Cliente TCP para Storage Cluster (CNS)
═══════════════════════════════════════════════════════════════════════

 Uso:  python client.py --id regional-1 --host 192.168.1.100 --port 5000

 Dependencias:  pip install psutil
═══════════════════════════════════════════════════════════════════════
"""

import socket
import json
import time
import sys
import os
import argparse
import threading
import random
import logging
import uuid
import ctypes
from datetime import datetime

try:
    import psutil
except ImportError:
    print("[ERROR] Instala psutil: pip install psutil")
    sys.exit(1)

# ─── Configuración de logging ──────────────────────────────────────────
LOG_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "archivo.log")
logging.basicConfig(
    filename=LOG_FILE,
    level=logging.INFO,
    format="[%(asctime)s] %(message)s",
    datefmt="%Y-%m-%dT%H:%M:%S",
)
logger = logging.getLogger("regional_client")

WINDOWS_DRIVE_TYPES = {
    2: "USB",
    3: "HDD/SSD",
}

IGNORED_FILESYSTEMS = {
    "autofs",
    "binfmt_misc",
    "cgroup",
    "cgroup2",
    "configfs",
    "debugfs",
    "devpts",
    "devtmpfs",
    "efivarfs",
    "fusectl",
    "hugetlbfs",
    "iso9660",
    "mqueue",
    "nsfs",
    "overlay",
    "proc",
    "pstore",
    "rpc_pipefs",
    "securityfs",
    "selinuxfs",
    "squashfs",
    "sysfs",
    "tmpfs",
    "tracefs",
}

# ─── Argumentos CLI ────────────────────────────────────────────────────
def parse_args():
    parser = argparse.ArgumentParser(description="Cliente Regional CNS - Storage Cluster")
    parser.add_argument("--id", default="regional-1", help="ID del nodo regional (ej: regional-1)")
    parser.add_argument("--host", default="127.0.0.1", help="IP del servidor central (ej: 192.168.1.100)")
    parser.add_argument("--port", type=int, default=5000, help="Puerto TCP del servidor (default: 5000)")
    parser.add_argument("--interval", type=int, default=5, help="Intervalo de envío en segundos (default: 5)")
    return parser.parse_args()


def get_windows_drive_type(mountpoint):
    if not mountpoint:
        return None

    normalized = mountpoint if mountpoint.endswith("\\") else f"{mountpoint}\\"

    try:
        return ctypes.windll.kernel32.GetDriveTypeW(normalized)
    except Exception:
        return None


def list_storage_devices():
    devices = []
    seen_mountpoints = set()

    try:
        partitions = psutil.disk_partitions(all=False)
    except Exception as error:
        print(f"[DISK] Error listando particiones: {error}")
        return devices

    for part in partitions:
        mountpoint = (part.mountpoint or "").strip()
        if not mountpoint:
            continue

        try:
            usage = psutil.disk_usage(mountpoint)
        except Exception:
            continue

        if usage.total <= 0:
            continue

        if sys.platform == "win32":
            drive_type = get_windows_drive_type(mountpoint)
            if drive_type not in WINDOWS_DRIVE_TYPES:
                continue

            normalized_mountpoint = mountpoint.rstrip("\\").upper()
            if normalized_mountpoint in seen_mountpoints:
                continue

            seen_mountpoints.add(normalized_mountpoint)
            devices.append({
                "name": normalized_mountpoint,
                "mountpoint": f"{normalized_mountpoint}\\",
                "type": WINDOWS_DRIVE_TYPES[drive_type],
                "capacity": round(usage.total / (1024 ** 3), 2),
                "used": round(usage.used / (1024 ** 3), 2),
                "free": round(usage.free / (1024 ** 3), 2),
            })
            continue

        filesystem = (part.fstype or "").lower()
        if filesystem in IGNORED_FILESYSTEMS:
            continue
        if part.device.startswith(("overlay", "tmpfs", "devtmpfs", "proc", "sysfs", "squashfs")):
            continue

        normalized_mountpoint = os.path.normpath(mountpoint)
        if normalized_mountpoint in seen_mountpoints:
            continue

        seen_mountpoints.add(normalized_mountpoint)
        devices.append({
            "name": part.device or normalized_mountpoint,
            "mountpoint": normalized_mountpoint,
            "type": "HDD/SSD",
            "capacity": round(usage.total / (1024 ** 3), 2),
            "used": round(usage.used / (1024 ** 3), 2),
            "free": round(usage.free / (1024 ** 3), 2),
        })

    devices.sort(key=lambda item: item["mountpoint"])
    return devices


def build_storage_signature(storage_devices):
    return "|".join(
        f"{device['mountpoint']}:{device['capacity']}:{device['free']}"
        for device in storage_devices
    )


def describe_storage_changes(previous_devices, current_devices):
    previous_index = {device["mountpoint"]: device for device in previous_devices}
    current_index = {device["mountpoint"]: device for device in current_devices}

    added = [current_index[key]["name"] for key in current_index.keys() - previous_index.keys()]
    removed = [previous_index[key]["name"] for key in previous_index.keys() - current_index.keys()]

    for device_name in added:
        print(f"[STORAGE] Nuevo dispositivo detectado: {device_name}")

    for device_name in removed:
        print(f"[STORAGE] Dispositivo desconectado: {device_name}")


def get_disk_metrics():
    """Obtiene info consolidada de todas las unidades de almacenamiento montadas."""
    try:
        storage_devices = list_storage_devices()
        if not storage_devices:
            return fallback_metrics()

        total_capacity = round(sum(device["capacity"] for device in storage_devices), 2)
        total_used = round(sum(device["used"] for device in storage_devices), 2)
        total_free = round(sum(device["free"] for device in storage_devices), 2)
        disk_types = {device["type"] for device in storage_devices}

        if len(disk_types) == 1:
            disk_type = storage_devices[0]["type"]
        else:
            disk_type = "Mixto"

        return {
            "diskName": ", ".join(device["name"] for device in storage_devices),
            "diskType": disk_type,
            "capacity": total_capacity,
            "used": total_used,
            "free": total_free,
            "deviceCount": len(storage_devices),
            "storageDevices": storage_devices,
            "storageSignature": build_storage_signature(storage_devices),
        }
    except Exception as error:
        print(f"[DISK] Error agregando métricas de almacenamiento: {error}")
        return fallback_metrics()


def fallback_metrics():
    return {
        "diskName": "C:" if sys.platform == "win32" else "/dev/sda1",
        "diskType": "HDD",
        "capacity": 500.0,
        "used": 250.0,
        "free": 250.0,
        "deviceCount": 1,
        "storageDevices": [],
        "storageSignature": "fallback",
    }


# ─── IOPS aleatorio (100-500) ──────────────────────────────────────────
def get_random_iops():
    return random.randint(100, 500)

# ─── Obtener IP Local y Dirección MAC ──────────────────────────────────
def get_network_info():
    try:
        # Obtener IP (conectando un socket dummy)
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
    except Exception:
        ip = "127.0.0.1"
        
    try:
        # Obtener MAC formateada XX:XX:XX:XX:XX:XX
        mac = ':'.join(['{:02x}'.format((uuid.getnode() >> ele) & 0xff) for ele in range(0,8*6,8)][::-1]).upper()
    except Exception:
        mac = "00:00:00:00:00:00"
        
    return ip, mac


# ═══════════════════════════════════════════════════════════════════════
#  HILO DE ESCUCHA — Comunicación Bidireccional
# ═══════════════════════════════════════════════════════════════════════
def listener_thread(sock, client_id, stop_event):
    """Hilo que escucha mensajes del servidor (comandos)."""
    buffer = ""
    while not stop_event.is_set():
        try:
            data = sock.recv(4096)
            if not data:
                print("[CLIENT] Servidor cerró la conexión.")
                stop_event.set()
                break

            buffer += data.decode("utf-8")

            while "\n" in buffer:
                line, buffer = buffer.split("\n", 1)
                line = line.strip()
                if not line:
                    continue

                try:
                    msg = json.loads(line)

                    if msg.get("type") == "command":
                        command_text = msg.get("message", "")
                        print(f"[CLIENT] 📩 Comando recibido: \"{command_text}\"")

                        # MODIFICACIÓN 1: Escritura DIRECTA en archivo.log con flush
                        with open(LOG_FILE, 'a') as f:
                            f.write(command_text + '\n')
                            f.flush()
                        print(f"[LOG] ✅ Escrito en archivo.log: {command_text}")

                        # Respuesta ACK inmediata
                        ack_payload = json.dumps({
                            "type": "ACK",
                            "clientId": client_id,
                            "message": f"ACK: comando '{command_text}' recibido",
                        }) + "\n"
                        sock.sendall(ack_payload.encode("utf-8"))
                        print(f"[CLIENT] ✅ ACK enviado al servidor")

                except json.JSONDecodeError:
                    pass

        except socket.timeout:
            continue
        except (ConnectionResetError, ConnectionAbortedError, OSError):
            print("[CLIENT] Conexión perdida con el servidor.")
            stop_event.set()
            break


# ═══════════════════════════════════════════════════════════════════════
#  CONEXIÓN PRINCIPAL
# ═══════════════════════════════════════════════════════════════════════
def connect(args):
    while True:
        try:
            print(f"[CLIENT] Conectando a {args.host}:{args.port} como {args.id}...")
            sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            sock.connect((args.host, args.port))
            sock.settimeout(1.0)  # Timeout para el hilo listener
            print(f"[CLIENT] ✅ Conectado al servidor central")

            stop_event = threading.Event()

            # Iniciar hilo de escucha (comunicación bidireccional)
            listener = threading.Thread(
                target=listener_thread,
                args=(sock, args.id, stop_event),
                daemon=True,
            )
            listener.start()

            # ── Envío periódico de métricas ────────────────────────────
            last_storage_signature = None
            last_storage_devices = []
            last_sent_at = 0.0

            while not stop_event.is_set():
                disk = get_disk_metrics()
                storage_signature = disk.get("storageSignature")
                now_monotonic = time.monotonic()
                should_send = (
                    storage_signature != last_storage_signature
                    or (now_monotonic - last_sent_at) >= args.interval
                )

                if not should_send:
                    time.sleep(1)
                    continue

                if last_storage_signature is not None and storage_signature != last_storage_signature:
                    describe_storage_changes(last_storage_devices, disk.get("storageDevices", []))

                ip, mac = get_network_info()
                current_time = datetime.now().isoformat()

                payload = json.dumps({
                    "type": "metrics",
                    "clientId": args.id,
                    "fecha_hora": current_time,
                    "ip": ip,
                    "mac": mac,
                    "diskName": disk["diskName"],
                    "diskType": disk["diskType"],
                    "capacity": disk["capacity"],
                    "used":     disk["used"],
                    "free":     disk["free"],
                    "deviceCount": disk["deviceCount"],
                    "storageDevices": disk["storageDevices"],
                    "iops":     get_random_iops(),
                }) + "\n"

                try:
                    sock.sendall(payload.encode("utf-8"))
                    print(
                        f"[CLIENT] 📤 Métricas enviadas — "
                        f"Disco: {disk['diskName']}, "
                        f"Unidades: {disk['deviceCount']}, "
                        f"Capacidad: {disk['capacity']} GB, "
                        f"Usado: {disk['used']} GB, "
                        f"IOPS: {json.loads(payload.strip())['iops']}"
                    )
                    last_storage_signature = storage_signature
                    last_storage_devices = list(disk.get("storageDevices", []))
                    last_sent_at = now_monotonic
                    # (La escucha la maneja el listener_thread automáticamente)
                    
                except (BrokenPipeError, ConnectionResetError, OSError):
                    print("[CLIENT] ❌ Error enviando métricas.")
                    stop_event.set()
                    break

                # Revisar cambios de discos cada segundo para reaccionar sin reiniciar.
                for _ in range(2):
                    if stop_event.is_set():
                        break
                    time.sleep(0.5)

            sock.close()

        except (ConnectionRefusedError, OSError) as e:
            print(f"[CLIENT] ❌ Error de conexión: {e}")

        print("[CLIENT] 🔌 Reintentando en 5 segundos...")
        time.sleep(5)


# ─── Main ──────────────────────────────────────────────────────────────
if __name__ == "__main__":
    args = parse_args()
    print("═" * 55)
    print(f"  NODO REGIONAL: {args.id}")
    print(f"  Servidor: {args.host}:{args.port}")
    print(f"  Intervalo: {args.interval}s")
    print("═" * 55)
    connect(args)
