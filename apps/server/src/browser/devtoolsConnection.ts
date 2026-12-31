import { BrowserLostError } from "./browser.ts";

/** A call that takes longer than this will never be answered, in milliseconds. */
const CALL_TIMEOUT = 45_000;

interface PendingCall {
  resolve(result: unknown): void;
  reject(error: Error): void;
  timer: NodeJS.Timeout;
}

interface Message {
  id?: number;
  result?: unknown;
  error?: { message: string };
  method?: string;
  sessionId?: string;
}

/**
 * The link to Chrome. Sleep can cut it while Chrome itself lives on, and then calls would wait
 * forever: a link that closes or stops answering counts as a lost browser.
 */
export class DevtoolsConnection {
  private readonly socket: WebSocket;
  private readonly onClose: () => void;
  private readonly calls = new Map<number, PendingCall>();
  private readonly listeners = new Map<string, (method: string) => void>();
  private nextId = 1;
  private closed = false;

  private constructor(socket: WebSocket, onClose: () => void) {
    this.socket = socket;
    this.onClose = onClose;
    socket.addEventListener("close", () => this.close());
    socket.addEventListener("error", () => this.close());
    socket.addEventListener("message", (event) => this.receive(JSON.parse(String(event.data))));
  }

  static async open(address: string, onClose: () => void): Promise<DevtoolsConnection> {
    const socket = new WebSocket(address);
    await new Promise<void>((resolve, reject) => {
      socket.addEventListener("open", () => resolve(), { once: true });
      socket.addEventListener("error", () => reject(new Error("Could not reach Chrome")), {
        once: true,
      });
    });
    return new DevtoolsConnection(socket, onClose);
  }

  get isClosed(): boolean {
    return this.closed;
  }

  send<Result>(
    method: string,
    params: Record<string, unknown> = {},
    sessionId?: string,
  ): Promise<Result> {
    if (this.closed) return Promise.reject(new BrowserLostError("Chrome closed"));
    const id = this.nextId++;
    return new Promise<Result>((resolve, reject) => {
      const timer = setTimeout(() => this.close(), CALL_TIMEOUT);
      this.calls.set(id, { resolve: resolve as PendingCall["resolve"], reject, timer });
      this.socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }

  onEvent(sessionId: string, listener: (method: string) => void): void {
    this.listeners.set(sessionId, listener);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    for (const { reject, timer } of this.calls.values()) {
      clearTimeout(timer);
      reject(new BrowserLostError("Chrome closed"));
    }
    this.calls.clear();
    this.socket.close();
    this.onClose();
  }

  private receive({ id, result, error, method, sessionId }: Message): void {
    if (id === undefined) {
      if (method && sessionId) this.listeners.get(sessionId)?.(method);
      return;
    }
    const call = this.calls.get(id);
    if (!call) return;
    this.calls.delete(id);
    clearTimeout(call.timer);
    if (!error) call.resolve(result);
    /* "Session not found" and "Target closed": the tab is gone. */
    else if (/session|target/i.test(error.message))
      call.reject(new BrowserLostError(error.message));
    else call.reject(new Error(error.message));
  }
}
