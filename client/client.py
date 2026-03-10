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

# ─── Argumentos CLI ────────────────────────────────────────────────────
def parse_args():
    parser = argparse.ArgumentParser(description="Cliente Regional CNS - Storage Cluster")
    parser.add_argument("--id", default="regional-1", help="ID del nodo regional (ej: regional-1)")
    parser.add_argument("--host", default="127.0.0.1", help="IP del servidor central (ej: 192.168.1.100)")
    parser.add_argument("--port", type=int, default=5000, help="Puerto TCP del servidor (default: 5000)")
    parser.add_argument("--interval", type=int, default=5, help="Intervalo de envío en segundos (default: 5)")
    return parser.parse_args()


# ─── Obtener métricas del primer disco con psutil ──────────────────────
def get_disk_metrics():
    """Obtiene info del primer disco del sistema usando psutil."""
    try:
        partitions = psutil.disk_partitions(all=False)
        if not partitions:
            return fallback_metrics()

        # Tomar el primer disco/partición
        part = partitions[0]
        usage = psutil.disk_usage(part.mountpoint)

        # Determinar tipo de disco (SSD/HDD)
        disk_type = "SSD" if "ssd" in part.opts.lower() else "HDD/SSD"

        # En Linux, intentar detectar si es SSD via rotational
        if sys.platform.startswith("linux"):
            try:
                # Extraer device name (ej: sda de /dev/sda1)
                dev_name = os.path.basename(part.device).rstrip("0123456789")
                rotational_path = f"/sys/block/{dev_name}/queue/rotational"
                if os.path.exists(rotational_path):
                    with open(rotational_path) as f:
                        disk_type = "HDD" if f.read().strip() == "1" else "SSD"
            except Exception:
                pass

        return {
            "diskName": part.device or part.mountpoint,
            "diskType": disk_type,
            "capacity": round(usage.total / (1024 ** 3), 2),   # GB
            "used":     round(usage.used / (1024 ** 3), 2),     # GB
            "free":     round(usage.free / (1024 ** 3), 2),     # GB
        }
    except Exception as e:
        print(f"[DISK] Error obteniendo métricas: {e}")
        return fallback_metrics()


def fallback_metrics():
    return {
        "diskName": "C:" if sys.platform == "win32" else "/dev/sda1",
        "diskType": "HDD",
        "capacity": 500.0,
        "used": 250.0,
        "free": 250.0,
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

                        # MODIFICACIÓN 1: Detectar comando exacto de actualización y guardar en log
                        if command_text == "Actualización de configuración":
                            logger.info(f"Comando del servidor detectado: {command_text}")
                            print(f"[LOG] Sincronización guardada en archivo.log")
                        else:
                            logger.info(f"Comando del servidor: {command_text}")
                            print(f"[LOG] Guardado en archivo.log")

                        # Enviar ACK de confirmación como pide el PDF
                        ack = json.dumps({
                            "type": "ACK",
                            "clientId": client_id,
                            "message": f"{command_text}"
                        }) + "\n"
                        sock.sendall(ack.encode("utf-8"))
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
            while not stop_event.is_set():
                disk = get_disk_metrics()
                ip, mac = get_network_info()
                current_time = datetime.now().isoformat() # ISO Format para comparación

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
                    "iops":     get_random_iops(),
                }) + "\n"

                try:
                    sock.sendall(payload.encode("utf-8"))
                    print(
                        f"[CLIENT] 📤 Métricas enviadas — "
                        f"Disco: {disk['diskName']}, "
                        f"Capacidad: {disk['capacity']} GB, "
                        f"Usado: {disk['used']} GB, "
                        f"IOPS: {json.loads(payload.strip())['iops']}"
                    )
                except (BrokenPipeError, ConnectionResetError, OSError):
                    print("[CLIENT] ❌ Error enviando métricas.")
                    stop_event.set()
                    break

                # Esperar el intervalo (pero chequear stop_event cada 0.5s)
                for _ in range(args.interval * 2):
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
