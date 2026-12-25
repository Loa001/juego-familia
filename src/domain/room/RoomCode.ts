import { DomainError } from "../shared/DomainError.js";

/** Código de sala de 4 letras, sin caracteres ambiguos (I, L, O). */
export class RoomCode {
  static readonly ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ";
  static readonly LENGTH = 4;

  private constructor(readonly value: string) {}

  static from(raw: string): RoomCode {
    const value = String(raw ?? "").trim().toUpperCase();
    const valid =
      value.length === RoomCode.LENGTH && [...value].every((c) => RoomCode.ALPHABET.includes(c));
    if (!valid) throw new DomainError("INVALID_CODE", "El código debe tener 4 letras.");
    return new RoomCode(value);
  }

  equals(other: RoomCode): boolean {
    return this.value === other.value;
  }

  toString(): string {
    return this.value;
  }
}
