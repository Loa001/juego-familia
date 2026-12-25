import { Player } from "../../domain/room/Player.js";
import { PlayerName } from "../../domain/room/PlayerName.js";
import type { RoomRepository } from "../../domain/room/RoomRepository.js";
import type { IdGenerator, RoomEvents } from "../ports/Ports.js";
import { requireRoom } from "../support.js";

/** Jugadores sin celular: el anfitrión los añade por nombre y juegan en el celular del botón. */
export class AddGuest {
  constructor(
    private readonly rooms: RoomRepository,
    private readonly ids: IdGenerator,
    private readonly events: RoomEvents,
  ) {}

  execute(input: { code: string; playerId: string; name: string }): void {
    const room = requireRoom(this.rooms, input.code);
    room.addGuest(input.playerId, new Player(this.ids.next(), this.ids.next(), PlayerName.from(input.name), true));
    this.rooms.save(room);
    this.events.roomChanged(room.code);
  }
}

export class RemoveGuest {
  constructor(
    private readonly rooms: RoomRepository,
    private readonly events: RoomEvents,
  ) {}

  execute(input: { code: string; playerId: string; guestId: string }): void {
    const room = requireRoom(this.rooms, input.code);
    room.removeGuest(input.playerId, input.guestId);
    this.rooms.save(room);
    this.events.roomChanged(room.code);
  }
}
