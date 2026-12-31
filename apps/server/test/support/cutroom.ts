/** A private Cutroom in a temporary folder, driven through its MCP command as an agent would. */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { LAUNCHER_PATH } from "../../src/config.ts";
import { isRunning } from "../../src/isRunning.ts";

export interface ToolResult {
  isError?: boolean;
  content: { type: string; text: string }[];
}

interface Answer {
  id: number;
  result: unknown;
}

export interface TestCutroom {
  url: string;
  port: number;
  /** Sends any MCP message. */
  send<Result>(method: string, params?: object): Promise<Result>;
  /** Calls a tool, and resolves with what it answered. Throws when the tool failed. */
  call<Result>(tool: string, args?: object): Promise<Result>;
  /** Calls a tool that should fail, and resolves with its message. */
  callExpectingError(tool: string, args?: object): Promise<string>;
  close(): Promise<void>;
}

const findFreePort = (): Promise<number> =>
  new Promise((resolve) => {
    const server = http.createServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => resolve(port));
    });
  });

export async function startTestCutroom(): Promise<TestCutroom> {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "cutroom-test-"));
  const port = await findFreePort();
  const url = `http://127.0.0.1:${port}`;
  const env = {
    ...process.env,
    CUTROOM_HOME: path.join(folder, "projects"),
    CUTROOM_SETTINGS: path.join(folder, "settings"),
    CUTROOM_PORT: String(port),
  };
  const server = spawn(process.execPath, [LAUNCHER_PATH, "serve"], {
    env,
    stdio: ["ignore", "ignore", "inherit"],
  });
  while (!(await isRunning(url))) {
    if (server.exitCode !== null) throw new Error("The server did not start");
  }

  const agent = spawn(process.execPath, [LAUNCHER_PATH, "mcp"], {
    env,
    stdio: ["pipe", "pipe", "inherit"],
  });
  const waiting = new Map<number, (result: unknown) => void>();
  createInterface({ input: agent.stdout }).on("line", (line) => {
    const { id, result } = JSON.parse(line) as Answer;
    waiting.get(id)?.(result);
    waiting.delete(id);
  });
  let lastId = 0;
  const send = <Result>(method: string, params: object = {}) =>
    new Promise<Result>((resolve) => {
      const id = ++lastId;
      waiting.set(id, resolve as (result: unknown) => void);
      agent.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });
  const callTool = (name: string, args: object = {}) =>
    send<ToolResult>("tools/call", { name, arguments: args });
  const textOf = ({ content }: ToolResult) => content[0]?.text ?? "";

  await send("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "test", version: "1" },
  });

  return {
    url,
    port,
    send,
    async call(tool, args) {
      const result = await callTool(tool, args);
      if (result.isError) throw new Error(`${tool}: ${textOf(result)}`);
      return JSON.parse(textOf(result));
    },
    async callExpectingError(tool, args) {
      const result = await callTool(tool, args);
      if (!result.isError) throw new Error(`${tool} should have failed`);
      return textOf(result);
    },
    async close() {
      agent.stdin.end();
      const exited = new Promise((resolve) => {
        server.once("exit", resolve);
      });
      server.kill();
      await exited;
      fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
}
