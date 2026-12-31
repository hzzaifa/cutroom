/** The Model Context Protocol, as much of it as a server with only tools needs. */
import type { Cutroom } from "../cutroom.ts";
import { checkArguments, objectSchema } from "./schema.ts";
import { ToolAnswer, type Tool, type ToolContent } from "./tool.ts";
import { clipTools } from "./tools/clipTools.ts";
import { mediaTools } from "./tools/mediaTools.ts";
import { pictureTools } from "./tools/pictureTools.ts";
import { projectTools } from "./tools/projectTools.ts";
import { reviewTools } from "./tools/reviewTools.ts";
import { sceneTools } from "./tools/sceneTools.ts";
import { voiceTools } from "./tools/voiceTools.ts";

export interface JsonRpcMessage {
  jsonrpc: "2.0";
  /** Missing on notifications, which get no answer. */
  id?: string | number;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcAnswer {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
}

const TOOLS: Tool[] = [
  ...projectTools,
  ...sceneTools,
  ...clipTools,
  ...mediaTools,
  ...voiceTools,
  ...pictureTools,
  ...reviewTools,
];

const FALLBACK_VERSION = "2025-06-18";
const VERSIONS = new Set(["2025-11-25", FALLBACK_VERSION, "2025-03-26", "2024-11-05"]);

const INSTRUCTIONS = `Cutroom is a video editor you share with a person. You cut footage, animate, composite, mix sound and draw shots as HTML; they watch the timeline change live and edit it by hand.
Call get_guide("start") before your first use in a session, then get_project. Read get_guide("craft") and get_guide("scenes") before the first write_scene, and get_guide("motion") before you animate clips. It is for any kind of video, so let the material and the request decide the style. When something is timed to speech or music, call listen instead of guessing.
Look at your work with contact_sheet and screenshot after each scene. Never call a video finished without having looked at it and called check.
The person edits too: read the project again before big changes, and keep what they changed.`;

/** After this long without a call, the editor says again that an agent is here, in milliseconds. */
const PRESENCE_INTERVAL = 60_000;

const INVALID_REQUEST = -32600;
const UNKNOWN_METHOD = -32601;
const INVALID_PARAMS = -32602;

class RpcError extends Error {
  readonly code: number;

  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
}

/** Resolves with the answer, or null for a notification. */
export async function handleMessage(
  cutroom: Cutroom,
  message: JsonRpcMessage,
): Promise<JsonRpcAnswer | null> {
  if (message?.jsonrpc !== "2.0" || typeof message.method !== "string") {
    const error = { code: INVALID_REQUEST, message: "Not a JSON-RPC request" };
    return { jsonrpc: "2.0", id: message?.id ?? null, error };
  }
  const { id, method, params = {} } = message;
  if (id === undefined) return null;
  announceAgent(cutroom);
  try {
    return { jsonrpc: "2.0", id, result: await answer(cutroom, method, params) };
  } catch (error) {
    if (!(error instanceof RpcError)) throw error;
    return { jsonrpc: "2.0", id, error: { code: error.code, message: error.message } };
  }
}

function announceAgent(cutroom: Cutroom): void {
  const now = Date.now();
  if (now - cutroom.agentSeenAt > PRESENCE_INTERVAL) cutroom.store.emit("*", { type: "agent" });
  cutroom.agentSeenAt = now;
}

function answer(cutroom: Cutroom, method: string, params: Record<string, unknown>): unknown {
  switch (method) {
    case "initialize":
      return initialize(String(params.protocolVersion));
    case "ping":
      return {};
    case "tools/list":
      return { tools: TOOLS.map(describeTool) };
    case "tools/call":
      return callTool(cutroom, params);
    default:
      throw new RpcError(UNKNOWN_METHOD, `Unknown method ${method}`);
  }
}

const initialize = (wantedVersion: string) => ({
  protocolVersion: VERSIONS.has(wantedVersion) ? wantedVersion : FALLBACK_VERSION,
  capabilities: { tools: {} },
  serverInfo: { name: "cutroom", title: "Cutroom", version: "0.2.0" },
  instructions: INSTRUCTIONS,
});

const describeTool = ({ name, description, fields, isReadOnly }: Tool) => ({
  name,
  description,
  inputSchema: objectSchema(fields),
  annotations: { readOnlyHint: isReadOnly, destructiveHint: false, openWorldHint: false },
});

/** A tool that fails still answers: the agent reads what went wrong and tries again. */
async function callTool(cutroom: Cutroom, params: Record<string, unknown>) {
  const tool = TOOLS.find(({ name }) => name === params.name);
  if (!tool) throw new RpcError(INVALID_PARAMS, `Unknown tool ${params.name}`);
  const args = (params.arguments ?? {}) as Record<string, unknown>;
  try {
    checkArguments(tool.fields, args);
    return { content: toContent(await tool.run(cutroom, args)) };
  } catch (error) {
    return { content: toContent((error as Error).message), isError: true };
  }
}

function toContent(value: unknown): ToolContent[] {
  if (value instanceof ToolAnswer) return value.content;
  return [
    { type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 1) },
  ];
}
