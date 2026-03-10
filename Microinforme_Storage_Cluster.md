# Proyecto: Implementación de un Storage Cluster con Nodo Central de Monitoreo

## 1. Carátula y Título
**Materia:** Sistemas Distribuidos
**Proyecto:** Implementación de un Storage Cluster con Nodo Central de Monitoreo - Sistemas Distribuidos
**Fecha de Entrega:** 10 de Marzo de 2026

## 2. Caracterización del Equipo (20% de la nota)
El equipo de desarrollo está estructurado en torno a dos roles fundamentales para garantizar la concurrencia, persistencia y escalabilidad del Storage Cluster:

*   **Arquitecto de Software:** Responsable del diseño y programación a bajo nivel de la red. Encargado de la implementación de Sockets TCP/IP, garantizando una comunicación bidireccional estable. Gestiona la concurrencia mediante el uso eficiente de hilos (threads) para soportar la conexión simultánea de los 9 nodos regionales sin bloqueos (deadlocks).
*   **Gestor de Proyectos:** Responsable de la lógica de negocio, persistencia de datos y coordinación general. Se encarga de diseñar e implementar la integración con la base de datos no relacional (MongoDB), asegurando que las métricas de monitoreo de cada nodo se almacenen de forma íntegra. Define los esquemas de datos y supervisa el estricto cumplimiento de los hitos del proyecto.

## 3. Cronograma (Fechas Críticas)
Considerando las fechas límite, el cronograma de ejecución es el siguiente. **Nota:** El seguimiento detallado de las tareas y la asignación de *tickets* se encuentra gestionado a través de nuestro tablero en **GitHub Projects**:

## 4. Reglamento del Equipo ('Mandamientos')
Para asegurar la estabilidad del sistema distribuido, el equipo se rige por los siguientes 5 mandamientos de desarrollo:

1.  **Garantizarás el manejo de fallos y excepciones:** Toda desconexión abrupta de un nodo o caída de red debe ser neutralizada por bloques `try-catch/except`, evitando bajo cualquier circunstancia que el Servidor Central colapse.
2.  **Sincronizarás rigurosamente los recursos compartidos:** El acceso concurrente a estructuras en memoria o al pool de conexiones se protegerá mediante *Locks* o *Mutex* para prevenir condiciones de carrera (*race conditions*).
3.  **No abusarás del polling innecesario:** La comunicación aprovechará las características nativas y asíncronas de los sockets TCP orientados a conexión, prescindiendo de bucles infinitos de consulta constante (*busy waiting*).
4.  **Mantendrás una separación estricta de responsabilidades:** El código debe ser limpio y modular; la lógica de red (Sockets/Concurrencia) no debe mezclarse en los mismos archivos ni funciones que la lógica de acceso a datos (MongoDB).
5.  **Loguearás todo evento crítico del clúster:** Cada conexión entrante, desconexión, latencia alta o fallo de persistencia deberá quedar registrado en consola con un *timestamp* para facilitar el debugging y la toma de decisiones en vivo.

## 5. Descripción de la Arquitectura
El sistema implementa una arquitectura **Cliente-Servidor bidireccional** altamente concurrente diseñada para redes LAN.
*   **Comunicación (Sockets TCP/IP):** Se utiliza TCP/IP para establecer canales confiables. El nodo central (Servidor) inicializa un `ServerSocket` que escucha el puerto definido. Por cada conexión de un nuevo nodo regional, el servidor levanta un hilo (`thread`) independiente, garantizando la atención bidireccional y simultánea de múltiples nodos en paralelo.
*   **Persistencia (MongoDB):** La capa de almacenamiento emplea MongoDB, una base de datos NoSQL documental ideal para ingestar grandes volúmenes de telemetría y métricas formato JSON en tiempo real sin los cuellos de botella de los esquemas relacionales rígidos.

## 6. Guía de Instalación (README para el Docente)

### A. Pre-requisitos y Arranque del Servidor
1.  **Base de Datos:** Verifique que el servicio de MongoDB esté activo de manera local (puerto por defecto `27017`) o, en su defecto, ingrese al backend e introduzca la URI de MongoDB Atlas (Cloud) proporcionada en el archivo `.env`.
2.  **Servidor Central (Backend):**
    *   Abra una terminal y navegue a la carpeta del servidor: `cd server`
    *   Ejecute el motor principal de sockets y la API. Por ejemplo: `npm install` seguido de `npm run dev` (o `python main.py` si el core estuviera en Python).
    *   El servidor indicará por consola que está "Escuchando en el puerto TCP XXXX" y "Conectado exitosamente a MongoDB".

### B. Conexión de los 9 Nodos Regionales (LAN)
Para simular el Storage Cluster con los 9 departamentos (La Paz, Oruro, Potosí, Cochabamba, Chuquisaca, Tarija, Pando, Beni, Santa Cruz):
1.  Averigüe la dirección IP IPv4 del equipo donde se levantó el Servidor Central escribiendo `ipconfig` en la terminal (Windows) u obteniendo la dirección de la red WiFi/Ethernet (ej. `192.168.223.194`).
2.  En los equipos de los nodos (clientes), abra el archivo principal del cliente (`client/client.py`).
3.  Ubique la variable de configuración de red y sustituya `localhost` u `127.0.0.1` por la IP local del servidor:
    `HOST = "192.168.223.194"`
4.  Ejecute el entorno cliente asegurándose de establecer el identificador o nombre del departamento correspondiente.
5.  El Servidor Central registrará la llegada de cada nodo indicando: `[NUEVO NODO CONECTADO] -> La Paz (192.168.223.X)`.

### C. Visualización de Estadísticas Individuales
1.  Abra la aplicación web Frontend (nodo de visualización) cargando `index.html` en su navegador o accediendo mediante `http://localhost:5173` o el puerto asignado por el entorno de desarrollo.
2.  En el *Dashboard Central*, se observará el mapa o tarjetas representando a los 9 departamentos de Bolivia conectados en tiempo real.
3.  Para ver las métricas en crudo (uso de disco, CPU asignado al storage y estado), **haga clic encima del panel del departamento específico**.
4.  Se abrirá una vista detallada (Modal o Panel Lateral) que realiza una consulta histórica a MongoDB mostrando las estadísticas puntuales del nodo seleccionado.
