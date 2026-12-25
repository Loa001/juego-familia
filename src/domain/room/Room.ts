import { DomainError } from "../shared/DomainError.js";
import { GameSettings } from "./GameSettings.js";
import { Round, type BetSide, type RoundOutcome } from "./Round.js";
import type { ScoringStrategy } from "./ScoringStrategy.js";
import type { TargetPolicy } from "./TargetPolicy.js";
import { Player } from "./Player.js";
import { PlayerName } from "./PlayerName.js";
import { RoomCode } from "./RoomCode.js";
import type { RoomSnapshot } from "./RoomSnapshot.js";

export type Phase = "lobby" | "ready" | "running" | "result" | "finished";

export interface RoundRecord {
  number: number;
  runnerId: string;
  targetMs: number;
  outcome: RoundOutcome;
}

/** Aggregate root: toda mutación de la partida pasa por aquí. */
export class Room {
  static readonly MAX_PLAYERS = 12;
  static readonly MIN_PLAYERS_TO_START = 2;
  static readonly BET_POINTS = 150;

  private _phase: Phase = "lobby";
  private _players: Player[] = [];
  private _hostId: string;
  /** Quien creó la sala: si el cargo pasó a otro por una desconexión, lo recupera al volver. */
  private _ownerId: string;
  private _round: Round | null = null;
  private _history: RoundRecord[] = [];
  private _turnOrder: string[] = [];
  private _turnIndex = -1;
  /** Celular que toca el botón en todos los turnos; null = cada quien en el suyo. */
  private _buttonPlayerId: string | null = null;

  private constructor(
    readonly code: RoomCode,
    host: Player,
    private _settings: GameSettings,
  ) {
    this._players.push(host);
    this._hostId = host.id;
    this._ownerId = host.id;
  }

  static create(code: RoomCode, host: Player, settings = GameSettings.DEFAULT): Room {
    return new Room(code, host, settings);
  }

  // ── Persistencia ───────────────────────────────────────────────────────────
  toSnapshot(): RoomSnapshot {
    const s = this._settings;
    return {
      code: this.code.value,
      phase: this._phase,
      hostId: this._hostId,
      ownerId: this._ownerId,
      settings: {
        turnsPerPlayer: s.turnsPerPlayer,
        minTargetSeconds: s.minTargetSeconds,
        maxTargetSeconds: s.maxTargetSeconds,
        decimalTargets: s.decimalTargets,
      },
      players: this._players.map((p) => ({
        id: p.id,
        token: p.token,
        name: p.name.value,
        points: p.points,
        local: p.local,
      })),
      round: this._round && {
        number: this._round.number,
        runnerId: this._round.runnerId,
        tapperId: this._round.tapperId,
        targetMs: this._round.targetMs,
        startedAt: this._round.startedAt,
        outcome: this._round.outcome,
        bets: Object.fromEntries(this._round.bets),
      },
      history: [...this._history],
      turnOrder: [...this._turnOrder],
      turnIndex: this._turnIndex,
      buttonPlayerId: this._buttonPlayerId,
    };
  }

  /** Reconstruye la sala tras un reinicio del servidor: todos arrancan desconectados. */
  static restore(snap: RoomSnapshot): Room {
    const players = snap.players.map((p) => {
      const player = new Player(p.id, p.token, PlayerName.from(p.name), p.local === true);
      player.points = p.points;
      player.connected = player.local; // los jugadores sin celular siempre están "presentes"
      return player;
    });
    const s = snap.settings;
    const room = new Room(
      RoomCode.from(snap.code),
      players[0]!,
      GameSettings.create(s.turnsPerPlayer, s.minTargetSeconds, s.maxTargetSeconds, s.decimalTargets),
    );
    room._players = players;
    room._hostId = snap.hostId;
    room._ownerId = snap.ownerId ?? players[0]!.id;
    room._history = [...snap.history];
    room._turnOrder = [...snap.turnOrder];
    room._turnIndex = snap.turnIndex;
    room._buttonPlayerId = snap.buttonPlayerId ?? null;
    room._phase = snap.phase;
    if (snap.round) {
      // Un reloj que estaba corriendo no se puede reanudar con justicia: vuelve a "listo".
      const wasRunning = snap.round.outcome === null && snap.round.startedAt !== null;
      room._round = Round.restore(
        snap.round.number,
        snap.round.runnerId,
        snap.round.targetMs,
        wasRunning ? null : snap.round.startedAt,
        snap.round.outcome,
        snap.round.tapperId ?? snap.round.runnerId,
        snap.round.bets ?? {},
      );
      if (wasRunning) room._phase = "ready";
    }
    return room;
  }

