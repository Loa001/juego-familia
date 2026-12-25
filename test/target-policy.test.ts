import { describe, expect, it } from "vitest";
import { GameSettings } from "../src/domain/room/GameSettings.js";
import { RandomTargetPolicy } from "../src/infrastructure/system/SystemAdapters.js";

describe("RandomTargetPolicy", () => {
  it("con decimales genera centésimas dentro del rango (incluso menores a 1 s)", () => {
    const policy = new RandomTargetPolicy();
    const settings = GameSettings.create(1, 0.5, 1, true);
    const seen = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const ms = policy.nextTargetMs(settings);
      expect(ms).toBeGreaterThanOrEqual(500);
      expect(ms).toBeLessThanOrEqual(1000);
      expect(ms % 10).toBe(0);
      seen.add(ms);
    }
    expect([...seen].some((ms) => ms % 100 !== 0)).toBe(true); // p. ej. 810
  });

  it("sin decimales genera segundos enteros", () => {
    const policy = new RandomTargetPolicy();
    const settings = GameSettings.create(1, 2.5, 6.5, false);
    for (let i = 0; i < 100; i++) {
      const ms = policy.nextTargetMs(settings);
      expect(ms % 1000).toBe(0);
      expect(ms).toBeGreaterThanOrEqual(3000);
      expect(ms).toBeLessThanOrEqual(6000);
    }
  });
});
