import pg from "pg";
import type { RoomSnapshot } from "../../domain/room/RoomSnapshot.js";
import type { SnapshotStore } from "./SnapshotStore.js";

/** Guarda las salas como JSON en Postgres (pensado para Neon). */
export class PostgresSnapshotStore implements SnapshotStore {
  static readonly MAX_AGE_HOURS = 48;
  private readonly pool: pg.Pool;

  constructor(connectionString: string) {
    this.pool = new pg.Pool({ connectionString, max: 3, idleTimeoutMillis: 20_000 });
    // Neon suspende conexiones inactivas: un error en el pool no debe tumbar el servidor.
    this.pool.on("error", (e) => console.error("[pg] conexión caída:", e.message));
  }

  async init(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS rooms (
        code TEXT PRIMARY KEY,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
    await this.pool.query(`DELETE FROM rooms WHERE updated_at < now() - ($1 || ' hours')::interval`, [
      String(PostgresSnapshotStore.MAX_AGE_HOURS),
    ]);
  }

  async loadAll(): Promise<RoomSnapshot[]> {
    const { rows } = await this.pool.query<{ data: RoomSnapshot }>("SELECT data FROM rooms");
    return rows.map((r) => r.data);
  }

  async upsert(snapshot: RoomSnapshot): Promise<void> {
    await this.pool.query(
      `INSERT INTO rooms (code, data, updated_at) VALUES ($1, $2, now())
       ON CONFLICT (code) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
      [snapshot.code, JSON.stringify(snapshot)],
    );
  }

  async remove(code: string): Promise<void> {
    await this.pool.query("DELETE FROM rooms WHERE code = $1", [code]);
  }

  close(): Promise<void> {
    return this.pool.end();
  }
}
