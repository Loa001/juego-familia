# ⏱️ Para el Cronómetro — Juego Familia

Juego multijugador en salas. Un jugador recibe un objetivo (ej. **4 segundos**), toca el botón para empezar a contar **sin ver ningún reloj** y vuelve a tocar cuando cree que pasaron los segundos. Todos los demás de la sala **ven el reloj en vivo** (y pueden distraerlo con emojis 😈). Gana quien más se acerque.

## Cómo se juega
1. Alguien **crea una sala** y comparte el código de 4 letras (o el enlace `?sala=ABCD`).
2. Los demás entran con el código. El anfitrión ajusta las reglas y pulsa **Empezar** (mínimo 2 jugadores).
3. Cada turno: el jugador toca → cuenta mentalmente → toca. Puntos = `1000 − error/2` (+250 si el error es ≤ 30 ms).
4. Al final hay podio y ranking.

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
public/               Cliente web (vanilla JS, mobile-first, sin build)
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
npm run dev        # http://localhost:3000
npm test
npm run build && npm start
```
Para jugar con celulares en la misma red, abre `http://<IP-de-tu-PC>:3000`. Desplegable en Render con `render.yaml`.

## Ideas para mejorarlo (hoja de ruta)
- **Compensar latencia**: restar medio RTT (medido con `ping`/`pong`) al inicio y fin para que el wifi lento no penalice. *(Hoy el servidor mide tal cual lo recibe.)*
- **Modo "ciego total"**: los espectadores tampoco ven el reloj hasta que el jugador para (apuestas: cada uno predice si se pasa o se queda corto).
- **Modos de juego**: objetivo con decimales (3.7 s), "cuenta con distracciones" (pantalla con efectos), duelo simultáneo, objetivo elegido por otro jugador.
- **Sonido y háptica**: tic-tac opcional para espectadores, sonido de acierto/fallo.
- **Persistencia**: guardar récords personales y ranking histórico de la familia (Redis/SQLite detrás de `RoomRepository`; ya está la interfaz).
- **Instalable (PWA)** con manifest + service worker, y bloqueo de pantalla (`Wake Lock`) durante el turno.
- **Más reacciones**: stickers personalizados, voces; moderación del anfitrión (expulsar jugadores).
- **Escalar**: varias instancias con Redis pub/sub; hoy el estado vive en memoria de un solo proceso.
