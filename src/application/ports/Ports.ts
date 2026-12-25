import type { RoomCode } from "../../domain/room/RoomCode.js";

export interface Clock {
  now(): number;
}

export interface IdGenerator {
  next(): string;
}

export interface RoomCodeGenerator {
  generate(): RoomCode;
}

/** Programa una acción diferida; devuelve la función que la cancela. */
export interface Scheduler {
  after(ms: number, action: () => void): () => void;
}

/** Puerto de salida hacia el mundo exterior (WebSocket, push, logs...). */
export interface RoomEvents {
  roomChanged(code: RoomCode): void;
  reactionSent(code: RoomCode, fromPlayerId: string, emoji: string): void;
}
