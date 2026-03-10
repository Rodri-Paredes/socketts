# Comandos Completos para Levantar el Storage Cluster

Aquí tienes la lista exacta de comandos que necesitas ejecutar en cada máquina para que todo el clúster funcione.

---

## 💻 1. En LA LAPTOP SERVIDOR (Tu laptop actual)
Esta es la máquina principal encargada de recibir conexiones y mostrar el Dashboard.

### A. Para levantar el Servidor Central (Base de datos y Sockets)
Abre una terminal, entra a la carpeta `server` y ejecuta:
```bash
cd server
npm install 
npm run dev
```
*Si ya están instaladas las dependencias, solo necesitas `npm run dev`.*

### B. Para levantar el Dashboard (Frontend visual)
Abre **otra ventana** de terminal, entra a la carpeta `frontend` y ejecuta:
```bash
cd frontend
npm install
npm run dev -- --host
```
*El parámetro `--host` o simplemente `npx vite --host` es obligatorio para permitir que otras laptops en la red LAN puedan ver la página.*

---

## 💻 2. En LA OTRA LAPTOP (El Cliente / Nodo Regional)
Esta máquina simulará ser un departamento físico (ej. Oruro, La Paz).

### A. Preparación (Solo la primera vez)
Asegúrate de haber copiado el archivo `client.py` a esta laptop. Abre una terminal y verifica que tienes instalada la librería necesaria:
```bash
pip install psutil
```

### B. Conectarse y enviar datos:
Abre la terminal donde guardaste `client.py` y ejecuta estos comandos (dependiendo del departamento que quieras simular en esa máquina). El Dashboard reconoce a los departamentos por sus IDs (`regional-1` a `regional-9`). El servidor en tu red LAN tiene la IP `192.168.223.194` y el puerto `5000`.

**Para simular Cochabamba (regional-7):**
```bash
python client.py --id regional-7 --host 192.168.223.194 --port 5000
```

**Para simular La Paz (regional-2):**
```bash
python client.py --id regional-2 --host 192.168.223.194 --port 5000
```

**Para simular Santa Cruz (regional-3):**
```bash
python client.py --id regional-3 --host 192.168.223.194 --port 5000
```

**Para simular Tarija (regional-5):**
```bash
python client.py --id regional-5 --host 192.168.223.194 --port 5000
```
> **Tip Experto:** Puedes abrir varias terminales distintas en la OTRA laptop, y en cada una correr un comando con un `--id` diferente. ¡Así parecerá que tienes conectadas 3 laptops distintas a la vez y mandarás 3 nodos al Dashboard!

---

### 🌐 ¿Cómo ver el Dashboard desde la otra laptop?
Si quieres que el profesor o tú mismo puedan ver gráficamente el sistema desde la *otra* laptop (además de tu máquina principal), simplemente abre Google Chrome allí y entra a esta dirección exacta:

► **`http://192.168.223.194:5173/`**
