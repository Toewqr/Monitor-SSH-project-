Monitor SSH es una aplicación web desarrollada como proyecto final de la materia Laboratorio de Programación de tercer año de la Licenciatura en Ciencias de la Computación. Consiste en un panel centralizado que permite gestionar conexiones remotas vía SSH a servidores o equipos locales desde el navegador, ofreciendo una vista en tiempo real de parámetros del sistema para su auditoría: especificaciones y uso del hardware (CPU, memoria, disco), parámetros de red (interfaces, conexiones activas, tráfico) y registros de ingreso de usuarios (sesiones, intentos fallidos, último acceso).

El objetivo es doble. Por un lado, técnico: construir una herramienta práctica que integre administración de sistemas, programación concurrente, protocolos de red (SSH, WebSockets) y seguridad web. Por otro, formativo: aplicar en un caso real los conocimientos adquiridos durante la carrera —autenticación, manejo de sesiones, validación de entrada, diseño de APIs— dentro de un entorno Linux, que consideramos el espacio natural para comprender la administración de servidores en profundidad.

El proyecto está pensado para estudiantes, administradores noveles y equipos pequeños que necesitan un punto de entrada simple y visual para auditar servidores sin tener que depender de terminales y comandos manuales.


## ¿Qué es?

**Monitor SSH** es una aplicación web que permite conectarse a un servidor
(remoto o local) vía **SSH** desde el navegador y visualizar en tiempo real
parámetros del sistema para su auditoría:

- **Hardware**: uso de CPU, memoria RAM, disco, carga del sistema
  (`load average`), procesos activos.
- **Red**: interfaces, direcciones IP, conexiones activas, puertos en
  escucha, tráfico entrante/saliente.
- **Accesos**: sesiones activas, últimos inicios de sesión, intentos
  fallidos, historial de conexiones.

La idea es ofrecer un **panel visual centralizado** para administradores
noveles, estudiantes o equipos pequeños que necesitan auditar servidores
Linux sin depender exclusivamente de comandos manuales en terminal.

---

## Motivación

El proyecto surgió con el propósito de trabajar en un **entorno Linux**,
explorando sus herramientas y posibilidades, ya que consideramos que este
sistema operativo es el espacio ideal para comprender en profundidad
aspectos vinculados a la administración de sistemas, la programación
concurrente y el monitoreo de servidores.

Nuestro objetivo principal fue aplicar los conocimientos adquiridos durante
la carrera en un contexto práctico: integración de protocolos de red (SSH,
WebSockets), autenticación y autorización (JWT, roles), validación de
entrada, manejo de sesiones, diseño de APIs y seguridad web.

---

## Características principales

- [x] Autenticación con JWT en cookie `httpOnly` + `SameSite=Strict`.
- [x] Registro e inicio de sesión de usuarios (contraseñas hasheadas con bcrypt).
- [x] Gestión de conexiones SSH (crear, editar, eliminar).
- [x] Monitoreo en tiempo real vía **WebSockets**.
- [x] Visualización de métricas de hardware (CPU, RAM, disco).
- [x] Visualización de parámetros de red (interfaces, conexiones, puertos).
- [x] Registro de accesos y actividad de usuarios.
- [x] Roles de usuario (admin / usuario común).
- [x] Validación de entrada con `express-validator`.
- [x] Protección de rutas con middleware de autenticación y rol.
- [x] Cabeceras de seguridad con `helmet` (CSP incluida).
- [x] Rate limiting en endpoints sensibles (`/login`, `/registro`).
- [ ] *(pendiente / opcional)* Gráficos históricos con almacenamiento de métricas.
- [ ] *(pendiente / opcional)* Alertas por umbral (CPU > 90%, etc.).

---

## Tecnologías

| Capa | Tecnología |
|---|---|
| **Backend** | Node.js + Express |
| **Base de datos** | MongoDB (Mongoose) |
| **Autenticación** | JSON Web Tokens (JWT) + bcrypt |
| **SSH** | `ssh2` (cliente SSH para Node.js) |
| **Tiempo real** | WebSockets |
| **Validación** | `express-validator` |
| **Seguridad** | `helmet` + CSP, `express-rate-limit` |
| **Frontend** | HTML5, CSS3, JavaScript vanilla |
| **Control de versiones** | Git |

## Instalación y ejecución local

### Requisitos

- Node.js ≥ 18
- MongoDB (local o Atlas)
- Un servidor SSH accesible (para probar el monitoreo)

### Pasos

```bash
# 1. Clonar el repositorio
git clone https://github.com/Toewqr/monitor-ssh.git
cd monitor-ssh/node

# 2. Instalar dependencias
npm install

# 3. Configurar variables de entorno
cp .env.example .env
# editar .env con tus valores reales

# 4. Levantar el servidor
npm start