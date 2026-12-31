import fs from "node:fs";
import path from "node:path";
import type { ConnectAnswer, CreateProjectBody } from "@cutroom/contracts/api";
import { handleMessage, type JsonRpcMessage } from "../mcp/protocol.ts";
import { viewProject } from "../projects/openProject.ts";
import { readJson, readSegment, sendJson, type Exchange, type Route } from "./exchange.ts";
import { HttpError, notFound } from "./httpError.ts";
import { audio, film, media, peaks, plate, renders, thumb } from "./mediaRoutes.ts";
import { handleProjectRequest } from "./projectRoutes.ts";
import { resolveInside, sendFile } from "./sendFile.ts";

const webFile =
  (name: string): Route =>
  (exchange) => {
    const file = path.join(exchange.cutroom.config.webDir, name);
    if (!fs.existsSync(file)) {
      throw new HttpError(503, "The editor isn't built yet. Run: pnpm install && pnpm build");
    }
    sendFile(exchange, file);
  };

/** Files with a hash in their name never change. */
const web: Route = (exchange) => {
  const relative = exchange.segments.slice(1).join("/");
  const cache = relative.startsWith("assets/") ? "max-age=31536000, immutable" : undefined;
  sendFile(exchange, resolveInside(exchange.cutroom.config.webDir, relative), { cache });
};

const mcp: Route = async ({ cutroom, request, response }) => {
  if (request.method !== "POST") {
    response.writeHead(405, { allow: "POST" });
    response.end();
    return;
  }
  const body = await readJson<JsonRpcMessage | JsonRpcMessage[]>(request);
  const messages = Array.isArray(body) ? body : [body];
  const answers = await Promise.all(messages.map((message) => handleMessage(cutroom, message)));
  const given = answers.filter((answer) => answer !== null);
  if (given.length) return sendJson(response, Array.isArray(body) ? given : given[0]);
  response.writeHead(202);
  response.end();
};

const projects: Route = async ({ cutroom, request, response }) => {
  if (request.method !== "POST") return sendJson(response, cutroom.store.list());
  const project = cutroom.store.create(await readJson<CreateProjectBody>(request));
  sendJson(response, viewProject(project));
};

const connect: Route = ({ cutroom, response }) => {
  const answer: ConnectAnswer = cutroom.config.connect;
  sendJson(response, answer);
};

const api: Route = (exchange) => {
  switch (exchange.segments[1]) {
    case "connect":
      return connect(exchange);
    case "projects":
      return projects(exchange);
    case "p":
      return handleProjectRequest(exchange, readSegment(exchange, 2), exchange.segments[3]);
    default:
      throw notFound();
  }
};

/** By the first part of the path. */
const ROUTES: Record<string, Route> = {
  "": webFile("index.html"),
  p: webFile("index.html"),
  "render.html": webFile("render.html"),
  "favicon.ico": ({ response }) => {
    response.writeHead(204);
    response.end();
  },
  web,
  media,
  film,
  plate,
  audio,
  peaks,
  thumb,
  renders,
  api,
  mcp,
};

export function handleRequest(exchange: Exchange): Promise<void> | void {
  const [name = ""] = exchange.segments;
  const route = Object.hasOwn(ROUTES, name) ? ROUTES[name] : undefined;
  if (!route) throw notFound();
  return route(exchange);
}
