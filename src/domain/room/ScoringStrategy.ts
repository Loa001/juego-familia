/** Estrategia de puntaje (OCP: se pueden añadir modos sin tocar Room). */
export interface ScoringStrategy {
  score(targetMs: number, elapsedMs: number): number;
}

/**
 * Puntaje según qué tan cerca estuviste *para el tamaño del objetivo*:
 * 1000 puntos por clavarlo y 0 cuando el error alcanza la tolerancia (40 % del objetivo,
 * entre 0.25 s y 3 s). Así 0.2 s de error en 0.24 s es un fallo, y en 10 s es excelente.
 * Bonus de +250 si el error es mínimo (≤ 30 ms, o ≤ 1 % del objetivo si es mayor).
 */
export class AccuracyScoring implements ScoringStrategy {
  static readonly TOLERANCE_RATIO = 0.4;
  static readonly MIN_TOLERANCE_MS = 250;
  static readonly MAX_TOLERANCE_MS = 3000;
  static readonly PERFECT_MIN_MS = 30;
  static readonly PERFECT_RATIO = 0.01;

  static toleranceMs(targetMs: number): number {
    const raw = targetMs * AccuracyScoring.TOLERANCE_RATIO;
    return Math.min(AccuracyScoring.MAX_TOLERANCE_MS, Math.max(AccuracyScoring.MIN_TOLERANCE_MS, raw));
  }

  score(targetMs: number, elapsedMs: number): number {
    const error = Math.abs(elapsedMs - targetMs);
    const base = Math.max(0, Math.round(1000 * (1 - error / AccuracyScoring.toleranceMs(targetMs))));
    const perfect = error <= Math.max(AccuracyScoring.PERFECT_MIN_MS, targetMs * AccuracyScoring.PERFECT_RATIO);
    return perfect ? base + 250 : base;
  }
}
