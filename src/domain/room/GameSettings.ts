import { DomainError } from "../shared/DomainError.js";

/** Reglas configurables de una partida. Inmutable. */
export class GameSettings {
  private constructor(
    readonly turnsPerPlayer: number,
    readonly minTargetSeconds: number,
    readonly maxTargetSeconds: number,
    readonly decimalTargets: boolean,
  ) {}

  static readonly DEFAULT = new GameSettings(2, 3, 10, false);

  /** Copia con solo los campos indicados cambiados (el resto se conserva y se vuelve a validar). */
  with(patch: Partial<{
    turnsPerPlayer: number;
    minTargetSeconds: number;
    maxTargetSeconds: number;
    decimalTargets: boolean;
  }>): GameSettings {
    return GameSettings.create(
      patch.turnsPerPlayer ?? this.turnsPerPlayer,
      patch.minTargetSeconds ?? this.minTargetSeconds,
      patch.maxTargetSeconds ?? this.maxTargetSeconds,
      patch.decimalTargets ?? this.decimalTargets,
    );
  }

  static create(
    turnsPerPlayer: number,
    minTargetSeconds: number,
    maxTargetSeconds: number,
    decimalTargets = false,
  ) {
    const tenths = [minTargetSeconds, maxTargetSeconds].every(
      (n) => Number.isFinite(n) && Math.abs(n * 10 - Math.round(n * 10)) < 1e-9,
    );
    if (!Number.isInteger(turnsPerPlayer) || !tenths)
      throw new DomainError("INVALID_SETTINGS", "Valores inválidos.");
    if (turnsPerPlayer < 1 || turnsPerPlayer > 5)
      throw new DomainError("INVALID_SETTINGS", "Los turnos por jugador van de 1 a 5.");
    if (minTargetSeconds < 0.1 || maxTargetSeconds > 30 || minTargetSeconds > maxTargetSeconds)
      throw new DomainError("INVALID_SETTINGS", "El rango de segundos va de 0.1 a 30.");
    return new GameSettings(turnsPerPlayer, minTargetSeconds, maxTargetSeconds, decimalTargets === true);
  }
}
