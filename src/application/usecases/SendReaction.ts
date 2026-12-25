import { DomainError } from "../../domain/shared/DomainError.js";
import type { RoomRepository } from "../../domain/room/RoomRepository.js";
import type { Clock, RoomEvents } from "../ports/Ports.js";
import { requireRoom } from "../support.js";

/** Los espectadores pueden "distraer" al jugador con emojis. */
export class SendReaction {
  static readonly ALLOWED = ["😂", "😱", "🔥", "👀", "🐢", "⚡", "🤡", "👏"];
  static readonly COOLDOWN_MS = 350;
  private readonly lastSent = new Map<string, number>();

  constructor(
    private readonly rooms: RoomRepository,
    private readonly clock: Clock,
    private readonly events: RoomEvents,
  ) {}

  execute(input: { code: string; playerId: string; emoji: string }): void {
    if (!SendReaction.ALLOWED.includes(input.emoji))
      throw new DomainError("INVALID_REACTION", "Reacción no permitida.");
    const room = requireRoom(this.rooms, input.code);
    if (!room.findPlayer(input.playerId)) throw new DomainError("UNKNOWN_PLAYER", "No estás en la sala.");

    const now = this.clock.now();
    const key = `${room.code.value}:${input.playerId}`;
    if (now - (this.lastSent.get(key) ?? 0) < SendReaction.COOLDOWN_MS) return;
    this.lastSent.set(key, now);
    this.events.reactionSent(room.code, input.playerId, input.emoji);
  }
}
