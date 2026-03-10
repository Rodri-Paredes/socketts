# Guía Rápida: Conectar la otra Laptop como un "Departamento"

Si vas a usar otra laptop para simular un departamento (ej. Cochabamba, Santa Cruz, etc.), solo necesitas llevar el código del **Cliente** a esa máquina. No necesitas instalar el Servidor ni la Base de Datos ahí.

Sigue estos 3 pasos:

### Paso 1: Copiar el código del Cliente
En tu otra laptop, crea una carpeta y copia **solo** este archivo de tu proyecto principal:
- `client\client.py`

*(Puedes pasarlo por un pendrive, enviártelo por WhatsApp, Telegram o subirlo a la nube).*

### Paso 2: Instalar Python y la librería necesaria
1. Asegúrate de tener **Python** instalado en la otra laptop (puedes descargarlo de python.org si no lo tiene).
2. Abre la terminal o CMD en esa otra laptop y ejecuta este comando para instalar la única dependencia que usa el cliente para leer el disco duro:
   ```bash
   pip install psutil
   ```

### Paso 3: Ejecutar y Conectar al Servidor
Abre la terminal o CMD en la carpeta donde guardaste `client.py` en tu otra laptop, y ejecuta el siguiente comando. 

**Atención:** Aquí es donde le dices (1) quién es la laptop y (2) a qué IP conectarse.

```bash
python client.py --id "regional-7" --host 192.168.223.194 --port 5000
```

* **`--id "regional-7"`**: Cámbialo por el identificador del departamento que quieras simular en esa laptop. El Dashboard usa estos IDs fijos (ej. `regional-2` es La Paz, `regional-5` es Tarija, `regional-7` es Cochabamba).
* **`--host 192.168.223.194`**: Es la IP de tu laptop actual (la del servidor).
* **`--port 5000`**: Es el puerto TCP por defecto.

---
### ¿Cómo saber si funcionó?
* **En la otra laptop:** Verás en la consola negra mensajes que dicen `[CLIENT] ✅ Conectado al servidor central` y `[CLIENT] 📤 Métricas enviadas — Disco: C:, Capacidad: ...`
* **En tu laptop principal (Servidor):** En el dashboard web que abriste hace un rato, mágicamente aparecerá el nodo "Cochabamba" reportando datos en tiempo real. 

¡Inténtalo y me dices si te sale algún error en la terminal de la otra compu!
