import { colorFor, esc, initial, seconds, target } from "./util.js";

const EMOJIS = ["😂", "😱", "🔥", "👀", "🐢", "⚡", "🤡", "👏"];

const playerRow = (p, v, extra = "") => `
  <li class="player ${p.id === v.you ? "me" : ""} ${p.connected ? "" : "off"}">
    <span class="avatar" style="background:${colorFor(p.id)}">${esc(initial(p.name))}</span>
    <span class="name">${esc(p.name)}</span>
    ${p.id === v.hostId ? '<span class="tag">anfitrión</span>' : ""}
    ${p.local ? '<span class="tag soft">sin celular</span>' : ""}
    ${extra}
  </li>`;

export function home({ prefillCode = "", name = "" }) {
  return `
  <section class="screen">
    <div class="logo">
      <svg class="stopwatch" viewBox="0 0 120 120" width="120" height="120" aria-hidden="true">
        <defs><linearGradient id="sg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f8cff"/><stop offset="1" stop-color="#19d3a2"/></linearGradient></defs>
        <rect x="50" y="3" width="20" height="10" rx="3" fill="url(#sg)"/>
        <rect x="56" y="11" width="8" height="11" fill="url(#sg)"/>
        <circle cx="60" cy="68" r="46" fill="#0a2036" stroke="url(#sg)" stroke-width="6"/>
        ${Array.from({ length: 12 }, (_, i) => `<line x1="60" y1="28" x2="60" y2="${i % 3 ? 32 : 36}" transform="rotate(${i * 30} 60 68)" stroke="${i % 3 ? "#5b7a96" : "#bfe3ff"}" stroke-width="${i % 3 ? 2 : 3}" stroke-linecap="round"/>`).join("")}
        <line class="hand" x1="60" y1="68" x2="60" y2="36" stroke="#5dffc0" stroke-width="4" stroke-linecap="round"/>
        <circle cx="60" cy="68" r="5.5" fill="#fff"/>
      </svg>
      <h1>Para el Cronómetro</h1>
      <p class="sub">Cuenta los segundos en tu cabeza… sin mirar el reloj.</p>
    </div>
    <div class="card stack">
      <input type="text" id="name" placeholder="Tu nombre" maxlength="14" autocomplete="off" value="${esc(name)}" />
      ${
        prefillCode
          ? ""
          : `<button class="btn" data-act="create">Crear sala</button><div class="divider">— o entra a una —</div>`
      }
      <input type="text" id="code" class="code" placeholder="CÓDIGO" maxlength="4" autocomplete="off" autocapitalize="characters" value="${esc(prefillCode)}" />
      <button class="btn ${prefillCode ? "" : "ghost"}" data-act="join">Entrar a la sala</button>
    </div>
  </section>`;
}

export function lobby(v) {
  const isHost = v.you === v.hostId;
  const s = v.settings;
  const stepper = (key, val, label) => `
    <div class="row"><span>${label}</span>
      <div class="stepper">
        <button data-act="step" data-key="${key}" data-d="-1" ${isHost ? "" : "disabled"}>−</button>
        <b>${val}</b>
        <button data-act="step" data-key="${key}" data-d="1" ${isHost ? "" : "disabled"}>+</button>
      </div></div>`;
  const enough = v.players.filter((p) => p.connected).length >= 2;
  const needsButton = v.players.some((p) => p.local) && !v.buttonPlayerId;
  return `
  <section class="screen">
    <div class="card codebox">
      <div class="label">Código de la sala</div>
      <div class="code">${esc(v.code)}</div>
      <button class="btn ghost" data-act="share">📲 Invitar a la familia</button>
    </div>
    <div class="card stack">
      <h2>Jugadores (${v.players.length})</h2>
      <ul class="players">${v.players
        .map((p) => playerRow(p, v, isHost && p.local ? `<button class="x" data-act="removeGuest" data-id="${esc(p.id)}" aria-label="Quitar">✕</button>` : ""))
        .join("")}</ul>
      ${
        isHost
          ? `<p class="sub" style="text-align:left">¿Alguien sin celular? Añádelo y jugará en el celular del botón.</p>
             <div class="guest-form"><input type="text" id="guest" placeholder="Nombre del jugador" maxlength="14" autocomplete="off" /><button class="btn" data-act="addGuest">Añadir</button></div>`
          : ""
      }
    </div>
    <div class="card settings">
      <h2>Reglas</h2>
      ${stepper("turnsPerPlayer", s.turnsPerPlayer, "Turnos por jugador")}
      ${stepper("minTargetSeconds", s.minTargetSeconds, "Mínimo (segundos)")}
      ${stepper("maxTargetSeconds", s.maxTargetSeconds, "Máximo (segundos)")}
      <div class="row"><span>Con centésimas (0.81 s, 4.37 s…)</span>
        <button class="switch ${s.decimalTargets ? "on" : ""}" data-act="decimals" ${isHost ? "" : "disabled"} aria-pressed="${s.decimalTargets}"><i></i></button>
      </div>
    </div>
    <div class="card stack">
      <h2>📱 Celular del botón</h2>
      <p class="sub" style="text-align:left">Un solo celular se queda con el botón en todos los turnos: quien juega se acerca y lo toca.</p>
      <div class="choices">
        <button class="choice ${v.buttonPlayerId ? "" : "on"}" data-act="button" data-id="" ${isHost ? "" : "disabled"}>Cada quien en el suyo</button>
        ${v.players.filter((p) => !p.local).map((p) => `<button class="choice ${v.buttonPlayerId === p.id ? "on" : ""}" data-act="button" data-id="${esc(p.id)}" ${isHost ? "" : "disabled"}>${esc(p.name)}</button>`).join("")}
      </div>
    </div>
    ${
      isHost
        ? `<button class="btn" data-act="start" ${enough && !needsButton ? "" : "disabled"}>${!enough ? "Esperando a más jugadores…" : needsButton ? "Elige el celular del botón ☝️" : "¡Empezar!"}</button>`
        : `<p class="sub">Esperando a que el anfitrión empiece…</p>`
    }
  </section>`;
}

const progress = (v) =>
  `<div class="progress">${Array.from({ length: v.round.total }, (_, i) =>
    `<i class="${i + 1 < v.round.number ? "done" : i + 1 === v.round.number ? "now" : ""}"></i>`).join("")}</div>`;

const nameOf = (v, id) => v.players.find((p) => p.id === id)?.name ?? "?";

/** Herramientas del anfitrión durante un turno (por si alguien se atasca). */
const hostTools = (v) =>
  v.you === v.hostId
    ? `<div class="hosttools"><button class="btn ghost small" data-act="skip">⏭ Saltar turno</button></div>`
    : "";

/** Pantalla de quien tiene el botón (su propio turno, o el celular compartido). */
export function runnerTurn(v) {
  const r = v.round;
  const running = r.status === "running";
  const own = r.runnerId === v.you;
  const who = own ? "¡Es tu turno! Cuenta hasta…" : `Turno de ${esc(nameOf(v, r.runnerId))}. Tiene que contar hasta…`;
  const hint = running
    ? "🙈 Nadie en este celular ve el reloj. Todos los demás sí…"
    : own
      ? "Cuando pienses que pasaron los segundos, toca otra vez."
      : `${esc(nameOf(v, r.runnerId))} se acerca y toca el botón para empezar, y otra vez para parar.`;
  return `
  <section class="screen">
    ${progress(v)}
    <div class="turn">
      <div class="who">${who}</div>
      <div class="target">${target(r.targetMs)}<small>seg</small></div>
    </div>
    <div class="tap-zone">
      <div class="dial ${running ? "run" : ""}">
        <button class="tap ${running ? "go" : ""}" id="tap" data-act="${running ? "stop" : "begin"}">
          ${running ? `¡YA!<small>toca cuando creas que llegaste</small>` : `EMPEZAR<small>toca y empieza a contar</small>`}
        </button>
      </div>
    </div>
    <p class="hint">${hint}</p>
    ${hostTools(v)}
  </section>`;
}

/** Quien juega cuando el botón está en el celular de otro. */
export function walkTurn(v) {
  const r = v.round;
  return `
  <section class="screen">
    ${progress(v)}
    <div class="turn">
      <div class="who">¡Es tu turno! Cuenta hasta…</div>
      <div class="target">${target(r.targetMs)}<small>seg</small></div>
    </div>
    <div class="card verdict">
      <div class="emoji">🏃</div>
      <div class="title">Ve al botón de ${esc(nameOf(v, r.tapperId))}</div>
      <p class="sub">Toca para empezar, cuenta en tu cabeza y toca otra vez. ${r.status === "running" ? "🙈 ¡Ya está corriendo!" : ""}</p>
    </div>
    ${hostTools(v)}
  </section>`;
}

const SIDE = { short: "🐢 Se queda corto", over: "🔥 Se pasa" };

function betBox(v, running) {
  const me = v.players.find((p) => p.id === v.you);
  if (!me || me.local) return "";
  const r = v.round;
  if (running)
    return r.myBet ? `<p class="betline">🎲 Tu apuesta: ${SIDE[r.myBet]}</p>` : `<p class="hint">🎲 Las apuestas ya cerraron</p>`;
  return `
    <div class="card stack">
      <p class="sub">🎲 Apuesta antes de que empiece: ¿se pasa o se queda corto? (+${r.betPoints} si aciertas)</p>
      <div class="bets">${["short", "over"]
        .map((s) => `<button class="choice ${r.myBet === s ? "on" : ""}" data-act="bet" data-side="${s}">${SIDE[s]}</button>`)
        .join("")}</div>
    </div>`;
}

export function spectatorTurn(v) {
  const r = v.round;
  const running = r.status === "running";
  const youRun = nameOf(v, r.runnerId);
  return `
  <section class="screen">
    ${progress(v)}
    <div class="turn">
      <div class="who">${esc(youRun)} tiene que parar en…</div>
      <div class="target">${target(r.targetMs)}<small>seg</small></div>
    </div>
    <div class="card stack">
      <div class="clock" id="clock">${running ? "0.00" : "—"}</div>
      <div class="meter"><div class="fill" id="fill"></div><div class="mark" id="mark" style="left:${(100 / 1.5).toFixed(2)}%"></div></div>
      <p class="hint">${running ? `${esc(youRun)} está contando a ciegas 😈` : `Esperando a que ${esc(youRun)} toque…`}</p>
    </div>
    ${betBox(v, running)}
    <div>
      <p class="sub" style="margin-bottom:8px">Distráelo 😈</p>
      <div class="reactions">${EMOJIS.map((e) => `<button data-act="react" data-emoji="${e}">${e}</button>`).join("")}</div>
    </div>
    ${hostTools(v)}
  </section>`;
}

function verdictFor(o) {
  if (o.kind === "skipped") return { emoji: "👋", title: "Turno saltado", color: "" };
  if (o.kind === "timeout") return { emoji: "😴", title: "¡Te dormiste!" };
  // Los puntos ya tienen en cuenta el tamaño del objetivo (1250+ = bonus de precisión).
  const p = o.points;
  if (p >= 1250) return { emoji: "🎯", title: "¡PERFECTO!" };
  if (p >= 900) return { emoji: "🔥", title: "¡Increíble!" };
  if (p >= 700) return { emoji: "😎", title: "¡Muy cerca!" };
  if (p >= 400) return { emoji: "🙂", title: "Nada mal" };
  return { emoji: "🥴", title: "Uy… lejos" };
}

function betSummary(v) {
  const bets = v.round.bets ?? [];
  if (!bets.length) return "";
  const winners = bets.filter((b) => b.correct).map((b) => esc(nameOf(v, b.playerId)));
  return `<p class="betline">🎲 ${winners.length ? `Acertaron: ${winners.join(", ")} (+${v.round.betPoints})` : "Nadie acertó la apuesta"}</p>`;
}

export function result(v) {
  const r = v.round;
  const o = r.outcome;
  const isHost = v.you === v.hostId;
  const verdict = verdictFor(o);
  const last = r.number >= r.total;
  const diff = o.elapsedMs == null ? null : o.elapsedMs - r.targetMs;
  const ranked = [...v.players].sort((a, b) => b.points - a.points);
  return `
  <section class="screen">
    ${progress(v)}
    <div class="verdict">
      <div class="emoji">${verdict.emoji}</div>
      <div class="title">${verdict.title}</div>
      <p class="sub">${esc(nameOf(v, r.runnerId))}${o.kind === "skipped" ? " se desconectó" : ""}</p>
    </div>
    ${
      o.elapsedMs == null
        ? ""
        : `<div class="compare">
        <div class="card"><div class="n">${seconds(r.targetMs, 2)}</div><div class="l">objetivo</div></div>
        <div class="card"><div class="n">${seconds(o.elapsedMs, 2)}</div><div class="l">contó</div></div>
      </div>
      <div class="delta" style="color:${o.points >= 900 ? "var(--mint)" : "var(--amber)"}">${diff >= 0 ? "+" : "−"}${seconds(Math.abs(diff), 3)} s ${diff > 0 ? "(se pasó)" : diff < 0 ? "(se quedó corto)" : ""}</div>`
    }
    <div class="points">+${o.points}</div>
    ${betSummary(v)}
    <div class="card stack"><ul class="players">${ranked
      .map((p) => playerRow(p, v, `<span class="pts">${p.points}</span>`)).join("")}</ul></div>
    ${v.nextRunnerId ? `<p class="sub">Sigue: <b>${esc(nameOf(v, v.nextRunnerId))}</b></p>` : ""}
    ${
      isHost
        ? `<button class="btn" data-act="next">${last ? "Ver resultados 🏆" : "Siguiente turno"}</button>`
        : `<p class="sub">Esperando al anfitrión…</p>`
    }
  </section>`;
}

export function finished(v) {
  const isHost = v.you === v.hostId;
  const ranked = [...v.players].sort((a, b) => b.points - a.points);
  const [first, second, third] = ranked;
  const slot = (p, medal) =>
    p ? `<div class="slot"><div class="nm">${esc(p.name)}</div><div class="block">${medal}</div><div class="pts" style="color:var(--amber);font-weight:800">${p.points}</div></div>` : "";
  const best = v.history
    .filter((h) => h.outcome.errorMs != null)
    .sort((a, b) => a.outcome.errorMs / a.targetMs - b.outcome.errorMs / b.targetMs)[0];
  return `
  <section class="screen">
    <div class="verdict"><div class="emoji">🏆</div><div class="title">¡Ganó ${esc(first.name)}!</div></div>
    <div class="podium">${slot(second, "🥈")}${slot(first, "🥇")}${slot(third, "🥉")}</div>
    ${
      best
        ? `<div class="card"><p class="sub">🎯 Mejor intento: <b>${esc(nameOf(v, best.runnerId))}</b> con solo ${seconds(best.outcome.errorMs, 3)} s de error (objetivo ${target(best.targetMs)} s)</p></div>`
        : ""
    }
    <div class="card stack"><ul class="players">${ranked.map((p) => playerRow(p, v, `<span class="pts">${p.points}</span>`)).join("")}</ul></div>
    ${
      isHost
        ? `<button class="btn" data-act="lobby">Jugar otra vez</button>`
        : `<p class="sub">El anfitrión puede iniciar otra partida.</p>`
    }
  </section>`;
}
