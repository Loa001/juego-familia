import { Room } from "../../domain/room/Room.js";
import type { RoomCode } from "../../domain/room/RoomCode.js";
import type { RoomRepository } from "../../domain/room/RoomRepository.js";
import type { RoomSnapshot } from "../../domain/room/RoomSnapshot.js";
import { InMemoryRoomRepository } from "./InMemoryRoomRepository.js";
import type { SnapshotStore } from "./SnapshotStore.js";

/**
 * Decorador: la partida corre en memoria (rápido, síncrono) y se respalda en la base
 * de datos en segundo plano. Si el servidor se reinicia, las salas se recuperan.
 */
export class WriteBehindRoomRepository implements RoomRepository {
  static readonly FLUSH_DELAY_MS = 400;
  private readonly memory = new InMemoryRoomRepository();
  private readonly dirty = new Map<string, RoomSnapshot>();
  private timer?: NodeJS.Timeout;

  constructor(private readonly store: SnapshotStore) {}

  async hydrate(): Promise<number> {
    const snapshots = await this.store.loadAll();
    for (const snap of snapshots) {
      try {
        this.memory.save(Room.restore(snap));
      } catch (e) {
        console.error(`[db] sala ${snap.code} no se pudo restaurar:`, (e as Error).message);
      }
    }
    return snapshots.length;
  }

  save(room: Room): void {
    this.memory.save(room);
    this.dirty.set(room.code.value, room.toSnapshot());
    this.timer ??= setTimeout(() => void this.flush(), WriteBehindRoomRepository.FLUSH_DELAY_MS);
  }

  findByCode(code: RoomCode): Room | undefined {
    return this.memory.findByCode(code);
  }

  delete(code: RoomCode): void {
    this.memory.delete(code);
    this.dirty.delete(code.value);
    this.store.remove(code.value).catch((e) => console.error("[db] borrar:", e.message));
  }

  /** Escribe lo pendiente; también se llama al apagar el servidor. */
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    const batch = [...this.dirty.values()];
    this.dirty.clear();
    await Promise.all(
      batch.map((snap) =>
        this.store.upsert(snap).catch((e) => console.error(`[db] guardar ${snap.code}:`, e.message)),
      ),
    );
  }
}
