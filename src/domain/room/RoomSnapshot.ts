import type { Phase, RoundRecord } from "./Room.js";
import type { RoundOutcome } from "./Round.js";

/** Forma serializable de una sala (para guardarla en una base de datos). */
export interface RoomSnapshot {
  code: string;
  phase: Phase;
  hostId: string;
  ownerId?: string;
  settings: {
    turnsPerPlayer: number;
    minTargetSeconds: number;
    maxTargetSeconds: number;
    decimalTargets: boolean;
  };
  players: { id: string; token: string; name: string; points: number; local?: boolean }[];
  round: null | {
    number: number;
    runnerId: string;
    tapperId?: string;
    targetMs: number;
    startedAt: number | null;
    outcome: RoundOutcome | null;
    bets?: Record<string, "short" | "over">;
  };
  history: RoundRecord[];
  turnOrder: string[];
  turnIndex: number;
  buttonPlayerId?: string | null;
}
