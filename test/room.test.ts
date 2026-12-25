import { describe, expect, it } from "vitest";
import { Player } from "../src/domain/room/Player.js";
import { PlayerName } from "../src/domain/room/PlayerName.js";
import { Room } from "../src/domain/room/Room.js";
import { RoomCode } from "../src/domain/room/RoomCode.js";
import { AccuracyScoring } from "../src/domain/room/ScoringStrategy.js";
import { GameSettings } from "../src/domain/room/GameSettings.js";
import type { TargetPolicy } from "../src/domain/room/TargetPolicy.js";
import { DomainError } from "../src/domain/shared/DomainError.js";

const fixed4s: TargetPolicy = { nextTargetMs: () => 4000 };
const scoring = new AccuracyScoring();
const player = (id: string) => new Player(id, `t-${id}`, PlayerName.from(id));

function newRoom(turns = 1) {
  const room = Room.create(RoomCode.from("ABCD"), player("ana"), GameSettings.create(turns, 3, 10));
  room.join(player("beto"));
  return room;
}

describe("RoomCode", () => {
  it("normaliza y valida", () => {
    expect(RoomCode.from(" abcd ").value).toBe("ABCD");
    expect(() => RoomCode.from("ABC")).toThrow(DomainError);
    expect(() => RoomCode.from("ABCO")).toThrow(DomainError);
  });
});

describe("AccuracyScoring", () => {
  it("premia la precisión", () => {
    expect(scoring.score(4000, 4000)).toBe(1250);
    expect(scoring.score(4000, 4200)).toBe(900);
    expect(scoring.score(4000, 7000)).toBe(0);
  });

  it("no depende del tamaño del objetivo: el mismo error da los mismos puntos", () => {
    expect(scoring.score(240, 440)).toBe(900); // 0.2 s de error en 0.24 s
    expect(scoring.score(4000, 4200)).toBe(900);
    expect(scoring.score(10000, 10200)).toBe(900);
  });
});

