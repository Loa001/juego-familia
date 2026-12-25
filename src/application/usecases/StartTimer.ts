import type { RoomRepository } from "../../domain/room/RoomRepository.js";
import type { ScoringStrategy } from "../../domain/room/ScoringStrategy.js";
import type { Clock, RoomEvents } from "../ports/Ports.js";
import { requireRoom } from "../support.js";
import type { TurnTimeouts } from "../TurnTimeouts.js";

export class StartTimer {
  constructor(
    private readonly rooms: RoomRepository,
    private readonly clock: Clock,
    private readonly scoring: ScoringStrategy,
    private readonly timeouts: TurnTimeouts,
    private readonly events: RoomEvents,
  ) {}

  execute(input: { code: string; playerId: string }): void {
    const room = requireRoom(this.rooms, input.code);
    const round = room.startTimer(input.playerId, this.clock.now());
    this.rooms.save(room);

    // Si el jugador nunca vuelve a tocar, se corta el turno solo.
    this.timeouts.schedule(room.code.value, round.timeLimitMs, () => {
      if (room.forceStop(this.clock.now(), this.scoring)) {
        this.rooms.save(room);
        this.events.roomChanged(room.code);
      }
    });
    this.events.roomChanged(room.code);
  }
}
