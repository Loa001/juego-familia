import { Player } from "../../domain/room/Player.js";
import { PlayerName } from "../../domain/room/PlayerName.js";
import { Room } from "../../domain/room/Room.js";
import type { RoomRepository } from "../../domain/room/RoomRepository.js";
import type { IdGenerator, RoomCodeGenerator, RoomEvents } from "../ports/Ports.js";

export interface Session {
  code: string;
  playerId: string;
  token: string;
}

export class CreateRoom {
  constructor(
    private readonly rooms: RoomRepository,
    private readonly codes: RoomCodeGenerator,
    private readonly ids: IdGenerator,
    private readonly events: RoomEvents,
  ) {}

  execute(input: { name: string }): Session {
    const name = PlayerName.from(input.name);
    let code = this.codes.generate();
    for (let i = 0; i < 50 && this.rooms.findByCode(code); i++) code = this.codes.generate();

    const host = new Player(this.ids.next(), this.ids.next(), name);
    this.rooms.save(Room.create(code, host));
    this.events.roomChanged(code);
    return { code: code.value, playerId: host.id, token: host.token };
  }
}