describe("Room", () => {
  it("exige 2 jugadores y anfitrión para empezar", () => {
    const solo = Room.create(RoomCode.from("ABCD"), player("ana"));
    expect(() => solo.startGame("ana", fixed4s)).toThrow(/al menos 2/);
    const room = newRoom();
    expect(() => room.startGame("beto", fixed4s)).toThrow(/anfitrión/);
  });

  it("juega un turno completo y suma puntos al jugador", () => {
    const room = newRoom();
    room.startGame("ana", fixed4s);
    expect(room.phase).toBe("ready");
    expect(room.round?.runnerId).toBe("ana");

    expect(() => room.startTimer("beto", 0)).toThrow(/No es tu turno/);
    room.startTimer("ana", 1000);
    expect(room.phase).toBe("running");
    const outcome = room.stopTimer("ana", 5100, scoring);

    expect(outcome).toMatchObject({ kind: "played", elapsedMs: 4100, errorMs: 100 });
    expect(room.findPlayer("ana")?.points).toBe(950);
    expect(room.phase).toBe("result");
  });

  it("rota los turnos y termina la partida", () => {
    const room = newRoom(1);
    room.startGame("ana", fixed4s);
    room.startTimer("ana", 0);
    room.stopTimer("ana", 4000, scoring);
    room.advance("ana", fixed4s);
    expect(room.round?.runnerId).toBe("beto");
    room.startTimer("beto", 0);
    room.stopTimer("beto", 3000, scoring);
    room.advance("ana", fixed4s);
    expect(room.phase).toBe("finished");
    expect(room.ranking()[0]?.id).toBe("ana");
  });

  it("un objetivo de 0.24 s se puede jugar: empezar y parar muy juntos", () => {
    const room = newRoom();
    room.startGame("ana", { nextTargetMs: () => 240 });
    room.startTimer("ana", 0);
    const outcome = room.stopTimer("ana", 250, scoring);
    expect(outcome).toMatchObject({ kind: "played", errorMs: 10 });
    expect(outcome.points).toBeGreaterThan(1000);
  });

  it("corta el turno si se pasa del límite", () => {
    const room = newRoom();
    room.startGame("ana", fixed4s);
    room.startTimer("ana", 0);
    const outcome = room.forceStop(99_000, scoring);
    expect(outcome).toMatchObject({ kind: "timeout", points: 0 });
  });

  it("salta el turno si el jugador se desconecta y traspasa el anfitrión", () => {
    const room = newRoom();
    room.startGame("ana", fixed4s);
    room.disconnect("ana");
    expect(room.round?.outcome?.kind).toBe("skipped");
    expect(room.hostId).toBe("beto");
  });

  it("usa lo medido por el celular si coincide con el servidor, y lo ignora si no", () => {
    const room = newRoom(2);
    room.startGame("ana", fixed4s);
    room.startTimer("ana", 0);
    // El toque final llegó 80 ms tarde por la red, pero el celular midió 4010 ms.
    expect(room.stopTimer("ana", 4080, scoring, 4010)).toMatchObject({ elapsedMs: 4010 });
    room.advance("ana", fixed4s);
    room.startTimer("beto", 0);
    // Un cliente tramposo dice 4000 cuando el servidor vio 1000 ms: se ignora.
    expect(room.stopTimer("beto", 1000, scoring, 4000)).toMatchObject({ elapsedMs: 1000 });
  });

  it("se guarda y se restaura; un reloj en marcha vuelve a 'listo'", () => {
    const room = newRoom();
    room.startGame("ana", fixed4s);
    room.startTimer("ana", 500);
    const copy = Room.restore(JSON.parse(JSON.stringify(room.toSnapshot())));
    expect(copy.phase).toBe("ready");
    expect(copy.round?.startedAt).toBeNull();
    expect(copy.players.map((p) => p.connected)).toEqual([false, false]);
    expect(copy.hostId).toBe("ana");
    expect(copy.reconnect("beto", "t-beto").connected).toBe(true);
  });

  it("con celular del botón, toca ese celular pero los puntos van a quien juega", () => {
    const room = newRoom();
    expect(() => room.assignButton("beto", "ana")).toThrow(/anfitrión/);
    room.assignButton("ana", "beto");
    room.startGame("ana", fixed4s);
    expect(room.round).toMatchObject({ runnerId: "ana", tapperId: "beto" });
    expect(() => room.startTimer("ana", 0)).toThrow(/No es tu turno/);
    room.startTimer("beto", 0);
    room.stopTimer("beto", 4000, scoring);
    expect(room.findPlayer("ana")?.points).toBe(1250);
    expect(room.findPlayer("beto")?.points).toBe(0);
  });

  it("si el celular del botón se cae, el turno se juega en el de quien le toca", () => {
    const room = newRoom(2);
    room.assignButton("ana", "beto");
    room.startGame("ana", fixed4s);
    room.disconnect("beto");
    expect(room.round?.outcome?.kind).toBe("skipped");
  });

  it("no permite repetir nombres", () => {
    const room = newRoom();
    expect(() => room.join(player("Ana"))).toThrow(/mismo nombre|ese nombre/);
  });
});

describe("apuestas, saltar turno y volver", () => {
  const threePlayers = () => {
    const room = newRoom(1);
    room.join(player("caro"));
    return room;
  };

  it("los espectadores apuestan antes de empezar y los que aciertan suman puntos", () => {
    const room = threePlayers();
    room.startGame("ana", fixed4s);
    expect(() => room.placeBet("ana", "over")).toThrow(/Quien juega/);
    room.placeBet("beto", "over");
    room.placeBet("caro", "short");
    room.startTimer("ana", 0);
    expect(() => room.placeBet("beto", "short")).toThrow(/cierran/);
    room.stopTimer("ana", 4500, scoring); // se pasó
    expect(room.round?.betWinners()).toEqual(["beto"]);
    expect(room.findPlayer("beto")?.points).toBe(Room.BET_POINTS);
    expect(room.findPlayer("caro")?.points).toBe(0);
  });

  it("el anfitrión puede saltar un turno atascado", () => {
    const room = newRoom();
    room.startGame("ana", fixed4s);
    expect(() => room.skipTurn("beto")).toThrow(/anfitrión/);
    expect(room.skipTurn("ana").kind).toBe("skipped");
    expect(room.phase).toBe("result");
    expect(room.nextRunnerId).toBe("beto");
  });

  it("quien salió recupera su lugar al entrar con su nombre", () => {
    const room = newRoom();
    room.startGame("ana", fixed4s);
    room.disconnect("beto");
    expect(room.reclaim("BETO")?.id).toBe("beto");
    expect(room.findPlayer("beto")?.connected).toBe(true);
    expect(room.reclaim("beto")).toBeUndefined(); // ya está conectado
  });
});

