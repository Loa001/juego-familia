import type { Room } from "../../domain/room/Room.js";
import type { RoomCode } from "../../domain/room/RoomCode.js";
import type { RoomRepository } from "../../domain/room/RoomRepository.js";

export class InMemoryRoomRepository implements RoomRepository {
  private readonly rooms = new Map<string, Room>();

  save(room: Room): void {
    this.rooms.set(room.code.value, room);
  }
  findByCode(code: RoomCode): Room | undefined {
    return this.rooms.get(code.value);
  }
  delete(code: RoomCode): void {
    this.rooms.delete(code.value);
  }
}
