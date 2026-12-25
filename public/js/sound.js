/** Sonidos sintetizados con WebAudio (sin archivos). */
let ctx = null;
let muted = localStorage.getItem("juego-familia:mute") === "1";

function audio() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, { at = 0, dur = 0.12, type = "sine", gain = 0.25, slideTo } = {}) {
  if (muted) return;
  const a = audio();
  const t = a.currentTime + at;
  const osc = a.createOscillator();
  const amp = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sound = {
  /** Hay que llamarlo en el primer toque del usuario (política de autoplay). */
  unlock() {
    try { audio(); } catch { /* sin audio */ }
  },
  get muted() { return muted; },
  toggle() {
    muted = !muted;
    localStorage.setItem("juego-familia:mute", muted ? "1" : "0");
    if (!muted) this.pip();
    return muted;
  },
  /** Al tocar el botón. */
  pip() { tone(880, { dur: 0.09, type: "triangle" }); },
  /** El reloj choca con el objetivo. */
  hit() { tone(1320, { dur: 0.22, type: "square", gain: 0.18 }); },
  /** Al parar el reloj. */
  stop() { tone(520, { dur: 0.14, type: "triangle", slideTo: 300 }); },
  perfect() { [660, 880, 1100, 1320].forEach((f, i) => tone(f, { at: i * 0.09, dur: 0.18, type: "triangle" })); },
  good() { [520, 780].forEach((f, i) => tone(f, { at: i * 0.1, dur: 0.18, type: "triangle" })); },
  bad() { tone(220, { dur: 0.35, type: "sawtooth", gain: 0.15, slideTo: 110 }); },
  fanfare() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, { at: i * 0.12, dur: 0.2, type: "triangle" })); },
  reaction() { tone(1000 + Math.random() * 400, { dur: 0.05, type: "sine", gain: 0.1 }); },
};
