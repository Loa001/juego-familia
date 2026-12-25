import type { Scheduler } from "./ports/Ports.js";

/** Mantiene a lo sumo un temporizador de "te pasaste" por sala. */
export class TurnTimeouts {
  private readonly pending = new Map<string, () => void>();

  constructor(private readonly scheduler: Scheduler) {}

  schedule(roomCode: string, ms: number, action: () => void): void {
    this.cancel(roomCode);
    const cancel = this.scheduler.after(ms, () => {
      this.pending.delete(roomCode);
      action();
    });
    this.pending.set(roomCode, cancel);
  }

  cancel(roomCode: string): void {
    this.pending.get(roomCode)?.();
    this.pending.delete(roomCode);
  }
}
