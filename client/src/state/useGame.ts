import { useEffect, useMemo, useRef, useState } from "react";
import { fx } from "../fx";
import { sound } from "../sound";
import type { BetSide, RoomView } from "../types";
import { sessionStore, type Session } from "../util";
import { GameSocket } from "./socket";

export interface ToastMessage {
  id: number;
  text: string;
  error: boolean;
}

export interface Settings {
  turnsPerPlayer: number;
  minTargetSeconds: number;
  maxTargetSeconds: number;
  decimalTargets: boolean;
}

const NAME_KEY = "juego-familia:name";
export const savedName = () => localStorage.getItem(NAME_KEY) ?? "";

/**
 * Todo el estado de la partida y las acciones del jugador.
 * Los componentes solo leen `view` y llaman a `actions`: nada de tocar el DOM a mano.
 */
export function useGame() {
  const [view, setView] = useState<RoomView | null>(null);
  const [online, setOnline] = useState(false);
  // Si hay una sesión guardada, esperamos la respuesta del servidor antes de mostrar la portada.
  const [restoring, setRestoring] = useState(() => !!sessionStore.load()?.playerId);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const socketRef = useRef<GameSocket | null>(null);
  const sessionRef = useRef<Session | null>(sessionStore.load());
  const viewRef = useRef<RoomView | null>(null);
  const offsetRef = useRef(0); // reloj del servidor − reloj local
  const tapStartRef = useRef<number | null>(null); // performance.now() del primer toque

  const showToast = (text: string, error = false) => setToast({ id: Date.now(), text, error });

  // ── Conexión ───────────────────────────────────────────────────────────────
  useEffect(() => {
    const leaveLocally = () => {
      sessionStore.clear();
      sessionRef.current = null;
      viewRef.current = null;
      setView(null);
      setRestoring(false);
      history.replaceState(null, "", "/");
    };

    const celebrate = (v: RoomView) => {
      const o = v.round?.outcome;
      if (!o) return;
      if (o.kind === "played" && o.points >= 900) fx.confetti(o.points >= 1250 ? 60 : 24);
      if (o.kind === "played") (o.points >= 1250 ? sound.perfect : o.points >= 700 ? sound.good : sound.bad)();
      else sound.bad();
      navigator.vibrate?.(o.kind === "played" && o.points >= 900 ? [60, 40, 60] : 80);
    };

    const onState = (next: RoomView) => {
      const prev = viewRef.current;
      offsetRef.current = next.serverNow - Date.now();
      viewRef.current = next;
      setView(next);
      setRestoring(false);
      if (prev && prev.hostId !== next.hostId && next.hostId === next.you) showToast("Ahora eres el anfitrión 👑");
      if (next.phase === "result" && prev?.phase !== "result") celebrate(next);
      if (next.phase === "finished" && prev?.phase !== "finished") {
        fx.confetti(50);
        sound.fanfare();
      }
    };

    const socket = new GameSocket(
      (msg) => {
        switch (msg.type) {
          case "joined": {
            const name = sessionRef.current?.name ?? "";
            sessionRef.current = { code: msg.code, playerId: msg.playerId, token: msg.token, name };
            sessionStore.save(sessionRef.current);
            history.replaceState(null, "", `?sala=${msg.code}`);
            break;
          }
          case "state":
            onState(msg.view);
            break;
          case "reaction":
            fx.emoji(msg.emoji);
            break;
          case "left":
            leaveLocally();
            break;
          case "error":
            if (!viewRef.current) {
              if (["ROOM_NOT_FOUND", "UNKNOWN_PLAYER"].includes(msg.code)) leaveLocally();
              setRestoring(false);
            }
            showToast(msg.message, true);
            break;
        }
      },
      (isOnline) => {
        setOnline(isOnline);
        const s = sessionRef.current;
        // Al (re)conectar volvemos a la sala sin que el jugador haga nada.
        if (isOnline && s?.playerId) socket.send({ type: "join", code: s.code, name: s.name, playerId: s.playerId, token: s.token });
      },
    );
    socketRef.current = socket;
    socket.connect();
    return () => socket.close();
  }, []);

  // Al volver a la app (desbloquear el celular) se reconecta enseguida.
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && socketRef.current?.nudge();
    const unlock = () => sound.unlock();
    document.addEventListener("visibilitychange", onVisible);
    document.addEventListener("pointerdown", unlock, { once: true });
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      document.removeEventListener("pointerdown", unlock);
    };
  }, []);

  // La pantalla no se apaga mientras estás en una sala.
  const inRoom = view !== null;
  useEffect(() => {
    if (!inRoom) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        if (document.visibilityState === "visible" && (!lock || lock.released)) {
          const l = await navigator.wakeLock?.request("screen");
          if (cancelled) void l?.release();
          else lock = l ?? null;
        }
      } catch {
        /* no disponible */
      }
    };
    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release();
    };
  }, [inRoom]);

  // ── Acciones (estables: solo usan refs y setters) ──────────────────────────
  const actions = useMemo(() => {
    const send = (m: object) => socketRef.current?.send(m);
    return {
      create(name: string) {
        localStorage.setItem(NAME_KEY, name);
        sessionRef.current = { code: "", name };
        send({ type: "create", name });
      },
      join(code: string, name: string) {
        localStorage.setItem(NAME_KEY, name);
        // Si volvemos a una sala en la que ya estábamos, reutilizamos el token guardado.
        const saved = sessionStore.load();
        const same = saved && saved.code === code ? saved : null;
        sessionRef.current = { code, name, ...(same && { playerId: same.playerId, token: same.token }) };
        send({ type: "join", code, name, playerId: same?.playerId, token: same?.token });
      },
      /** Solo se envían los campos cambiados: así dos cambios (o dos dispositivos) no se pisan. */
      configure: (patch: Partial<Settings>) => send({ type: "configure", ...patch }),
      setButton: (buttonPlayerId: string | null) => send({ type: "button", buttonPlayerId }),
      addGuest: (name: string) => send({ type: "add-guest", name }),
      removeGuest: (guestId: string) => send({ type: "remove-guest", guestId }),
      start: () => send({ type: "start" }),
      next: () => send({ type: "next" }),
      backToLobby: () => send({ type: "lobby" }),
      skip: () => send({ type: "skip" }),
      bet: (side: BetSide) => send({ type: "bet", side }),
      react: (emoji: string) => send({ type: "react", emoji }),
      leave: () => send({ type: "leave" }),
      /** El celular mide el tiempo entre sus dos toques (sin latencia de red). */
      tapStart() {
        tapStartRef.current = performance.now();
        sound.pip();
        navigator.vibrate?.(25);
        send({ type: "timer-start" });
      },
      tapStop() {
        const elapsedMs = tapStartRef.current == null ? undefined : Math.round(performance.now() - tapStartRef.current);
        tapStartRef.current = null;
        sound.stop();
        navigator.vibrate?.(25);
        send({ type: "timer-stop", elapsedMs });
      },
      /** Hora actual del servidor, para el reloj de los espectadores. */
      serverNow: () => Date.now() + offsetRef.current,
      async share(code: string) {
        const url = `${location.origin}/?sala=${code}`;
        try {
          if (navigator.share) return await navigator.share({ title: "Para el Cronómetro", text: `¡Juega conmigo! Sala ${code}`, url });
          await navigator.clipboard.writeText(url);
          setToast({ id: Date.now(), text: "Enlace copiado 📋", error: false });
        } catch {
          /* el usuario canceló */
        }
      },
      toast: (text: string, error = false) => setToast({ id: Date.now(), text, error }),
    };
  }, []);

  return { view, online, restoring, toast, actions };
}

export type Game = ReturnType<typeof useGame>["actions"];
