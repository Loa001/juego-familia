import type { RoomSnapshot } from "../../domain/room/RoomSnapshot.js";

/** Puerto de almacenamiento duradero de salas. */
export interface SnapshotStore {
  loadAll(): Promise<RoomSnapshot[]>;
  upsert(snapshot: RoomSnapshot): Promise<void>;
  remove(code: string): Promise<void>;
}
