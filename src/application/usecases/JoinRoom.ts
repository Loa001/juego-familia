import { Player } from "../../domain/room/Player.js";
import { PlayerName } from "../../domain/room/PlayerName.js";
import type { RoomRepository } from "../../domain/room/RoomRepository.js";
import type { IdGenerator, RoomEvents } from "../ports/Ports.js";
import { requireRoom } from "../support.js";
import type { Session } from "./CreateRoom.js";

export interface JoinInput {
  code: string;
  name: string;
  /** Si vienen, se intenta reconectar a la sesión anterior. */
  playerId?: string;
  token?: string;
}

export class JoinRoom {
  constructor(
    private readonly rooms: RoomRepository,
    private readonly ids: IdGenerator,
    private readonly events: RoomEvents,
  ) {}

  execute(input: JoinInput): Session {
    const room = requireRoom(this.rooms, input.code);

    if (input.playerId && input.token && room.findPlayer(input.playerId)) {
      const player = room.reconnect(input.playerId, input.token);
      this.rooms.save(room);
      this.events.roomChanged(room.code);
      return { code: room.code.value, playerId: player.id, token: player.token };
    }

    // ¿Salió y vuelve con el mismo nombre (o perdió su sesión)? Recupera su lugar.
    const returning = room.reclaim(PlayerName.from(input.name).value);
    if (returning) {
      this.rooms.save(room);
      this.events.roomChanged(room.code);
      return { code: room.code.value, playerId: returning.id, token: returning.token };
    }

    const player = new Player(this.ids.next(), this.ids.next(), PlayerName.from(input.name));
    room.join(player);
    this.rooms.save(room);
    this.events.roomChanged(room.code);
    return { code: room.code.value, playerId: player.id, token: player.token };
  }
}
