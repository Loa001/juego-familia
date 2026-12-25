import { randomInt, randomUUID } from "node:crypto";
import type {
  Clock,
  IdGenerator,
  RoomCodeGenerator,
  Scheduler,
} from "../../application/ports/Ports.js";
import type { GameSettings } from "../../domain/room/GameSettings.js";
import { RoomCode } from "../../domain/room/RoomCode.js";
import type { TargetPolicy } from "../../domain/room/TargetPolicy.js";

export class SystemClock implements Clock {
  now(): number {
    return Date.now();
  }
}

export class UuidGenerator implements IdGenerator {
  next(): string {
    return randomUUID();
  }
}

export class RandomRoomCodeGenerator implements RoomCodeGenerator {
  generate(): RoomCode {
    let raw = "";
    for (let i = 0; i < RoomCode.LENGTH; i++)
      raw += RoomCode.ALPHABET[randomInt(RoomCode.ALPHABET.length)];
    return RoomCode.from(raw);
  }
}

export class TimerScheduler implements Scheduler {
  after(ms: number, action: () => void): () => void {
    const handle = setTimeout(action, ms);
    handle.unref?.();
    return () => clearTimeout(handle);
  }
}

/** Segundos enteros al azar dentro del rango de la sala, evitando repetir el anterior. */
export class RandomTargetPolicy implements TargetPolicy {
  private last = -1;

  nextTargetMs(settings: GameSettings): number {
    const { minTargetSeconds: min, maxTargetSeconds: max } = settings;
    let seconds = randomInt(min, max + 1);
    if (max > min && seconds === this.last) seconds = seconds === max ? min : seconds + 1;
    this.last = seconds;
    return seconds * 1000;
  }
}
