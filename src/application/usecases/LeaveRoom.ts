import type { RoomRepository } from "../../domain/room/RoomRepository.js";
import type { RoomEvents, Scheduler } from "../ports/Ports.js";
import { TurnTimeouts } from "../TurnTimeouts.js";
import { requireRoom } from "../support.js";

/** Se invoca cuando se cae la conexión de un jugador. */
export class LeaveRoom {
  static readonly EMPTY_ROOM_TTL_MS = 10 * 60 * 1000;

  constructor(
    private readonly rooms: RoomRepository,
    private readonly timeouts: TurnTimeouts,
    private readonly scheduler: Scheduler,
    private readonly events: RoomEvents,
  ) {}

  execute(input: { code: string; playerId: string; permanent?: boolean }): void {
    const room = requireRoom(this.rooms, input.code);
    room.disconnect(input.playerId, input.permanent);
    if (room.round?.status !== "running") this.timeouts.cancel(room.code.value);

    if (room.isEmpty) {
      // Si nadie vuelve en un rato, la sala se borra (y si vuelven, sigue viva).
      this.scheduler.after(LeaveRoom.EMPTY_ROOM_TTL_MS, () => {
        if (this.rooms.findByCode(room.code)?.isEmpty) this.rooms.delete(room.code);
      });
      return;
    }
    this.rooms.save(room);
    this.events.roomChanged(room.code);
  }
}
