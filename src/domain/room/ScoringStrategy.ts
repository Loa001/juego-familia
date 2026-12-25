/** Estrategia de puntaje (OCP: se pueden añadir modos sin tocar Room). */
export interface ScoringStrategy {
  score(targetMs: number, elapsedMs: number): number;
}

/** 1000 puntos por clavarlo; cada 2 ms de error restan 1. Bonus por precisión extrema. */
export class AccuracyScoring implements ScoringStrategy {
  static readonly PERFECT_MS = 30;

  score(targetMs: number, elapsedMs: number): number {
    const error = Math.abs(elapsedMs - targetMs);
    const base = Math.max(0, Math.round(1000 - error / 2));
    return error <= AccuracyScoring.PERFECT_MS ? base + 250 : base;
  }
}
