/** What the app and its drawing process tell each other. */

/** Starts the app as the drawing process. */
export const DRAWING_FLAG = "--cutroom-drawing";

export type Request =
  | { id: number; window: number; type: "open" | "close" }
  | {
      id: number;
      window: number;
      type: "send";
      method: string;
      params: Record<string, unknown>;
    };

export type Message =
  | { type: "ready" }
  | { type: "answer"; id: number; result?: unknown; error?: string; isLost?: boolean }
  | { type: "event"; window: number; method: string };
