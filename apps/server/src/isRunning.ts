const TIMEOUT = 1500;

/** Whether a Cutroom answers at this address. */
export async function isRunning(baseUrl: string): Promise<boolean> {
  try {
    const response = await fetch(`${baseUrl}/api/connect`, {
      signal: AbortSignal.timeout(TIMEOUT),
    });
    return response.ok;
  } catch {
    return false;
  }
}

const START_ATTEMPTS = 100;
const START_INTERVAL = 100;

/** Starts Cutroom with `start` unless it runs already, and waits until it answers. */
export async function ensureRunning(baseUrl: string, start: () => void): Promise<void> {
  if (await isRunning(baseUrl)) return;
  start();
  for (let attempt = 0; attempt < START_ATTEMPTS; attempt++) {
    await new Promise((resolve) => {
      setTimeout(resolve, START_INTERVAL);
    });
    if (await isRunning(baseUrl)) return;
  }
  throw new Error(
    `Cutroom did not start at ${baseUrl}. Something else may be using that port: set CUTROOM_PORT to another number.`,
  );
}
