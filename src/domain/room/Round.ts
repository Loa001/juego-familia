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

/** Un turno: un jugador intenta detener el reloj en `targetMs`. */
export class Round {
  static readonly TIME_LIMIT_FACTOR = 3;
  /** Cuánto puede diferir lo medido por el celular de lo medido por el servidor (red). */
  static readonly CLIENT_TOLERANCE_MS = 600;

  private _startedAt: number | null = null;
  private _outcome: RoundOutcome | null = null;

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
  ): Round {
    const round = new Round(number, runnerId, targetMs, tapperId);
    round._startedAt = startedAt;
    round._outcome = outcome;
    return round;
  }

  get startedAt(): number | null {
    return this._startedAt;
  }
  get outcome(): RoundOutcome | null {
    return this._outcome;
  }
  get timeLimitMs(): number {
    return this.targetMs * Round.TIME_LIMIT_FACTOR;
  }
  get status(): RoundStatus {
    if (this._outcome) return "done";
    return this._startedAt === null ? "ready" : "running";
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
