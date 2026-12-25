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
    /** Jugador añadido por el anfitrión sin celular propio: juega usando el celular del botón. */
    readonly local = false,
  ) {}

  addPoints(points: number): void {
    this.points += points;
  }
}
