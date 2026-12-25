import { GameSocket } from "./socket.js";
import { esc, seconds, sessionStore } from "./util.js";
import { sound } from "./sound.js";
import * as views from "./views.js";

const $ = (sel) => document.querySelector(sel);
const app = $("#app");

let view = null; // último estado recibido
let session = sessionStore.load();
let clockOffset = 0; // reloj del servidor − reloj local
let rafId = 0;
let lastKey = "";
let pendingJoin = null; // mensaje a reintentar al reconectar
let refocusGuest = false;
let wakeLock = null;
let tapStartedAt = null; // performance.now() del primer toque: mide sin latencia de red

const urlCode = (new URLSearchParams(location.search).get("sala") ?? "").toUpperCase();

// ── Red ──────────────────────────────────────────────────────────────────────
const socket = new GameSocket({
  onStatus(online) {
    const el = $("#conn");
    el.textContent = online ? "● conectado" : "● reconectando…";
    el.classList.toggle("off", !online);
    if (online && session?.playerId) {
      socket.send({ type: "join", code: session.code, name: session.name, playerId: session.playerId, token: session.token });
    }
  },
  onMessage(msg) {
    switch (msg.type) {
      case "joined":
        session = { code: msg.code, playerId: msg.playerId, token: msg.token, name: session?.name ?? pendingJoin?.name ?? "" };
        sessionStore.save(session);
        history.replaceState(null, "", `?sala=${msg.code}`);
        break;
      case "state":
        onState(msg.view);
        break;
      case "left":
        leaveLocally();
        break;
      case "reaction":
        floatEmoji(msg.emoji);
        break;
      case "error":
        if (["ROOM_NOT_FOUND", "UNKNOWN_PLAYER"].includes(msg.code) && session && !view) {
          sessionStore.clear();
          session = null;
          history.replaceState(null, "", "/");
          renderHome();
        }
        toast(msg.message, true);
        break;
    }
  },
});
socket.connect();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  socket.nudge();
  keepAwake();
});

/** Evita que el celular apague la pantalla a mitad de un turno. */
async function keepAwake() {
  try {
    if (!view || (wakeLock && !wakeLock.released)) return;
    wakeLock = await navigator.wakeLock?.request("screen");
  } catch {
    /* no disponible: no pasa nada */
  }
}

function leaveLocally() {
  stopClock();
  wakeLock?.release?.().catch?.(() => {});
  wakeLock = null;
  sessionStore.clear();
  session = null;
  history.replaceState(null, "", "/");
  renderHome();
}

// ── Estado → pantalla ────────────────────────────────────────────────────────
function onState(next) {
  const prev = view;
  clockOffset = next.serverNow - Date.now();
  view = next;

  $("#topbar").hidden = false;
  keepAwake();
  if (prev && prev.hostId !== next.hostId && next.hostId === next.you) toast("Ahora eres el anfitrión 👑");
  $("#roomChip").textContent = next.code;

  // Evita re-renderizar (y reiniciar animaciones) si nada visible cambió.
  const key = JSON.stringify([next.phase, next.round && [next.round.number, next.round.status, next.round.targetMs, next.round.tapperId, next.round.myBet], next.players, next.hostId, next.settings, next.buttonPlayerId]);
  if (key !== lastKey) {
    lastKey = key;
    render();
  }
  if (next.phase === "result" && prev?.phase !== "result") celebrate(next);
  if (next.phase === "finished" && prev?.phase !== "finished") {
    confetti(50);
    sound.fanfare();
  }
  if (next.round?.status === "running" && !isBlind()) startClock();
  else stopClock();
}

const isTapper = () => view?.round?.tapperId === view?.you;
const isRunner = () => view?.round?.runnerId === view?.you;
/** Quien juega y quien toca el botón no ven el reloj: es a ciegas. */
const isBlind = () => isTapper() || isRunner();

function turnScreen() {
  if (isTapper()) return views.runnerTurn(view);
  if (isRunner()) return views.walkTurn(view);
  return views.spectatorTurn(view);
}

