# ⏱️ Para el Cronómetro — Juego Familia

Juego multijugador en salas. Un jugador recibe un objetivo (ej. **4 segundos**), toca el botón para empezar a contar **sin ver ningún reloj** y vuelve a tocar cuando cree que pasaron los segundos. Todos los demás de la sala **ven el reloj en vivo** (y pueden distraerlo con emojis 😈). Gana quien más se acerque.

## Cómo se juega
1. Alguien **crea una sala** y comparte el código de 4 letras (o el enlace `?sala=ABCD`).
2. Los demás entran con el código. El anfitrión ajusta las reglas y pulsa **Empezar** (mínimo 2 jugadores).
3. Cada turno: el jugador toca → cuenta mentalmente → toca. Puntos = `1000 − error/2` (en ms), igual para cualquier objetivo, así nadie sale perjudicado por que le toque un número corto. +250 si el error es de 30 ms o menos.
4. Al final hay podio y ranking.

### Detalles de juego
- **Apuestas 🎲:** antes de cada turno, los espectadores apuestan si el jugador *se pasa* o *se queda corto*; quien acierta suma +150. Se cierran al arrancar el reloj.
- **Salir:** el botón *Salir* te da de baja. Si eres el anfitrión, el cargo pasa a otra persona. Si vuelves con el mismo código y nombre, recuperas tu lugar y tus puntos.
- **Saltar turno:** el anfitrión puede saltar un turno atascado.
- La pantalla del celular se mantiene encendida durante la partida.

### Dos formas de jugar
- **Cada quien en su celular:** a tu turno tocas el botón en el tuyo.
- **Un celular con el botón:** el anfitrión elige un celular en la sala; ese celular tiene el botón en todos los turnos. Quien juega se acerca, toca para empezar y vuelve a tocar para parar; los puntos van a quien juega. Los demás ven el reloj en vivo.
- **Solo dos celulares:** el anfitrión añade por nombre a quienes no tienen celular (🧍 *sin celular*) y asigna el botón a un segundo celular. Todos juegan acercándose a ese celular; el del anfitrión muestra el reloj en vivo.
- **Centésimas:** con el interruptor activado los objetivos son como 0.81 s o 4.37 s (desde 0.1 s).

## Arquitectura (DDD + SOLID)
```
src/
├─ domain/            Reglas puras, sin dependencias externas
│  └─ room/           Room (aggregate root), Round, Player, RoomCode, PlayerName, GameSettings (VOs)
│                     ScoringStrategy, TargetPolicy, RoomRepository (interfaces)
├─ application/       Casos de uso (uno por clase) + puertos (Clock, Scheduler, RoomEvents…)
│  └─ dto/RoomView    Proyección por jugador (al que corre no se le envía `startedAt`)
├─ infrastructure/    Adaptadores: repositorio en memoria, WebSocket, servidor estático, reloj, azar
└─ main.ts            Composition root: único lugar donde se eligen implementaciones
client/               Cliente web: React + TypeScript + Vite (mobile-first). Se compila a dist/client
test/                 Tests del dominio (vitest)
```
- **S**: cada caso de uso hace una sola cosa; `Room` solo conoce reglas.
- **O**: nuevos modos de puntaje o de elección de objetivo = nueva clase que implementa `ScoringStrategy` / `TargetPolicy`.
- **L/I**: puertos pequeños (`Clock`, `Scheduler`, `IdGenerator`…), cualquier implementación es intercambiable (los tests usan relojes falsos).
- **D**: dominio y aplicación dependen de interfaces; la infraestructura las implementa.

El **servidor es la autoridad del tiempo**: mide inicio y fin con su propio reloj, así que nadie puede hacer trampa manipulando el cliente.

## Ejecutar
```bash
npm install
npm run dev:server   # API + WebSocket en http://localhost:3000
npm run dev:client   # cliente con recarga en caliente en http://localhost:5173 (en otra terminal)
npm test
npm run build && npm start   # producción: compila servidor y cliente, sirve todo en :3000
```
Para jugar con celulares en la misma red, abre `http://<IP-de-tu-PC>:3000` (tras `npm run build`). 
## Desplegar (Render + Neon)
1. En [Neon](https://neon.tech) crea un proyecto y copia la *connection string* (`postgresql://…?sslmode=require`).
2. En Render: **New → Blueprint** (o *Web Service*) apuntando a este repo. Build: `npm install --include=dev && npm run build` (compila servidor y cliente), Start: `npm start`.
3. En *Environment* añade `DATABASE_URL` con la cadena de Neon. Sin ella el juego funciona igual, pero las salas se pierden al reiniciar.

Las salas se guardan en una tabla `rooms` (se crea sola) y las de más de 48 h se limpian al arrancar. No hay cuentas: cada celular recuerda su sesión en `localStorage` y vuelve a su sala.


## Precisión del tiempo
El celular mide el intervalo entre sus dos toques con `performance.now()` (reloj monótono, independiente de la hora del teléfono y de la red). El servidor solo acepta esa medida si difiere ≤ 600 ms de la suya; si no, usa la del servidor. Así el wifi lento no penaliza y un cliente tramposo no puede inventar su tiempo.

## Ideas para mejorarlo (hoja de ruta)
- **Modo "ciego total"**: los espectadores tampoco ven el reloj hasta que el jugador para (apuestas: cada uno predice si se pasa o se queda corto).
- **Modos de juego**: objetivo con decimales (3.7 s), "cuenta con distracciones" (pantalla con efectos), duelo simultáneo, objetivo elegido por otro jugador.
- **Instalable (PWA)** con manifest + service worker, y bloqueo de pantalla (`Wake Lock`) durante el turno.
- **Más reacciones**: stickers personalizados, voces; moderación del anfitrión (expulsar jugadores).
- **Escalar**: varias instancias con Redis pub/sub; hoy el estado vive en memoria de un solo proceso.
