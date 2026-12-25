import type { Room } from "./Room.js";
import type { RoomCode } from "./RoomCode.js";

export interface RoomRepository {
  save(room: Room): void;
  findByCode(code: RoomCode): Room | undefined;
  delete(code: RoomCode): void;
}
