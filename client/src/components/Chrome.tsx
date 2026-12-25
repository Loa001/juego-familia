import { useEffect, useState } from "react";
import { useFx } from "../fx";
import { sound } from "../sound";
import type { RoomView } from "../types";
import { colorFor, initial } from "../util";
import type { Game, ToastMessage } from "../state/useGame";

export function Background() {
  return (
    <div className="bg" aria-hidden="true">
      <i />
      <i />
      <i />
    </div>
  );
}

export function TopBar({ view, online, game }: { view: RoomView; online: boolean; game: Game }) {
  const [muted, setMuted] = useState(sound.isMuted());
  const isHost = view.you === view.hostId;

  const leave = () => {
    const warn = isHost ? "Eres el anfitrión: la sala pasará a otra persona." : "Podrás volver con el mismo código y tu nombre.";
    if (confirm(`¿Salir de la sala?\n${warn}`)) game.leave();
  };

  return (
    <header className="topbar">
      <button className="chip" onClick={() => game.share(view.code)} title="Compartir sala">
        {view.code}
      </button>
      <span className={`conn ${online ? "" : "off"}`}>{online ? "● conectado" : "● reconectando…"}</span>
      <button className="chip mute" title="Sonido" onClick={() => setMuted(sound.toggle())}>
        {muted ? "🔇" : "🔊"}
      </button>
      <button className="chip leave" title="Salir de la sala" onClick={leave}>
        Salir ⏏
      </button>
    </header>
  );
}

export function Toast({ toast }: { toast: ToastMessage | null }) {
  const [shown, setShown] = useState<ToastMessage | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!toast) return;
    setShown(toast);
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <div className={`toast ${visible ? "show" : ""} ${shown?.error ? "err" : ""}`} role="status" aria-live="polite">
      {shown?.text}
    </div>
  );
}

export function FxLayer() {
  const items = useFx();
  return (
    <div className="fx" aria-hidden="true">
      {items.map((i) =>
        i.kind === "emoji" ? (
          <span key={i.id} style={{ left: `${i.left}vw`, bottom: "10vh", ["--r" as string]: `${i.rot}deg` }}>
            {i.char}
          </span>
        ) : (
          <span key={i.id} className="confetti" style={{ left: `${i.left}vw`, animationDelay: `${i.delay}s`, ["--r" as string]: `${i.rot}deg` }}>
            {i.char}
          </span>
        ),
      )}
    </div>
  );
}

export function PlayerRow({ p, view, extra }: { p: RoomView["players"][number]; view: RoomView; extra?: React.ReactNode }) {
  return (
    <li className={`player ${p.id === view.you ? "me" : ""} ${p.connected ? "" : "off"}`}>
      <span className="avatar" style={{ background: colorFor(p.id) }}>
        {initial(p.name)}
      </span>
      <span className="name">{p.name}</span>
      {p.id === view.hostId && <span className="tag">anfitrión</span>}
      {p.local && <span className="tag soft">sin celular</span>}
      {extra}
    </li>
  );
}

export const nameOf = (v: RoomView, id: string) => v.players.find((p) => p.id === id)?.name ?? "?";
