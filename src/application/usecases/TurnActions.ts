import type { BetSide } from "../../domain/room/Round.js";
import type { RoomRepository } from "../../domain/room/RoomRepository.js";
import type { RoomEvents } from "../ports/Ports.js";
import { requireRoom } from "../support.js";
import type { TurnTimeouts } from "../TurnTimeouts.js";

export class SkipTurn {
  constructor(
    private readonly rooms: RoomRepository,
    private readonly timeouts: TurnTimeouts,
    private readonly events: RoomEvents,
  ) {}

  execute(input: { code: string; playerId: string }): void {
    const room = requireRoom(this.rooms, input.code);
    room.skipTurn(input.playerId);
    this.timeouts.cancel(room.code.value);
    this.rooms.save(room);
    this.events.roomChanged(room.code);
  }
}

export class PlaceBet {
  constructor(
    private readonly rooms: RoomRepository,
    private readonly events: RoomEvents,
  ) {}

  execute(input: { code: string; playerId: string; side: BetSide }): void {
    const room = requireRoom(this.rooms, input.code);
    room.placeBet(input.playerId, input.side);
    this.rooms.save(room);
    this.events.roomChanged(room.code);
  }
}
