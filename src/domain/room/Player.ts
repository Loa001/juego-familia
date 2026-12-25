import type { PlayerName } from "./PlayerName.js";

export class Player {
  points = 0;
  connected = true;

  constructor(
    /** Identificador público (lo ven todos). */
    readonly id: string,
    /** Secreto para reconectarse; nunca se envía a otros jugadores. */
    readonly token: string,
    readonly name: PlayerName,
  ) {}

  addPoints(points: number): void {
    this.points += points;
  }
}