describe("anfitrión y conexión en la sala de espera", () => {
  it("un celular bloqueado no pierde su lugar y el creador recupera el cargo al volver", () => {
    const room = newRoom();
    room.disconnect("ana"); // se bloqueó el celular
    expect(room.findPlayer("ana")?.connected).toBe(false);
    expect(room.hostId).toBe("beto"); // mientras tanto la sala sigue con anfitrión
    room.reconnect("ana", "t-ana");
    expect(room.hostId).toBe("ana");
    expect(() => room.configure("ana", { turnsPerPlayer: 3 })).not.toThrow();
  });

  it("salir a propósito sí libera el lugar; el anfitrión puede quitar a un desconectado", () => {
    const room = newRoom();
    room.join(player("caro"));
    room.disconnect("caro", true);
    expect(room.findPlayer("caro")).toBeUndefined();
    room.disconnect("beto");
    room.removeGuest("ana", "beto");
    expect(room.findPlayer("beto")).toBeUndefined();
  });
});

describe("configuración por campos", () => {
  it("dos cambios distintos no se pisan aunque lleguen con datos viejos", () => {
    const room = newRoom();
    room.configure("ana", { turnsPerPlayer: 4 }); // dispositivo 1
    room.configure("ana", { maxTargetSeconds: 12 }); // dispositivo 2 (no sabía lo anterior)
    expect(room.settings).toMatchObject({ turnsPerPlayer: 4, minTargetSeconds: 3, maxTargetSeconds: 12 });
  });

  it("valida el resultado completo (mínimo ≤ máximo)", () => {
    const room = newRoom();
    expect(() => room.configure("ana", { minTargetSeconds: 20 })).toThrow(DomainError);
  });
});

describe("jugadores sin celular", () => {
  const guest = (id: string) => new Player(id, `t-${id}`, PlayerName.from(id), true);

  it("juegan en el celular del botón y exigen que haya uno", () => {
    const room = Room.create(RoomCode.from("ABCD"), player("ana"), GameSettings.create(1, 3, 10));
    room.join(player("beto"));
    expect(() => room.addGuest("beto", guest("abuela"))).toThrow(/anfitrión/);
    room.addGuest("ana", guest("abuela"));
    expect(() => room.startGame("ana", fixed4s)).toThrow(/celular del botón/);
    expect(() => room.assignButton("ana", "abuela")).toThrow(DomainError);

    room.assignButton("ana", "beto");
    room.startGame("ana", fixed4s);
    expect(room.players.length).toBe(3);

    // turno de Ana → Beto toca; turno de Beto; turno de la abuela
    room.startTimer("beto", 0);
    room.stopTimer("beto", 4000, scoring);
    room.advance("ana", fixed4s);
    room.startTimer("beto", 0);
    room.stopTimer("beto", 4000, scoring);
    room.advance("ana", fixed4s);
    expect(room.round).toMatchObject({ runnerId: "abuela", tapperId: "beto" });
    room.startTimer("beto", 0);
    room.stopTimer("beto", 3900, scoring);
    expect(room.findPlayer("abuela")?.points).toBeGreaterThan(0);
  });

  it("no cuentan para decidir si la sala está vacía", () => {
    const room = Room.create(RoomCode.from("ABCD"), player("ana"));
    room.addGuest("ana", guest("abuela"));
    room.disconnect("ana");
    expect(room.isEmpty).toBe(true);
  });
});

describe("GameSettings", () => {
  it("acepta décimas desde 0.1 y rechaza otros", () => {
    expect(GameSettings.create(1, 0.2, 2.5, true).minTargetSeconds).toBe(0.2);
    expect(() => GameSettings.create(1, 0.05, 2)).toThrow(DomainError);
    expect(() => GameSettings.create(1, 0, 2)).toThrow(DomainError);
    expect(() => GameSettings.create(1, 3, 2)).toThrow(DomainError);
  });
});
