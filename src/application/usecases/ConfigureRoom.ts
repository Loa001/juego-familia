import { GameSettings } from "../../domain/room/GameSettings.js";
import type { RoomRepository } from "../../domain/room/RoomRepository.js";
import type { RoomEvents } from "../ports/Ports.js";
import { requireRoom } from "../support.js";

export class ConfigureRoom {
  constructor(
    private readonly rooms: RoomRepository,
    private readonly events: RoomEvents,
  ) {}

  execute(input: {
    code: string;
    playerId: string;
    turnsPerPlayer: number;
    minTargetSeconds: number;
    maxTargetSeconds: number;
  }): void {
    const room = requireRoom(this.rooms, input.code);
    room.configure(
      input.playerId,
      GameSettings.create(input.turnsPerPlayer, input.minTargetSeconds, input.maxTargetSeconds),
    );
    this.rooms.save(room);
    this.events.roomChanged(room.code);
  }
}