  // ── Lectura ────────────────────────────────────────────────────────────────
  get phase(): Phase {
    return this._phase;
  }
  get players(): readonly Player[] {
    return this._players;
  }
  get hostId(): string {
    return this._hostId;
  }
  get round(): Round | null {
    return this._round;
  }
  get history(): readonly RoundRecord[] {
    return this._history;
  }
  get settings(): GameSettings {
    return this._settings;
  }
  get buttonPlayerId(): string | null {
    return this._buttonPlayerId;
  }
  /** Quién juega después del turno actual (para avisarlo en el resultado). */
  get nextRunnerId(): string | null {
    for (let i = this._turnIndex + 1; i < this._turnOrder.length; i++)
      if (this.canPlay(this._turnOrder[i]!)) return this._turnOrder[i]!;
    return null;
  }
  get totalRounds(): number {
    return this._turnOrder.length;
  }
  get isEmpty(): boolean {
    return this._players.every((p) => p.local || !p.connected);
  }

  findPlayer(id: string): Player | undefined {
    return this._players.find((p) => p.id === id);
  }

  ranking(): Player[] {
    return [...this._players].sort((a, b) => b.points - a.points);
  }

  // ── Jugadores ──────────────────────────────────────────────────────────────
  join(player: Player): void {
    if (this._players.length >= Room.MAX_PLAYERS)
      throw new DomainError("ROOM_FULL", "La sala está llena.");
    if (this._players.some((p) => p.name.value.toLowerCase() === player.name.value.toLowerCase()))
      throw new DomainError("NAME_TAKEN", "Ya hay alguien con ese nombre en la sala.");
    this._players.push(player);
    if (this._phase !== "lobby" && this._phase !== "finished") {
      for (let i = 0; i < this._settings.turnsPerPlayer; i++) this._turnOrder.push(player.id);
    }
  }

  /** El anfitrión añade a alguien que jugará sin celular propio. */
  addGuest(byId: string, guest: Player): void {
    this.assertHost(byId);
    if (this._phase !== "lobby")
      throw new DomainError("BAD_STATE", "Solo se pueden añadir jugadores en la sala de espera.");
    this.join(guest);
  }

  /** Quita a un jugador sin celular o a uno que ya no está conectado. */
  removeGuest(byId: string, guestId: string): void {
    this.assertHost(byId);
    if (this._phase !== "lobby")
      throw new DomainError("BAD_STATE", "Solo se pueden quitar jugadores en la sala de espera.");
    const target = this.findPlayer(guestId);
    if (!target || target.id === this._hostId || (!target.local && target.connected))
      throw new DomainError("UNKNOWN_PLAYER", "Ese jugador no se puede quitar.");
    if (this._buttonPlayerId === guestId) this._buttonPlayerId = null;
    this._players = this._players.filter((p) => p.id !== guestId);
  }

  /** Celular del botón si está presente (los jugadores sin celular dependen de él). */
  private get buttonHolder(): Player | undefined {
    const holder = this._buttonPlayerId ? this.findPlayer(this._buttonPlayerId) : undefined;
    return holder?.connected && !holder.local ? holder : undefined;
  }

