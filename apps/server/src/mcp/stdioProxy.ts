/**
 * What an agent runs. It speaks MCP over stdin and stdout, and passes each message to the one
 * running Cutroom, so that the agent and the person always work on the same timeline.
 */
import readline from "node:readline";
import type { JsonRpcMessage } from "./protocol.ts";

const PARSE_ERROR = -32700;
const INTERNAL_ERROR = -32603;

/** `ensureRunning` starts Cutroom if needed, and resolves when it answers. */
export function runStdioProxy(baseUrl: string, ensureRunning: () => Promise<void>): void {
  const send = (message: unknown) => process.stdout.write(`${JSON.stringify(message)}\n`);
  const sendError = (id: JsonRpcMessage["id"] | null, code: number, error: unknown) =>
    send({ jsonrpc: "2.0", id, error: { code, message: (error as Error).message } });

  let ready = ensureRunning();
  /* Reported on the first message. */
  ready.catch(() => {});

  const forward = async (line: string): Promise<Response> => {
    const post = () =>
      fetch(`${baseUrl}/mcp`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: line,
      });
    await ready;
    try {
      return await post();
    } catch {
      /* It was closed since. */
      ready = ensureRunning();
      await ready;
      return post();
    }
  };

  const handle = async (line: string) => {
    let message: JsonRpcMessage;
    try {
      message = JSON.parse(line) as JsonRpcMessage;
    } catch (error) {
      sendError(null, PARSE_ERROR, error);
      return;
    }
    try {
      const response = await forward(line);
      if (response.status !== 202) send(await response.json());
    } catch (error) {
      if (message.id !== undefined) sendError(message.id, INTERNAL_ERROR, error);
    }
  };

  const unanswered = new Set<Promise<void>>();
  readline
    .createInterface({ input: process.stdin })
    .on("line", (line) => {
      if (!line.trim()) return;
      const handling = handle(line).finally(() => unanswered.delete(handling));
      unanswered.add(handling);
    })
    .on("close", () => {
      void Promise.all(unanswered).then(() => process.exit(0));
    });
}
