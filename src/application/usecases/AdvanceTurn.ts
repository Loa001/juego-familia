import type { RoomRepository } from "../../domain/room/RoomRepository.js";
import type { TargetPolicy } from "../../domain/room/TargetPolicy.js";
import type { RoomEvents } from "../ports/Ports.js";
import { requireRoom } from "../support.js";

export class AdvanceTurn {
  constructor(
    private readonly rooms: RoomRepository,
    private readonly targets: TargetPolicy,
    private readonly events: RoomEvents,
  ) {}

  execute(input: { code: string; playerId: string }): void {
    const room = requireRoom(this.rooms, input.code);
    room.advance(input.playerId, this.targets);
    this.rooms.save(room);
    this.events.roomChanged(room.code);
  }
}
