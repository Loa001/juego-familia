import { useEffect, useRef } from "react";
import type { Game } from "../state/useGame";
import type { BetSide, RoomView } from "../types";
import { seconds, target } from "../util";
import { nameOf } from "./Chrome";

const EMOJIS = ["😂", "😱", "🔥", "👀", "🐢", "⚡", "🤡", "👏"];
const SIDE: Record<BetSide, string> = { short: "🐢 Se queda corto", over: "🔥 Se pasa" };

type Round = NonNullable<RoomView["round"]>;

function Progress({ round }: { round: Round }) {
  return (
    <div className="progress">
      {Array.from({ length: round.total }, (_, i) => (
        <i key={i} className={i + 1 < round.number ? "done" : i + 1 === round.number ? "now" : ""} />
      ))}
    </div>
  );
}

function Target({ ms, label }: { ms: number; label: string }) {
  return (
    <div className="turn">
      <div className="who">{label}</div>
      <div className="target">
        {target(ms)}
        <small>seg</small>
      </div>
    </div>
  );
}

/** Herramientas del anfitrión durante un turno (por si alguien se atasca). */
function HostTools({ view, game }: { view: RoomView; game: Game }) {
  if (view.you !== view.hostId) return null;
  return (
    <div className="hosttools">
      <button className="btn ghost small" onClick={() => confirm("¿Saltar este turno?") && game.skip()}>
        ⏭ Saltar turno
      </button>
    </div>
  );
}

/** Quien tiene el botón (su propio turno, o el celular compartido). */
function TapperTurn({ view: v, round: r, game }: { view: RoomView; round: Round; game: Game }) {
  const running = r.status === "running";
  const own = r.runnerId === v.you;
  const runner = nameOf(v, r.runnerId);
  const hint = running
    ? "🙈 Nadie en este celular ve el reloj. Todos los demás sí…"
    : own
      ? "Cuando pienses que pasaron los segundos, toca otra vez."
      : `${runner} se acerca y toca el botón para empezar, y otra vez para parar.`;

  return (
    <section className="screen">
      <Progress round={r} />
      <Target ms={r.targetMs} label={own ? "¡Es tu turno! Cuenta hasta…" : `Turno de ${runner}. Tiene que contar hasta…`} />
      <div className="tap-zone">
        <div className={`dial ${running ? "run" : ""}`}>
          {/* pointerdown responde al instante: cada milisegundo cuenta */}
          <button
            className={`tap ${running ? "go" : ""}`}
            onPointerDown={(e) => {
              e.preventDefault();
              running ? game.tapStop() : game.tapStart();
            }}
          >
            {running ? "¡YA!" : "EMPEZAR"}
            <small>{running ? "toca cuando creas que llegaste" : "toca y empieza a contar"}</small>
          </button>
        </div>
      </div>
      <p className="hint">{hint}</p>
      <HostTools view={v} game={game} />
    </section>
  );
}

/** Quien juega cuando el botón está en el celular de otro. */
function WalkTurn({ view: v, round: r, game }: { view: RoomView; round: Round; game: Game }) {
  return (
    <section className="screen">
      <Progress round={r} />
      <Target ms={r.targetMs} label="¡Es tu turno! Cuenta hasta…" />
      <div className="card verdict">
        <div className="emoji">🏃</div>
        <div className="title">Ve al botón de {nameOf(v, r.tapperId)}</div>
        <p className="sub">Toca para empezar, cuenta en tu cabeza y toca otra vez. {r.status === "running" && "🙈 ¡Ya está corriendo!"}</p>
      </div>
      <HostTools view={v} game={game} />
    </section>
  );
}

/** Reloj en vivo: se dibuja con refs y requestAnimationFrame, sin re-renderizar React 60 veces por segundo. */
function LiveClock({ round, game }: { round: Round; game: Game }) {
  const clockRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const clock = clockRef.current!;
    const fill = fillRef.current!;
    if (round.status !== "running" || round.startedAt == null) {
      clock.textContent = "—";
      clock.classList.remove("over");
      fill.style.width = "0%";
      return;
    }
    let raf = 0;
    const startedAt = round.startedAt;
    const tick = () => {
      const elapsed = Math.max(0, game.serverNow() - startedAt);
      clock.textContent = seconds(elapsed, 2);
      clock.classList.toggle("over", elapsed > round.targetMs);
      fill.style.width = `${Math.min(100, (elapsed / (round.targetMs * 1.5)) * 100)}%`;
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [round.status, round.startedAt, round.targetMs, game]);

  return (
    <>
      <div className="clock" ref={clockRef} />
      <div className="meter">
        <div className="fill" ref={fillRef} />
        <div className="mark" style={{ left: `${(100 / 1.5).toFixed(2)}%` }} />
      </div>
    </>
  );
}

function BetBox({ view: v, round: r, game }: { view: RoomView; round: Round; game: Game }) {
  const me = v.players.find((p) => p.id === v.you);
  if (!me || me.local) return null;
  if (r.status === "running")
    return r.myBet ? <p className="betline">🎲 Tu apuesta: {SIDE[r.myBet]}</p> : <p className="hint">🎲 Las apuestas ya cerraron</p>;
  return (
    <div className="card stack">
      <p className="sub">🎲 Apuesta antes de que empiece: ¿se pasa o se queda corto? (+{r.betPoints} si aciertas)</p>
      <div className="bets">
        {(["short", "over"] as const).map((s) => (
          <button key={s} className={`choice ${r.myBet === s ? "on" : ""}`} onClick={() => game.bet(s)}>
            {SIDE[s]}
          </button>
        ))}
      </div>
    </div>
  );
}

function SpectatorTurn({ view: v, round: r, game }: { view: RoomView; round: Round; game: Game }) {
  const running = r.status === "running";
  const runner = nameOf(v, r.runnerId);
  return (
    <section className="screen">
      <Progress round={r} />
      <Target ms={r.targetMs} label={`${runner} tiene que parar en…`} />
      <div className="card stack">
        <LiveClock round={r} game={game} />
        <p className="hint">{running ? `${runner} está contando a ciegas 😈` : `Esperando a que ${runner} toque…`}</p>
      </div>
      <BetBox view={v} round={r} game={game} />
      <div>
        <p className="sub" style={{ marginBottom: 8 }}>
          Distráelo 😈
        </p>
        <div className="reactions">
          {EMOJIS.map((e) => (
            <button key={e} onClick={() => game.react(e)}>
              {e}
            </button>
          ))}
        </div>
      </div>
      <HostTools view={v} game={game} />
    </section>
  );
}

export function Turn({ view, game }: { view: RoomView; game: Game }) {
  const round = view.round!;
  if (round.tapperId === view.you) return <TapperTurn view={view} round={round} game={game} />;
  if (round.runnerId === view.you) return <WalkTurn view={view} round={round} game={game} />;
  return <SpectatorTurn view={view} round={round} game={game} />;
}
