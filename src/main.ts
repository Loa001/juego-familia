import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TurnTimeouts } from "./application/TurnTimeouts.js";
import { AdvanceTurn } from "./application/usecases/AdvanceTurn.js";
import { AssignButton } from "./application/usecases/AssignButton.js";
import { AddGuest, RemoveGuest } from "./application/usecases/ManageGuests.js";
import { PlaceBet, SkipTurn } from "./application/usecases/TurnActions.js";
import { BackToLobby } from "./application/usecases/BackToLobby.js";
import { ConfigureRoom } from "./application/usecases/ConfigureRoom.js";
import { CreateRoom } from "./application/usecases/CreateRoom.js";
import { JoinRoom } from "./application/usecases/JoinRoom.js";
import { LeaveRoom } from "./application/usecases/LeaveRoom.js";
import { SendReaction } from "./application/usecases/SendReaction.js";
import { StartGame } from "./application/usecases/StartGame.js";
import { StartTimer } from "./application/usecases/StartTimer.js";
import { StopTimer } from "./application/usecases/StopTimer.js";
import { RoomCode } from "./domain/room/RoomCode.js";
import { AccuracyScoring } from "./domain/room/ScoringStrategy.js";
import { InMemoryRoomRepository } from "./infrastructure/persistence/InMemoryRoomRepository.js";
import { PostgresSnapshotStore } from "./infrastructure/persistence/PostgresSnapshotStore.js";
import { WriteBehindRoomRepository } from "./infrastructure/persistence/WriteBehindRoomRepository.js";
import type { RoomRepository } from "./domain/room/RoomRepository.js";
import {
  RandomRoomCodeGenerator,
  RandomTargetPolicy,
  SystemClock,
  TimerScheduler,
  UuidGenerator,
} from "./infrastructure/system/SystemAdapters.js";
import { createStaticServer } from "./infrastructure/transport/StaticServer.js";
import { WebSocketGateway } from "./infrastructure/transport/WebSocketGateway.js";

// ── Composition root: único lugar donde se eligen las implementaciones ──────
const here = dirname(fileURLToPath(import.meta.url));
// El cliente React se compila a dist/client (tanto desde src/ en desarrollo como desde dist/ en producción).
const publicDir = join(here, "..", "dist", "client");
const port = Number(process.env.PORT ?? 3000);

// Con DATABASE_URL (Neon) las salas sobreviven a reinicios; sin ella, solo viven en memoria.
let rooms: RoomRepository = new InMemoryRoomRepository();
let persistent: WriteBehindRoomRepository | undefined;
if (process.env.DATABASE_URL) {
  try {
    const store = new PostgresSnapshotStore(process.env.DATABASE_URL);
    await store.init();
    persistent = new WriteBehindRoomRepository(store);
    rooms = persistent;
    console.log(`💾 Base de datos conectada, ${await persistent.hydrate()} sala(s) recuperada(s)`);
  } catch (e) {
    console.error("⚠️ No se pudo usar la base de datos, sigo solo en memoria:", (e as Error).message);
  }
}
const clock = new SystemClock();
const ids = new UuidGenerator();
const scheduler = new TimerScheduler();
const targets = new RandomTargetPolicy();
const scoring = new AccuracyScoring();
const timeouts = new TurnTimeouts(scheduler);

const server = createStaticServer(publicDir);

// El gateway es a la vez quien emite eventos (RoomEvents) y quien ejecuta comandos.
const gatewayRef: { current?: WebSocketGateway } = {};
const events = {
  roomChanged: (code: RoomCode) => gatewayRef.current?.roomChanged(code),
  reactionSent: (code: RoomCode, from: string, emoji: string) =>
    gatewayRef.current?.reactionSent(code, from, emoji),
};

const createRoom = new CreateRoom(rooms, new RandomRoomCodeGenerator(), ids, events);
const joinRoom = new JoinRoom(rooms, ids, events);
const leaveRoom = new LeaveRoom(rooms, timeouts, scheduler, events);
const configure = new ConfigureRoom(rooms, events);
const assignButton = new AssignButton(rooms, events);
const skipTurn = new SkipTurn(rooms, timeouts, events);
const placeBet = new PlaceBet(rooms, events);
const addGuest = new AddGuest(rooms, ids, events);
const removeGuest = new RemoveGuest(rooms, events);
const startGame = new StartGame(rooms, targets, events);
const startTimer = new StartTimer(rooms, clock, scoring, timeouts, events);
const stopTimer = new StopTimer(rooms, clock, scoring, timeouts, events);
const advance = new AdvanceTurn(rooms, targets, events);
const backToLobby = new BackToLobby(rooms, events);
const react = new SendReaction(rooms, clock, events);

gatewayRef.current = new WebSocketGateway(
  {
    createRoom: (i) => createRoom.execute(i),
    joinRoom: (i) => joinRoom.execute(i),
    leaveRoom: (i) => leaveRoom.execute(i),
    configure: (i) => configure.execute(i),
    assignButton: (i) => assignButton.execute(i),
    skipTurn: (i) => skipTurn.execute(i),
    placeBet: (i) => placeBet.execute(i),
    addGuest: (i) => addGuest.execute(i),
    removeGuest: (i) => removeGuest.execute(i),
    startGame: (i) => startGame.execute(i),
    startTimer: (i) => startTimer.execute(i),
    stopTimer: (i) => stopTimer.execute(i),
    advance: (i) => advance.execute(i),
    backToLobby: (i) => backToLobby.execute(i),
    react: (i) => react.execute(i),
  },
  rooms,
  clock,
  (raw) => RoomCode.from(raw),
);
gatewayRef.current.attach(server);

server.listen(port, () => console.log(`🎮 Juego Familia escuchando en http://localhost:${port}`));

// Render envía SIGTERM al redesplegar: guardamos lo pendiente antes de salir.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, async () => {
    await persistent?.flush();
    process.exit(0);
  });
}