function render() {
  if (!view) return renderHome();
  const html = {
    lobby: () => views.lobby(view),
    ready: turnScreen,
    running: turnScreen,
    result: () => views.result(view),
    finished: () => views.finished(view),
  }[view.phase]();
  app.innerHTML = html;
  if (refocusGuest) {
    refocusGuest = false;
    $("#guest")?.focus(); // para añadir varios jugadores seguidos
  }
}

function renderHome() {
  view = null;
  lastKey = "";
  $("#topbar").hidden = true;
  app.innerHTML = views.home({ prefillCode: urlCode, name: session?.name ?? localStorage.getItem("juego-familia:name") ?? "" });
}
renderHome();

// ── Reloj del espectador (se dibuja local con la hora del servidor) ──────────
function startClock() {
  cancelAnimationFrame(rafId);
  const tick = () => {
    const r = view?.round;
    const clock = $("#clock");
    if (!r || r.status !== "running" || r.startedAt == null || !clock) return;
    const elapsed = Math.max(0, Date.now() + clockOffset - r.startedAt);
    clock.textContent = seconds(elapsed, 2);
    clock.classList.toggle("over", elapsed > r.targetMs);
    const scale = r.targetMs * 1.5;
    $("#fill").style.width = `${Math.min(100, (elapsed / scale) * 100)}%`;
    rafId = requestAnimationFrame(tick);
  };
  tick();
}
const stopClock = () => cancelAnimationFrame(rafId);

// ── Acciones ─────────────────────────────────────────────────────────────────
const send = (msg) => socket.send(msg);

function enter(kind) {
  const name = $("#name").value.trim();
  const code = $("#code")?.value.trim().toUpperCase();
  if (!name) return toast("Escribe tu nombre primero 🙂", true);
  localStorage.setItem("juego-familia:name", name);
  pendingJoin = { name };
  session = null; // sesión nueva: no reutilizar token de otra sala
  if (kind === "create") {
    session = { name };
    send({ type: "create", name });
  } else {
    if (code.length !== 4) return toast("El código tiene 4 letras", true);
    // Si volvemos a una sala en la que ya estábamos, reutilizamos el token guardado.
    const saved = sessionStore.load();
    const same = saved && saved.code === code ? saved : null;
    session = { name, code, ...(same && { playerId: same.playerId, token: same.token }) };
    send({ type: "join", code, name, playerId: same?.playerId, token: same?.token });
  }
}

document.addEventListener("pointerdown", () => sound.unlock(), { once: true });
const muteBtn = $("#mute");
muteBtn.textContent = sound.muted ? "🔇" : "🔊";
muteBtn.addEventListener("click", () => (muteBtn.textContent = sound.toggle() ? "🔇" : "🔊"));

app.addEventListener("pointerdown", (e) => {
  // El botón grande responde al instante (pointerdown) para no perder milisegundos.
  const tap = e.target.closest("#tap");
  if (!tap) return;
  e.preventDefault();
  navigator.vibrate?.(25);
  if (tap.dataset.act === "stop") {
    // El celular mide el intervalo entre sus dos toques con un reloj monótono (sin red).
    const elapsedMs = tapStartedAt == null ? undefined : Math.round(performance.now() - tapStartedAt);
    tapStartedAt = null;
    sound.stop();
    send({ type: "timer-stop", elapsedMs });
  } else {
    tapStartedAt = performance.now();
    sound.pip();
    send({ type: "timer-start" });
  }
});

