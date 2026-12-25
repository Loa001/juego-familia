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

  static create(
    turnsPerPlayer: number,
    minTargetSeconds: number,
    maxTargetSeconds: number,
    decimalTargets = false,
  ) {
    const halves = [minTargetSeconds, maxTargetSeconds].every(
      (n) => Number.isFinite(n) && Math.abs(n * 2 - Math.round(n * 2)) < 1e-9,
    );
    if (!Number.isInteger(turnsPerPlayer) || !halves)
      throw new DomainError("INVALID_SETTINGS", "Valores inválidos.");
    if (turnsPerPlayer < 1 || turnsPerPlayer > 5)
      throw new DomainError("INVALID_SETTINGS", "Los turnos por jugador van de 1 a 5.");
    if (minTargetSeconds < 0.5 || maxTargetSeconds > 30 || minTargetSeconds > maxTargetSeconds)
      throw new DomainError("INVALID_SETTINGS", "El rango de segundos va de 0.5 a 30.");
    return new GameSettings(turnsPerPlayer, minTargetSeconds, maxTargetSeconds, decimalTargets === true);
  }
}
