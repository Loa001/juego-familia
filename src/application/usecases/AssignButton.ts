import type { RoomRepository } from "../../domain/room/RoomRepository.js";
import type { RoomEvents } from "../ports/Ports.js";
import { requireRoom } from "../support.js";

/** El anfitrión elige qué celular tiene el botón (o lo devuelve a "cada quien el suyo"). */
export class AssignButton {
  constructor(
    private readonly rooms: RoomRepository,
    private readonly events: RoomEvents,
  ) {}

  execute(input: { code: string; playerId: string; buttonPlayerId: string | null }): void {
    const room = requireRoom(this.rooms, input.code);
    room.assignButton(input.playerId, input.buttonPlayerId);
    this.rooms.save(room);
    this.events.roomChanged(room.code);
  }
}
