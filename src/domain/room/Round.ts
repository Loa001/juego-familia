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

  private _startedAt: number | null = null;
  private _outcome: RoundOutcome | null = null;

  constructor(
    readonly number: number,
    readonly runnerId: string,
    readonly targetMs: number,
  ) {}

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

  stop(now: number, scoring: ScoringStrategy): RoundOutcome {
    if (this.status !== "running" || this._startedAt === null)
      throw new DomainError("BAD_STATE", "El reloj no está corriendo.");
    const timedOut = now - this._startedAt >= this.timeLimitMs;
    const elapsedMs = timedOut ? this.timeLimitMs : Math.max(0, now - this._startedAt);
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
