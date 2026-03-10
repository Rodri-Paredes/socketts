# 🚀 CNS Storage Cluster — Guía de Conexión LAN

¡Hola equipo! Mañana es nuestra defensa y este documento es su guía definitiva para conectar sus laptops al Servidor Central (mi máquina).
Nuestro sistema distribuido (Storage Cluster) utiliza Sockets TCP puros bidireccionales, así que la red debe estar bien configurada. 

¡Vamos a romperla en la presentación! 💪

---

## 📌 1. Requisitos Previos

Antes de empezar, necesitamos tener Python instalado en nuestras computadoras y las dependencias necesarias para que el cliente pueda leer las particiones físicas de sus discos reales.

Abre tu terminal (PowerShell o CMD) en la carpeta `client` y ejecuta:
```bash
# Instalamos la librería que mapea el disco duro
pip install psutil
```
*(Nota: El script ya usa la librería nativa `socket` y `json` así que no requieren instalación adicional).*

---

## 🌐 2. Configuración de Red (Paso Crítico)

Para que podamos comunicarnos por la red LAN de la universidad, los clientes no pueden usar `localhost`. Deben apuntar a mi IP real (la IP del Servidor Central).

### A. Para el Servidor (Mi Computadora)
Yo (el servidor) sacaré mi IPv4 actual ejecutando este comando en PowerShell:
```bash
ipconfig
```
Buscaré el valor que dice **"Dirección IPv4"** (ejemplo: `192.168.1.100`) y se los pasaré por el grupo de WhatsApp o al momento de la defensa.

### B. Para los Clientes (Sus Computadoras)
A diferencia de proyectos comunes, **no necesitan editar el código de `client.py`**. El código está diseñado para recibir la IP de forma dinámica en la consola. Solo necesitan usar la bandera `--host [MI_IP]` (ver sección 3).

> **⚠️ IMPORTANTE: FIREWALL DE WINDOWS**
> Para que sus computadoras y la mía se puedan hablar, mi Windows defender podría bloquear las peticiones de entrada. Yo me aseguraré de correr este comando como **Administrador** para abrir el flujo de datos:
> ```bash
> netsh advfirewall firewall add rule name="StorageCluster" dir=in action=allow protocol=TCP localport=5000,3001
> ```
> *Ustedes (clientes) no necesitan abrir puertos, Python se encarga de la salida.*

---

## ▶️ 3. Ejecución como Nuevo Nodo

Para conectarse, abran su terminal en la carpeta `client` y ejecuten el script. Deben asignarse una regional única (del `regional-1` al `regional-9`).

**Comando a ejecutar:**
```bash
python client.py --id regional-3 --host IP_DEL_SERVIDOR
```

Por ejemplo, si te toca Santa Cruz y mi IP es `192.168.1.100`:
```bash
python client.py --id regional-3 --host 192.168.1.100
```

* El servidor central los detectará, y el Dashboard React en mi computadora registrará su "Adición Automática" poniéndoles el estado en verde **"Activo"**.
* **¡Atención!** No cierren la terminal. Si lo hacen, el servidor detectará la falla tras 30 segundos y su nodo pasará a rojo **"No Reporta"** en mi pantalla.

---

## 📡 4. Prueba de Bidireccionalidad

Nuestra arquitectura no solo recibe datos, ¡sino que el servidor central también puede mandarnos órdenes remotas por el mismo Socket TCP!

1. Mantén tu terminal de `client.py` abierta.
2. Desde mi Dashboard, enviaré el comando `"Reinicie servicio"` directamente a la regional de alguno de ustedes.
3. Si lo recibes exitosamente, verás un mensaje verde en tu terminal avisando del comando.
4. **Verificación final:** Ve a tu carpeta `client/` y abre el archivo recién creado llamado `archivo.log`.
5. Deberías ver esto dentro del archivo:
   ```text
   [YYYY-MM-DDTHH:MM:SS] Comando del servidor: Reinicie servicio
   ```
   *(Tu script ya le habrá mandado automáticamente un 'ACK' al servidor confirmando la recepción).*

---

## 🛠️ 5. Solución de Problemas

Si al intentar conectarse ven este mensaje en la terminal:
> `[CLIENT] ❌ Error de conexión: [WinError 10061] No se puede establecer una conexión ya que el equipo de destino denegó expresamente dicha conexión (Connection Refused)`

**¿Qué hacemos?**
1. **Verifiquen la IP:** Asegúrense de que están usando mi IPv4 real y no `localhost` ni `127.0.0.1`.
2. **Ping de prueba:** Hagan un `ping [MI_IP]` en su terminal. Si dicen "Tiempo de espera agotado", significa que no estamos en la misma red Wi-Fi/LAN de la universidad.
3. **Firewall:** Recuérdenme desactivar mi Firewall temporalmente o revisar la regla TCP 5000 de Windows Defender.
4. **Servidor Abajo:** Pregúntenme si ya levanté la consola de Node.js (`npm start`), tal vez aún no la he ejecutado.

---

¡Mucho éxito a todos! La arquitectura está sólida y el Dashboard mostrará en tiempo real el poder distributivo de nuestro cluster. 🌐🔥
