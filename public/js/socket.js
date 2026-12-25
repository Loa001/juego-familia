/** Conexión WebSocket con reconexión automática. */
export class GameSocket {
  #ws = null;
  #retry = 0;
  #closed = false;
  #queue = [];

  constructor({ onMessage, onStatus }) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
  }

  connect() {
    const proto = location.protocol === "https:" ? "wss" : "ws";
    this.#ws = new WebSocket(`${proto}://${location.host}/ws`);
    this.#ws.onopen = () => {
      this.#retry = 0;
      this.onStatus(true);
      this.#queue.splice(0).forEach((m) => this.#ws.send(m));
    };
    this.#ws.onmessage = (e) => this.onMessage(JSON.parse(e.data));
    this.#ws.onclose = () => {
      this.onStatus(false);
      if (this.#closed) return;
      setTimeout(() => this.connect(), Math.min(4000, 400 * 2 ** this.#retry++));
    };
  }

  send(message) {
    const text = JSON.stringify(message);
    if (this.#ws?.readyState === WebSocket.OPEN) this.#ws.send(text);
    else this.#queue.push(text);
  }

  /** Para volver a conectar ya, p. ej. al desbloquear el celular. */
  nudge() {
    if (this.#ws?.readyState !== WebSocket.OPEN && this.#ws?.readyState !== WebSocket.CONNECTING) this.connect();
  }
}
