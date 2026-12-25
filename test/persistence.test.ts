import { describe, expect, it } from "vitest";
import { Player } from "../src/domain/room/Player.js";
import { PlayerName } from "../src/domain/room/PlayerName.js";
import { Room } from "../src/domain/room/Room.js";
import { RoomCode } from "../src/domain/room/RoomCode.js";
import type { RoomSnapshot } from "../src/domain/room/RoomSnapshot.js";
import type { SnapshotStore } from "../src/infrastructure/persistence/SnapshotStore.js";
import { WriteBehindRoomRepository } from "../src/infrastructure/persistence/WriteBehindRoomRepository.js";

class FakeStore implements SnapshotStore {
  data = new Map<string, RoomSnapshot>();
  writes = 0;
  async loadAll() { return [...this.data.values()]; }
  async upsert(s: RoomSnapshot) { this.writes++; this.data.set(s.code, JSON.parse(JSON.stringify(s))); }
  async remove(code: string) { this.data.delete(code); }
}

describe("WriteBehindRoomRepository", () => {
  it("agrupa escrituras y recupera salas tras un 'reinicio'", async () => {
    const store = new FakeStore();
    const repo = new WriteBehindRoomRepository(store);
    const room = Room.create(RoomCode.from("ABCD"), new Player("a", "ta", PlayerName.from("Ana")));
    repo.save(room);
    repo.save(room);
    repo.save(room);
    await repo.flush();
    expect(store.writes).toBe(1);

    const reborn = new WriteBehindRoomRepository(store);
    expect(await reborn.hydrate()).toBe(1);
    expect(reborn.findByCode(RoomCode.from("ABCD"))?.players[0]?.name.value).toBe("Ana");
  });
});
