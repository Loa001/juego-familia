import { DomainError } from "../shared/DomainError.js";
import type { ScoringStrategy } from "./ScoringStrategy.js";

export type OutcomeKind = "played" | "timeout" | "skipped";

export interface RoundOutcome {
  kind: OutcomeKind;
  elapsedMs: number | null;
  errorMs: number | null;
  points: number;
}

export type RoundStatus = "ready" | "running" | "done";
export type BetSide = "short" | "over";

/** Un turno: un jugador intenta detener el reloj en `targetMs`. */
export class Round {
  static readonly TIME_LIMIT_FACTOR = 3;
  static readonly MIN_TIME_LIMIT_MS = 3000;
  /** Cuánto puede diferir lo medido por el celular de lo medido por el servidor (red). */
  static readonly CLIENT_TOLERANCE_MS = 600;

  private _startedAt: number | null = null;
  private _outcome: RoundOutcome | null = null;
  private _bets = new Map<string, BetSide>();

  constructor(
    readonly number: number,
    readonly runnerId: string,
    readonly targetMs: number,
    /** Quién toca el botón (puede ser otro celular distinto al de quien suma los puntos). */
    readonly tapperId: string = runnerId,
  ) {}

  static restore(
    number: number,
    runnerId: string,
    targetMs: number,
    startedAt: number | null,
    outcome: RoundOutcome | null,
    tapperId: string = runnerId,
    bets: Record<string, BetSide> = {},
  ): Round {
    const round = new Round(number, runnerId, targetMs, tapperId);
    round._startedAt = startedAt;
    round._outcome = outcome;
    round._bets = new Map(Object.entries(bets));
    return round;
  }

  get startedAt(): number | null {
    return this._startedAt;
  }
  get outcome(): RoundOutcome | null {
    return this._outcome;
  }
  get bets(): ReadonlyMap<string, BetSide> {
    return this._bets;
  }
  get timeLimitMs(): number {
    // Con objetivos muy cortos (0.24 s) se deja al menos un margen razonable.
    return Math.max(this.targetMs * Round.TIME_LIMIT_FACTOR, Round.MIN_TIME_LIMIT_MS);
  }
  get status(): RoundStatus {
    if (this._outcome) return "done";
    return this._startedAt === null ? "ready" : "running";
  }

  /** Las apuestas se cierran en cuanto arranca el reloj (si no, verían el tiempo correr). */
  placeBet(playerId: string, side: BetSide): void {
    if (this.status !== "ready")
      throw new DomainError("BAD_STATE", "Las apuestas se cierran cuando empieza el reloj.");
    if (side !== "short" && side !== "over") throw new DomainError("INVALID_BET", "Apuesta inválida.");
    this._bets.set(playerId, side);
  }

  /** Quiénes acertaron si el turno quedó corto o pasado del objetivo. */
  betWinners(): string[] {
    const elapsed = this._outcome?.elapsedMs;
    if (elapsed == null || elapsed === this.targetMs) return [];
    const winning: BetSide = elapsed > this.targetMs ? "over" : "short";
    return [...this._bets].filter(([, side]) => side === winning).map(([id]) => id);
  }

  start(now: number): void {
    if (this.status !== "ready") throw new DomainError("BAD_STATE", "El reloj ya está en marcha.");
    this._startedAt = now;
  }

  /**
   * `clientElapsedMs`: lo que midió el celular entre sus dos toques (sin latencia de red).
   * Solo se acepta si es coherente con lo que vio el servidor; si no, manda el servidor.
   */
  stop(now: number, scoring: ScoringStrategy, clientElapsedMs?: number): RoundOutcome {
    if (this.status !== "running" || this._startedAt === null)
      throw new DomainError("BAD_STATE", "El reloj no está corriendo.");
    const serverElapsed = Math.max(0, now - this._startedAt);
    const timedOut = serverElapsed >= this.timeLimitMs;
    const trusted =
      typeof clientElapsedMs === "number" &&
      Number.isFinite(clientElapsedMs) &&
      clientElapsedMs >= 0 &&
      Math.abs(clientElapsedMs - serverElapsed) <= Round.CLIENT_TOLERANCE_MS;
    const elapsedMs = timedOut ? this.timeLimitMs : Math.round(trusted ? clientElapsedMs : serverElapsed);
    this._outcome = {
      kind: timedOut ? "timeout" : "played",
      elapsedMs,
      errorMs: Math.abs(elapsedMs - this.targetMs),
      points: timedOut ? 0 : scoring.score(this.targetMs, elapsedMs),
    };
    return this._outcome;
  }

  skip(): RoundOutcome {
    if (this.status === "done") throw new DomainError("BAD_STATE", "El turno ya terminó.");
    this._outcome = { kind: "skipped", elapsedMs: null, errorMs: null, points: 0 };
    return this._outcome;
  }
}
