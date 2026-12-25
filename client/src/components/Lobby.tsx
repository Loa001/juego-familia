import { useState } from "react";
import type { Game, Settings } from "../state/useGame";
import type { RoomView } from "../types";
import { PlayerRow } from "./Chrome";

function Stepper({ label, value, disabled, onStep }: { label: string; value: number; disabled: boolean; onStep: (dir: 1 | -1) => void }) {
  return (
    <div className="row">
      <span>{label}</span>
      <div className="stepper">
        <button disabled={disabled} onClick={() => onStep(-1)} aria-label={`Menos ${label}`}>
          −
        </button>
        <b>{value}</b>
        <button disabled={disabled} onClick={() => onStep(1)} aria-label={`Más ${label}`}>
          +
        </button>
      </div>
    </div>
  );
}

type NumericKey = "turnsPerPlayer" | "minTargetSeconds" | "maxTargetSeconds";

/** Siguiente valor al pulsar − o +. Con centésimas: de 0.1 en 0.1 bajo 1 s y de 0.5 en 0.5 arriba. */
function stepped(settings: Settings, key: NumericKey, dir: 1 | -1): number {
  const current = settings[key];
  if (key === "turnsPerPlayer") return Math.max(1, current + dir);
  if (!settings.decimalTargets) return Math.max(1, Math.round(current) + dir);
  const step = dir < 0 ? (current <= 1 ? 0.1 : 0.5) : current < 1 ? 0.1 : 0.5;
  return Math.max(0.1, Math.round((current + dir * step) * 10) / 10);
}

export function Lobby({ view: v, game }: { view: RoomView; game: Game }) {
  const isHost = v.you === v.hostId;
  const s = v.settings;
  const [guest, setGuest] = useState("");

  const change = (key: NumericKey, dir: 1 | -1) => {
    const next: Settings = { ...s, [key]: stepped(s, key, dir) };
    // Mantener mínimo ≤ máximo moviendo el otro extremo.
    if (next.minTargetSeconds > next.maxTargetSeconds) {
      if (key === "minTargetSeconds") next.maxTargetSeconds = next.minTargetSeconds;
      else next.minTargetSeconds = next.maxTargetSeconds;
    }
    game.configure(next);
  };

  const addGuest = () => {
    const name = guest.trim();
    if (!name) return game.toast("Escribe el nombre del jugador", true);
    game.addGuest(name);
    setGuest(""); // el campo conserva el foco: se pueden añadir varios seguidos
  };

  const enough = v.players.filter((p) => p.connected).length >= 2;
  const needsButton = v.players.some((p) => p.local) && !v.buttonPlayerId;

  return (
    <section className="screen">
      <div className="card codebox">
        <div className="label">Código de la sala</div>
        <div className="code">{v.code}</div>
        <button className="btn ghost" onClick={() => game.share(v.code)}>
          📲 Invitar a la familia
        </button>
      </div>

      <div className="card stack">
        <h2>Jugadores ({v.players.length})</h2>
        <ul className="players">
          {v.players.map((p) => (
            <PlayerRow
              key={p.id}
              p={p}
              view={v}
              extra={
                isHost && p.local ? (
                  <button className="x" aria-label="Quitar" onClick={() => game.removeGuest(p.id)}>
                    ✕
                  </button>
                ) : undefined
              }
            />
          ))}
        </ul>
        {isHost && (
          <>
            <p className="sub" style={{ textAlign: "left" }}>
              ¿Alguien sin celular? Añádelo y jugará en el celular del botón.
            </p>
            <form
              className="guest-form"
              onSubmit={(e) => {
                e.preventDefault();
                addGuest();
              }}
            >
              <input type="text" placeholder="Nombre del jugador" maxLength={14} autoComplete="off" value={guest} onChange={(e) => setGuest(e.target.value)} />
              <button type="submit" className="btn">
                Añadir
              </button>
            </form>
          </>
        )}
      </div>

      <div className="card settings">
        <h2>Reglas</h2>
        <Stepper label="Turnos por jugador" value={s.turnsPerPlayer} disabled={!isHost} onStep={(d) => change("turnsPerPlayer", d)} />
        <Stepper label="Mínimo (segundos)" value={s.minTargetSeconds} disabled={!isHost} onStep={(d) => change("minTargetSeconds", d)} />
        <Stepper label="Máximo (segundos)" value={s.maxTargetSeconds} disabled={!isHost} onStep={(d) => change("maxTargetSeconds", d)} />
        <div className="row">
          <span>Con centésimas (0.81 s, 4.37 s…)</span>
          <button
            className={`switch ${s.decimalTargets ? "on" : ""}`}
            disabled={!isHost}
            aria-pressed={s.decimalTargets}
            onClick={() => game.configure({ ...s, decimalTargets: !s.decimalTargets })}
          >
            <i />
          </button>
        </div>
      </div>

      <div className="card stack">
        <h2>📱 Celular del botón</h2>
        <p className="sub" style={{ textAlign: "left" }}>
          Un solo celular se queda con el botón en todos los turnos: quien juega se acerca y lo toca.
        </p>
        <div className="choices">
          <button className={`choice ${v.buttonPlayerId ? "" : "on"}`} disabled={!isHost} onClick={() => game.setButton(null)}>
            Cada quien en el suyo
          </button>
          {v.players
            .filter((p) => !p.local)
            .map((p) => (
              <button key={p.id} className={`choice ${v.buttonPlayerId === p.id ? "on" : ""}`} disabled={!isHost} onClick={() => game.setButton(p.id)}>
                {p.name}
              </button>
            ))}
        </div>
      </div>

      {isHost ? (
        <button className="btn" disabled={!enough || needsButton} onClick={game.start}>
          {!enough ? "Esperando a más jugadores…" : needsButton ? "Elige el celular del botón ☝️" : "¡Empezar!"}
        </button>
      ) : (
        <p className="sub">Esperando a que el anfitrión empiece…</p>
      )}
    </section>
  );
}
