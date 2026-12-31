/** Any fixed date does: scenes only ever see time move forward from it. 1 January 2026, UTC. */
const EPOCH = 1_767_225_600_000;

export interface Clock {
  set(seconds: number): void;
  runAnimationFrames(): void;
}

/** Replaces the page's own clocks with one that we set by hand. */
export function installClock(onError: (error: unknown) => void): Clock {
  let now = 0;
  let nextId = 1;
  let callbacks = new Map<number, FrameRequestCallback>();

  performance.now = () => now * 1000;
  Date.now = () => EPOCH + now * 1000;
  window.requestAnimationFrame = (callback) => {
    callbacks.set(nextId, callback);
    return nextId++;
  };
  window.cancelAnimationFrame = (id) => {
    callbacks.delete(id);
  };

  return {
    set(seconds) {
      now = seconds;
    },
    runAnimationFrames() {
      const due = callbacks;
      callbacks = new Map();
      for (const callback of due.values()) {
        try {
          callback(now * 1000);
        } catch (error) {
          onError(error);
        }
      }
    },
  };
}
