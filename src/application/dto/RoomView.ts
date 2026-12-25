import type { Room } from "../../domain/room/Room.js";
import type { RoundOutcome } from "../../domain/room/Round.js";

export interface RoomView {
  code: string;
  phase: Room["phase"];
  you: string;
  hostId: string;
  serverNow: number;
  settings: { turnsPerPlayer: number; minTargetSeconds: number; maxTargetSeconds: number; decimalTargets: boolean };
  players: { id: string; name: string; points: number; connected: boolean }[];
  round: null | {
    number: number;
    total: number;
    runnerId: string;
    targetMs: number;
    status: "ready" | "running" | "done";
    /** `null` para el jugador: así no puede calcular el tiempo mirando los datos. */
    startedAt: number | null;
    outcome: RoundOutcome | null;
  };
  history: { number: number; runnerId: string; targetMs: number; outcome: RoundOutcome }[];
}

/** Proyecta el aggregate a lo que cada jugador puede ver. */
export function toRoomView(room: Room, viewerId: string, now: number): RoomView {
  const round = room.round;
  return {
    code: room.code.value,
    phase: room.phase,
    you: viewerId,
    hostId: room.hostId,
    serverNow: now,
    settings: {
      turnsPerPlayer: room.settings.turnsPerPlayer,
      minTargetSeconds: room.settings.minTargetSeconds,
      maxTargetSeconds: room.settings.maxTargetSeconds,
      decimalTargets: room.settings.decimalTargets,
    },
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name.value,
      points: p.points,
      connected: p.connected,
    })),
    round: round && {
      number: round.number,
      total: room.totalRounds,
      runnerId: round.runnerId,
      targetMs: round.targetMs,
      status: round.status,
      startedAt: round.runnerId === viewerId && round.status === "running" ? null : round.startedAt,
      outcome: round.outcome,
    },
    history: room.history.map((h) => ({ ...h })),
  };
}
