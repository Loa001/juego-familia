import type { GameSettings } from "../../domain/room/GameSettings.js";
import type { RoomRepository } from "../../domain/room/RoomRepository.js";
import type { RoomEvents } from "../ports/Ports.js";
import { requireRoom } from "../support.js";

export type SettingsPatch = Parameters<GameSettings["with"]>[0];

/** Cambia solo las reglas indicadas; las demás se quedan como estén en el servidor. */
export class ConfigureRoom {
  constructor(
    private readonly rooms: RoomRepository,
    private readonly events: RoomEvents,
  ) {}

  execute(input: { code: string; playerId: string; patch: SettingsPatch }): void {
    const room = requireRoom(this.rooms, input.code);
    room.configure(input.playerId, input.patch);
    this.rooms.save(room);
    this.events.roomChanged(room.code);
  }
}