app.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-act]");
  if (!el || el.id === "tap") return;
  switch (el.dataset.act) {
    case "create": return enter("create");
    case "join": return enter("join");
    case "start": return send({ type: "start" });
    case "next": return send({ type: "next" });
    case "lobby": return send({ type: "lobby" });
    case "react": return send({ type: "react", emoji: el.dataset.emoji });
    case "share": return share();
    case "addGuest": return addGuest();
    case "skip": return confirm("¿Saltar este turno?") && send({ type: "skip" });
    case "bet": return send({ type: "bet", side: el.dataset.side });
    case "removeGuest": return send({ type: "remove-guest", guestId: el.dataset.id });
    case "button": return send({ type: "button", buttonPlayerId: el.dataset.id || null });
    case "decimals": return send({ type: "configure", ...view.settings, decimalTargets: !view.settings.decimalTargets });
    case "step": {
      const s = { ...view.settings };
      const key = el.dataset.key;
      const dir = Number(el.dataset.d);
      const current = s[key];
      if (key === "turnsPerPlayer") {
        s[key] = Math.max(1, current + dir);
      } else if (!s.decimalTargets) {
        s[key] = Math.max(1, Math.round(current) + dir); // sin centésimas: segundos enteros
      } else {
        // Con centésimas: de 0.1 en 0.1 por debajo de 1 s y de 0.5 en 0.5 por encima.
        const step = dir < 0 ? (current <= 1 ? 0.1 : 0.5) : current < 1 ? 0.1 : 0.5;
        s[key] = Math.max(0.1, Math.round((current + dir * step) * 10) / 10);
      }
      if (s.minTargetSeconds > s.maxTargetSeconds) {
        if (el.dataset.key === "minTargetSeconds") s.maxTargetSeconds = s.minTargetSeconds;
        else s.minTargetSeconds = s.maxTargetSeconds;
      }
      return send({ type: "configure", ...s });
    }
  }
});

app.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.id === "guest") return addGuest();
  if (e.key === "Enter" && e.target.matches("input")) enter(urlCode || $("#code").value ? "join" : "create");
});
app.addEventListener("input", (e) => {
  if (e.target.id === "code") e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, "");
});

function addGuest() {
  const input = $("#guest");
  const name = input?.value.trim();
  if (!name) return toast("Escribe el nombre del jugador", true);
  send({ type: "add-guest", name });
  input.value = "";
  refocusGuest = true;
}

$("#roomChip").addEventListener("click", share);
$("#leave").addEventListener("click", () => {
  const isHost = view?.you === view?.hostId;
  const warn = isHost ? "Eres el anfitrión: la sala pasará a otra persona." : "Podrás volver con el mismo código y tu nombre.";
  if (confirm(`¿Salir de la sala?\n${warn}`)) send({ type: "leave" });
});

async function share() {
  const url = `${location.origin}/?sala=${view.code}`;
  const text = `¡Juega conmigo a Para el Cronómetro! Sala ${view.code}`;
  try {
    if (navigator.share) return await navigator.share({ title: "Para el Cronómetro", text, url });
    await navigator.clipboard.writeText(url);
    toast("Enlace copiado 📋");
  } catch {
    /* el usuario canceló */
  }
}

// ── Efectos ──────────────────────────────────────────────────────────────────
function toast(text, error = false) {
  const el = $("#toast");
  el.textContent = text;
  el.classList.toggle("err", error);
  el.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove("show"), 2600);
}

function floatEmoji(emoji) {
  const s = document.createElement("span");
  s.textContent = emoji;
  s.style.left = `${8 + Math.random() * 80}vw`;
  s.style.bottom = "10vh";
  s.style.setProperty("--r", `${Math.random() * 60 - 30}deg`);
  $("#fx").append(s);
  setTimeout(() => s.remove(), 2500);
}

function confetti(n) {
  const pieces = ["🎉", "✨", "🎊", "⭐", "💚"];
  for (let i = 0; i < n; i++) {
    const s = document.createElement("span");
    s.className = "confetti";
    s.textContent = pieces[i % pieces.length];
    s.style.left = `${Math.random() * 100}vw`;
    s.style.animationDelay = `${Math.random() * 0.8}s`;
    s.style.setProperty("--r", `${Math.random() * 720 - 360}deg`);
    $("#fx").append(s);
    setTimeout(() => s.remove(), 3800);
  }
}

function celebrate(v) {
  const o = v.round.outcome;
  if (o.kind === "played" && o.errorMs <= 150) confetti(o.errorMs <= 30 ? 60 : 24);
  if (o.kind === "played") (o.errorMs <= 30 ? sound.perfect : o.errorMs <= 400 ? sound.good : sound.bad)();
  else sound.bad();
  if (o.kind !== "played") app.classList.add("shake");
  setTimeout(() => app.classList.remove("shake"), 500);
  navigator.vibrate?.(o.kind === "played" && o.errorMs <= 150 ? [60, 40, 60] : 80);
}
