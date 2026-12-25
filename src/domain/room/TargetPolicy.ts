import type { GameSettings } from "./GameSettings.js";

/** Decide cuántos segundos hay que "contar" en cada turno. */
export interface TargetPolicy {
  nextTargetMs(settings: GameSettings): number;
}
