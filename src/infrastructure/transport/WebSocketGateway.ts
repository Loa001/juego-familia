import type { Server } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import type { Clock, RoomEvents } from "../../application/ports/Ports.js";
import { toRoomView } from "../../application/dto/RoomView.js";
import type { Session } from "../../application/usecases/CreateRoom.js";
import { DomainError } from "../../domain/shared/DomainError.js";
import type { RoomCode } from "../../domain/room/RoomCode.js";
import type { RoomRepository } from "../../domain/room/RoomRepository.js";

/** Casos de uso que el gateway sabe invocar (inyectados: DIP). */
export interface GameCommands {
  createRoom(input: { name: string }): Session;
  joinRoom(input: { code: string; name: string; playerId?: string; token?: string }): Session;
  leaveRoom(input: { code: string; playerId: string; permanent?: boolean }): void;
  configure(input: {
    code: string;
    playerId: string;
    patch: {
      turnsPerPlayer?: number;
      minTargetSeconds?: number;
      maxTargetSeconds?: number;
      decimalTargets?: boolean;
    };
  }): void;
  assignButton(input: { code: string; playerId: string; buttonPlayerId: string | null }): void;
  addGuest(input: { code: string; playerId: string; name: string }): void;
  removeGuest(input: { code: string; playerId: string; guestId: string }): void;
  skipTurn(input: { code: string; playerId: string }): void;
  placeBet(input: { code: string; playerId: string; side: "short" | "over" }): void;
  startGame(input: { code: string; playerId: string }): void;
  startTimer(input: { code: string; playerId: string }): void;
  stopTimer(input: { code: string; playerId: string; clientElapsedMs?: number }): void;
  advance(input: { code: string; playerId: string }): void;
  backToLobby(input: { code: string; playerId: string }): void;
  react(input: { code: string; playerId: string; emoji: string }): void;
}

interface Connection {
  socket: WebSocket;
  alive: boolean;
  session: Session | null;
}

type Message = Record<string, unknown>;

/** Adaptador de entrada/salida: traduce mensajes JSON <-> casos de uso. */
export class WebSocketGateway implements RoomEvents {
  private readonly connections = new Set<Connection>();
  private heartbeat?: NodeJS.Timeout;

  constructor(
    private readonly commands: GameCommands,
    private readonly rooms: RoomRepository,
    private readonly clock: Clock,
    private readonly roomCodeOf: (raw: string) => RoomCode,
  ) {}