  /** Devuelve al jugador si el token coincide (reconexión tras bloquear el celular, etc.). */
  reconnect(playerId: string, token: string): Player {
    const player = this.findPlayer(playerId);
    if (!player || player.token !== token)
      throw new DomainError("UNKNOWN_PLAYER", "No te encontramos en esta sala.");
    player.connected = true;
    this.restoreOwner(player);
    return player;
  }

  /** Si el creador de la sala vuelve, recupera el cargo de anfitrión. */
  private restoreOwner(player: Player): void {
    if (player.id === this._ownerId) this._hostId = player.id;
  }

  /**
   * Se cayó la conexión de un jugador. Con `permanent` (salió a propósito) en la sala de espera
   * se le quita su lugar; si solo se bloqueó el celular, conserva su lugar y su cargo.
   */
  disconnect(playerId: string, permanent = false): void {
    const player = this.findPlayer(playerId);
    if (!player || player.local) return;
    player.connected = false;
    // En la sala de espera, quien se va a propósito deja de ocupar un lugar.
    if (this._phase === "lobby" && permanent) {
      this._players = this._players.filter((p) => p.id !== playerId);
      if (this._buttonPlayerId === playerId) this._buttonPlayerId = null;
    }

    if (this._hostId === playerId) {
      const next = this._players.find((p) => p.connected && !p.local);
      if (next) this._hostId = next.id;
    }
    const round = this._round;
    if (round && (round.runnerId === playerId || round.tapperId === playerId) && round.status !== "done") {
      this.finishRound(round.skip());
    }
  }

  // ── Partida ────────────────────────────────────────────────────────────────
  /** Aplica solo los campos cambiados sobre las reglas *actuales* (así dos cambios no se pisan). */
  configure(byId: string, patch: Parameters<GameSettings["with"]>[0]): void {
    this.assertHost(byId);
    if (this._phase !== "lobby")
      throw new DomainError("BAD_STATE", "Solo se puede configurar en la sala de espera.");
    this._settings = this._settings.with(patch);
  }

  /** Elige el celular que tendrá el botón (o null para que cada quien use el suyo). */
  assignButton(byId: string, playerId: string | null): void {
    this.assertHost(byId);
    if (this._phase !== "lobby" && this._phase !== "result" && this._phase !== "finished")
      throw new DomainError("BAD_STATE", "No se puede cambiar durante un turno.");
    if (playerId !== null && (!this.findPlayer(playerId) || this.findPlayer(playerId)!.local))
      throw new DomainError("UNKNOWN_PLAYER", "Ese jugador no tiene celular.");
    this._buttonPlayerId = playerId;
  }

  startGame(byId: string, targets: TargetPolicy): void {
    this.assertHost(byId);
    if (this._phase !== "lobby" && this._phase !== "finished")
      throw new DomainError("BAD_STATE", "La partida ya empezó.");
    const connected = this._players.filter((p) => p.connected);
    if (connected.length < Room.MIN_PLAYERS_TO_START)
      throw new DomainError("NOT_ENOUGH_PLAYERS", "Hacen falta al menos 2 jugadores.");

    if (this._players.some((p) => p.local) && !this.buttonHolder)
      throw new DomainError("NEED_BUTTON", "Elige el celular del botón para los jugadores sin celular.");

    this._players.forEach((p) => (p.points = 0));
    this._history = [];
    this._turnOrder = [];
    for (let t = 0; t < this._settings.turnsPerPlayer; t++)
      for (const p of connected) this._turnOrder.push(p.id);
    this._turnIndex = -1;
    this.beginNextRound(targets);
  }

  startTimer(playerId: string, now: number): Round {
    const round = this.assertTapper(playerId);
    round.start(now);
    this._phase = "running";
    return round;
  }

  stopTimer(
    playerId: string,
    now: number,
    scoring: ScoringStrategy,
    clientElapsedMs?: number,
  ): RoundOutcome {
    const round = this.assertTapper(playerId);
    return this.finishRound(round.stop(now, scoring, clientElapsedMs));
  }

