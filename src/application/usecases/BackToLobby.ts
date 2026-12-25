import type { RoomRepository } from "../../domain/room/RoomRepository.js";
import type { RoomEvents } from "../ports/Ports.js";
import { requireRoom } from "../support.js";

export class BackToLobby {
  constructor(
    private readonly rooms: RoomRepository,
    private readonly events: RoomEvents,
  ) {}

  execute(input: { code: string; playerId: string }): void {
    const room = requireRoom(this.rooms, input.code);
    room.backToLobby(input.playerId);
    this.rooms.save(room);
    this.events.roomChanged(room.code);
  }
}