  attach(server: Server): void {
    const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 2048 });
    wss.on("connection", (socket) => this.onConnection(socket));
    this.heartbeat = setInterval(() => this.sweep(), 15_000);
    this.heartbeat.unref();
  }

  // ── RoomEvents (puerto de salida) ──────────────────────────────────────────
  roomChanged(code: RoomCode): void {
    const room = this.rooms.findByCode(code);
    if (!room) return;
    const now = this.clock.now();
    for (const c of this.inRoom(code.value))
      this.send(c.socket, { type: "state", view: toRoomView(room, c.session!.playerId, now) });
  }

  reactionSent(code: RoomCode, fromPlayerId: string, emoji: string): void {
    for (const c of this.inRoom(code.value))
      this.send(c.socket, { type: "reaction", from: fromPlayerId, emoji });
  }

  // ── Conexiones ─────────────────────────────────────────────────────────────
  private onConnection(socket: WebSocket): void {
    const conn: Connection = { socket, alive: true, session: null };
    this.connections.add(conn);
    socket.on("pong", () => (conn.alive = true));
    socket.on("message", (raw) => this.onMessage(conn, raw.toString()));
    socket.on("close", () => this.onClose(conn));
    socket.on("error", () => socket.terminate());
  }

  private onClose(conn: Connection): void {
    this.connections.delete(conn);
    const session = conn.session;
    if (!session) return;
    // Si el jugador ya se reconectó con otro socket, no se le da de baja.
    const stillThere = [...this.connections].some((c) => c.session?.playerId === session.playerId);
    if (stillThere) return;
    try {
      this.commands.leaveRoom({ code: session.code, playerId: session.playerId });
    } catch {
      /* sala ya borrada */
    }
  }

  private sweep(): void {
    for (const conn of this.connections) {
      if (!conn.alive) {
        conn.socket.terminate();
        continue;
      }
      conn.alive = false;
      conn.socket.ping();
    }
  }

  private onMessage(conn: Connection, raw: string): void {
    try {
      const msg = JSON.parse(raw) as Message;
      this.dispatch(conn, msg);
    } catch (error) {
      this.sendError(conn.socket, error);
    }
  }

  private dispatch(conn: Connection, msg: Message): void {
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    const num = (v: unknown) => (typeof v === "number" ? v : NaN);

    switch (msg.type) {
      case "create": {
        this.bind(conn, this.commands.createRoom({ name: str(msg.name) }));
        return;
      }
      case "join": {
        const session = this.commands.joinRoom({
          code: str(msg.code),
          name: str(msg.name),
          playerId: str(msg.playerId) || undefined,
          token: str(msg.token) || undefined,
        });
        this.bind(conn, session);
        return;
      }
      case "ping":
        this.send(conn.socket, { type: "pong", now: this.clock.now() });
        return;
    }

    const session = conn.session;
    if (!session) throw new DomainError("NO_SESSION", "Primero entra a una sala.");
    const ctx = { code: session.code, playerId: session.playerId };

    switch (msg.type) {
      case "configure":
        // Solo viajan los campos que el jugador cambió: nunca se pisan con valores viejos.
        return this.commands.configure({
          ...ctx,
          patch: {
            ...(msg.turnsPerPlayer !== undefined && { turnsPerPlayer: num(msg.turnsPerPlayer) }),
            ...(msg.minTargetSeconds !== undefined && { minTargetSeconds: num(msg.minTargetSeconds) }),
            ...(msg.maxTargetSeconds !== undefined && { maxTargetSeconds: num(msg.maxTargetSeconds) }),
            ...(typeof msg.decimalTargets === "boolean" && { decimalTargets: msg.decimalTargets }),
          },
        });
      case "button":
        return this.commands.assignButton({
          ...ctx,
          buttonPlayerId: typeof msg.buttonPlayerId === "string" ? msg.buttonPlayerId : null,
        });
      case "add-guest":
        return this.commands.addGuest({ ...ctx, name: str(msg.name) });
      case "remove-guest":
        return this.commands.removeGuest({ ...ctx, guestId: str(msg.guestId) });
      case "skip":
        return this.commands.skipTurn(ctx);
      case "bet":
        return this.commands.placeBet({ ...ctx, side: msg.side === "over" ? "over" : "short" });
      case "leave":
        // Salida voluntaria: se da de baja y este socket ya no pertenece a la sala.
        conn.session = null;
        this.commands.leaveRoom({ ...ctx, permanent: true });
        this.send(conn.socket, { type: "left" });
        return;
      case "start":
        return this.commands.startGame(ctx);
      case "timer-start":
        return this.commands.startTimer(ctx);
      case "timer-stop":
        return this.commands.stopTimer({
          ...ctx,
          clientElapsedMs: typeof msg.elapsedMs === "number" ? msg.elapsedMs : undefined,
        });
      case "next":
        return this.commands.advance(ctx);
      case "lobby":
        return this.commands.backToLobby(ctx);
      case "react":
        return this.commands.react({ ...ctx, emoji: str(msg.emoji) });
      default:
        throw new DomainError("UNKNOWN_MESSAGE", "Mensaje desconocido.");
    }
  }

  private bind(conn: Connection, session: Session): void {
    // Un mismo jugador solo mantiene su socket más reciente.
    for (const other of this.connections) {
      if (other !== conn && other.session?.playerId === session.playerId) {
        other.session = null;
        other.socket.close(4000, "replaced");
      }
    }
    conn.session = session;
    this.send(conn.socket, { type: "joined", ...session });
    this.roomChanged(this.roomCodeOf(session.code));
  }

  private inRoom(code: string): Connection[] {
    return [...this.connections].filter((c) => c.session?.code === code);
  }

  private send(socket: WebSocket, payload: unknown): void {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
  }

  private sendError(socket: WebSocket, error: unknown): void {
    if (error instanceof DomainError) {
      this.send(socket, { type: "error", code: error.code, message: error.message });
    } else {
      console.error(error);
      this.send(socket, { type: "error", code: "INTERNAL", message: "Algo salió mal." });
    }
  }
}