  /** Corta el turno cuando el jugador se pasó del límite de tiempo. */
  forceStop(now: number, scoring: ScoringStrategy): RoundOutcome | null {
    const round = this._round;
    if (!round || round.status !== "running") return null;
    return this.finishRound(round.stop(now, scoring));
  }

  /** El anfitrión salta un turno atascado (alguien se durmió, se fue a la cocina…). */
  skipTurn(byId: string): RoundOutcome {
    this.assertHost(byId);
    const round = this._round;
    if (!round || round.status === "done") throw new DomainError("BAD_STATE", "No hay un turno en curso.");
    return this.finishRound(round.skip());
  }

  placeBet(playerId: string, side: BetSide): void {
    const round = this._round;
    if (!round || this._phase !== "ready")
      throw new DomainError("BAD_STATE", "Las apuestas se cierran cuando empieza el reloj.");
    const player = this.findPlayer(playerId);
    if (!player || player.local) throw new DomainError("UNKNOWN_PLAYER", "No puedes apostar.");
    if (playerId === round.runnerId || playerId === round.tapperId)
      throw new DomainError("NOT_ALLOWED", "Quien juega no puede apostar.");
    round.placeBet(playerId, side);
  }

  /** Si alguien vuelve a entrar con su nombre mientras estaba desconectado, recupera su lugar. */
  reclaim(name: string): Player | undefined {
    const found = this._players.find(
      (p) => !p.local && !p.connected && p.name.value.toLowerCase() === name.trim().toLowerCase(),
    );
    if (found) {
      found.connected = true;
      this.restoreOwner(found);
    }
    return found;
  }

  advance(byId: string, targets: TargetPolicy): void {
    this.assertHost(byId);
    if (this._phase !== "result") throw new DomainError("BAD_STATE", "Aún no termina el turno.");
    this.beginNextRound(targets);
  }

  backToLobby(byId: string): void {
    this.assertHost(byId);
    if (this._phase !== "finished")
      throw new DomainError("BAD_STATE", "La partida aún no termina.");
    this._phase = "lobby";
    this._round = null;
  }

  // ── Internos ───────────────────────────────────────────────────────────────
  private beginNextRound(targets: TargetPolicy): void {
    let index = this._turnIndex + 1;
    while (index < this._turnOrder.length && !this.canPlay(this._turnOrder[index]!)) index++;

    if (index >= this._turnOrder.length) {
      this._phase = "finished";
      this._round = null;
      this._turnIndex = this._turnOrder.length;
      return;
    }
    this._turnIndex = index;
    const runnerId = this._turnOrder[index]!;
    // Si el celular del botón se cayó, ese turno se juega en el celular de quien le toca.
    const tapperId = this.buttonHolder?.id ?? runnerId;
    this._round = new Round(
      this._history.length + 1,
      runnerId,
      targets.nextTargetMs(this._settings),
      tapperId,
    );
    this._phase = "ready";
  }

  private canPlay(id: string): boolean {
    const p = this.findPlayer(id);
    return !!p?.connected && (!p.local || !!this.buttonHolder);
  }

  private finishRound(outcome: RoundOutcome): RoundOutcome {
    const round = this._round!;
    this.findPlayer(round.runnerId)?.addPoints(outcome.points);
    for (const id of round.betWinners()) this.findPlayer(id)?.addPoints(Room.BET_POINTS);
    this._history.push({
      number: round.number,
      runnerId: round.runnerId,
      targetMs: round.targetMs,
      outcome,
    });
    this._phase = "result";
    return outcome;
  }

  private assertHost(playerId: string): void {
    if (playerId !== this._hostId)
      throw new DomainError("NOT_HOST", "Solo el anfitrión puede hacer eso.");
  }

  private assertTapper(playerId: string): Round {
    const round = this._round;
    if (!round || round.tapperId !== playerId)
      throw new DomainError("NOT_YOUR_TURN", "No es tu turno.");
    return round;
  }
}
