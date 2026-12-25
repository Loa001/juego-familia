/** Estrategia de puntaje (OCP: se pueden añadir modos sin tocar Room). */
export interface ScoringStrategy {
  score(targetMs: number, elapsedMs: number): number;
}

/**
 * Puntaje por error absoluto, igual para cualquier objetivo (así nadie sale perjudicado
 * por que le toque un número corto): 1000 puntos por clavarlo, 1 menos por cada 2 ms de
 * error, y +250 de bonus si el error es de 30 ms o menos.
 */
export class AccuracyScoring implements ScoringStrategy {
  static readonly PERFECT_MS = 30;

  score(targetMs: number, elapsedMs: number): number {
    const error = Math.abs(elapsedMs - targetMs);
    const base = Math.max(0, Math.round(1000 - error / 2));
    return error <= AccuracyScoring.PERFECT_MS ? base + 250 : base;
  }
}
