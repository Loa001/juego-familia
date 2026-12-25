/** Conexión WebSocket con reconexión automática. */
export class GameSocket {
  private ws: WebSocket | null = null;
  private retry = 0;
  private closed = false;
  private queue: string[] = [];

  constructor(
    private readonly onMessage: (msg: any) => void,
    private readonly onStatus: (online: boolean) => void,
  ) {}

  connect() {
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.onStatus(true);
      this.queue.splice(0).forEach((m) => ws.send(m));
    };
    ws.onmessage = (e) => this.onMessage(JSON.parse(e.data));
    ws.onclose = () => {
      this.onStatus(false);
      if (this.closed) return;
      setTimeout(() => this.connect(), Math.min(4000, 400 * 2 ** this.retry++));
    };
  }

  send(message: object) {
    const text = JSON.stringify(message);
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(text);
    else this.queue.push(text);
  }

  /** Reconecta ya, p. ej. al desbloquear el celular. */
  nudge() {
    const s = this.ws?.readyState;
    if (s !== WebSocket.OPEN && s !== WebSocket.CONNECTING) this.connect();
  }

  close() {
    this.closed = true;
    this.ws?.close();
  }
}
