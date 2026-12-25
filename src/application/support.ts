import { DomainError } from "../domain/shared/DomainError.js";
import type { Room } from "../domain/room/Room.js";
import { RoomCode } from "../domain/room/RoomCode.js";
import type { RoomRepository } from "../domain/room/RoomRepository.js";

export function requireRoom(rooms: RoomRepository, rawCode: string): Room {
  const room = rooms.findByCode(RoomCode.from(rawCode));
  if (!room) throw new DomainError("ROOM_NOT_FOUND", "Esa sala no existe.");
  return room;
}
