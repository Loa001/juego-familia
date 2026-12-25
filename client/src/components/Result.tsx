import type { Game } from "../state/useGame";
import type { RoomView } from "../types";
import { seconds, target } from "../util";
import { PlayerRow, nameOf } from "./Chrome";

function verdictFor(o: NonNullable<NonNullable<RoomView["round"]>["outcome"]>) {
  if (o.kind === "skipped") return { emoji: "👋", title: "Turno saltado" };
  if (o.kind === "timeout") return { emoji: "😴", title: "¡Te dormiste!" };
  const p = o.points; // 1250+ = bonus de precisión
  if (p >= 1250) return { emoji: "🎯", title: "¡PERFECTO!" };
  if (p >= 900) return { emoji: "🔥", title: "¡Increíble!" };
  if (p >= 700) return { emoji: "😎", title: "¡Muy cerca!" };
  if (p >= 400) return { emoji: "🙂", title: "Nada mal" };
  return { emoji: "🥴", title: "Uy… lejos" };
}

function Ranking({ view }: { view: RoomView }) {
  const ranked = [...view.players].sort((a, b) => b.points - a.points);
  return (
    <div className="card stack">
      <ul className="players">
        {ranked.map((p) => (
          <PlayerRow key={p.id} p={p} view={view} extra={<span className="pts">{p.points}</span>} />
        ))}
      </ul>
    </div>
  );
}

export function Result({ view: v, game }: { view: RoomView; game: Game }) {
  const r = v.round!;
  const o = r.outcome!;
  const isHost = v.you === v.hostId;
  const verdict = verdictFor(o);
  const last = r.number >= r.total;
  const diff = o.elapsedMs == null ? null : o.elapsedMs - r.targetMs;
  const bets = r.bets ?? [];
  const winners = bets.filter((b) => b.correct).map((b) => nameOf(v, b.playerId));

  return (
    <section className="screen">
      <div className="progress">
        {Array.from({ length: r.total }, (_, i) => (
          <i key={i} className={i + 1 < r.number ? "done" : i + 1 === r.number ? "now" : ""} />
        ))}
      </div>
      <div className="verdict">
        <div className="emoji">{verdict.emoji}</div>
        <div className="title">{verdict.title}</div>
        <p className="sub">
          {nameOf(v, r.runnerId)}
          {o.kind === "skipped" ? " se desconectó" : ""}
        </p>
      </div>
      {o.elapsedMs != null && diff != null && (
        <>
          <div className="compare">
            <div className="card">
              <div className="n">{seconds(r.targetMs, 2)}</div>
              <div className="l">objetivo</div>
            </div>
            <div className="card">
              <div className="n">{seconds(o.elapsedMs, 2)}</div>
              <div className="l">contó</div>
            </div>
          </div>
          <div className="delta" style={{ color: o.points >= 900 ? "var(--mint)" : "var(--amber)" }}>
            {diff >= 0 ? "+" : "−"}
            {seconds(Math.abs(diff), 3)} s {diff > 0 ? "(se pasó)" : diff < 0 ? "(se quedó corto)" : ""}
          </div>
        </>
      )}
      <div className="points">+{o.points}</div>
      {bets.length > 0 && (
        <p className="betline">🎲 {winners.length ? `Acertaron: ${winners.join(", ")} (+${r.betPoints})` : "Nadie acertó la apuesta"}</p>
      )}
      <Ranking view={v} />
      {v.nextRunnerId && (
        <p className="sub">
          Sigue: <b>{nameOf(v, v.nextRunnerId)}</b>
        </p>
      )}
      {isHost ? (
        <button className="btn" onClick={game.next}>
          {last ? "Ver resultados 🏆" : "Siguiente turno"}
        </button>
      ) : (
        <p className="sub">Esperando al anfitrión…</p>
      )}
    </section>
  );
}

export function Finished({ view: v, game }: { view: RoomView; game: Game }) {
  const isHost = v.you === v.hostId;
  const ranked = [...v.players].sort((a, b) => b.points - a.points);
  const [first, second, third] = ranked;
  const best = v.history.filter((h) => h.outcome.errorMs != null).sort((a, b) => a.outcome.errorMs! - b.outcome.errorMs!)[0];

  const Slot = ({ p, medal }: { p?: RoomView["players"][number]; medal: string }) =>
    p ? (
      <div className="slot">
        <div className="nm">{p.name}</div>
        <div className="block">{medal}</div>
        <div className="pts" style={{ color: "var(--amber)", fontWeight: 800 }}>
          {p.points}
        </div>
      </div>
    ) : null;

  return (
    <section className="screen">
      <div className="verdict">
        <div className="emoji">🏆</div>
        <div className="title">¡Ganó {first?.name}!</div>
      </div>
      <div className="podium">
        <Slot p={second} medal="🥈" />
        <Slot p={first} medal="🥇" />
        <Slot p={third} medal="🥉" />
      </div>
      {best && (
        <div className="card">
          <p className="sub">
            🎯 Mejor intento: <b>{nameOf(v, best.runnerId)}</b> con solo {seconds(best.outcome.errorMs!, 3)} s de error (objetivo {target(best.targetMs)} s)
          </p>
        </div>
      )}
      <Ranking view={v} />
      {isHost ? (
        <button className="btn" onClick={game.backToLobby}>
          Jugar otra vez
        </button>
      ) : (
        <p className="sub">El anfitrión puede iniciar otra partida.</p>
      )}
    </section>
  );
}
