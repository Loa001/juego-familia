import type { RoomRepository } from "../../domain/room/RoomRepository.js";
import type { ScoringStrategy } from "../../domain/room/ScoringStrategy.js";
import type { Clock, RoomEvents } from "../ports/Ports.js";
import { requireRoom } from "../support.js";
import type { TurnTimeouts } from "../TurnTimeouts.js";

export class StopTimer {
  constructor(
    private readonly rooms: RoomRepository,
    private readonly clock: Clock,
    private readonly scoring: ScoringStrategy,
    private readonly timeouts: TurnTimeouts,
    private readonly events: RoomEvents,
  ) {}

  execute(input: { code: string; playerId: string; clientElapsedMs?: number }): void {
    // Se toma la hora lo antes posible: es lo que decide el resultado.
    const now = this.clock.now();
    const room = requireRoom(this.rooms, input.code);
    room.stopTimer(input.playerId, now, this.scoring, input.clientElapsedMs);
    this.timeouts.cancel(room.code.value);
    this.rooms.save(room);
    this.events.roomChanged(room.code);
  }
}
