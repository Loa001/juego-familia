import { DomainError } from "../shared/DomainError.js";

export class PlayerName {
  static readonly MAX = 14;

  private constructor(readonly value: string) {}

  static from(raw: string): PlayerName {
    const value = String(raw ?? "").replace(/\s+/g, " ").trim();
    if (value.length === 0) throw new DomainError("INVALID_NAME", "Escribe tu nombre.");
    if (value.length > PlayerName.MAX)
      throw new DomainError("INVALID_NAME", `Máximo ${PlayerName.MAX} caracteres.`);
    return new PlayerName(value);
  }
}
