import fs from "node:fs";
import path from "node:path";
import type { ConnectAnswer, CreateProjectBody, PreferenceBody } from "@cutroom/contracts/api";
import { handleMessage, type JsonRpcMessage } from "../mcp/protocol.ts";
import { viewProject } from "../projects/openProject.ts";
import { resolveInside } from "../resolveInside.ts";
import {
  readJson,
  readSegment,
  redirect,
  requirePost,
  sendHtml,
  sendJson,
  type Exchange,
  type Route,
} from "./exchange.ts";
import { HttpError, notFound } from "./httpError.ts";
import { audio, film, media, peaks, plate, renders, thumb } from "./mediaRoutes.ts";
import { handleProjectRequest } from "./projectRoutes.ts";
import { sendFile } from "./sendFile.ts";
import { projectUrl } from "./sites.ts";

const readPage = (exchange: Exchange, name: string): string => {
  const file = path.join(exchange.cutroom.config.webDir, name);
  if (!fs.existsSync(file)) {
    throw new HttpError(503, "The editor isn't built yet. Run: pnpm install && pnpm build");
  }
  return fs.readFileSync(file, "utf8");
};

/** The start page and the editor, which need to know how to look before they draw anything. */
const appPage: Route = (exchange) => {
  const preferences = JSON.stringify(exchange.cutroom.preferences.read()).replace(/</g, "\\u003c");
  const script = `<script type="application/json" id="preferences">${preferences}</script>`;
  const html = readPage(exchange, "index.html").replace("<head>", (head) => head + script);
  sendHtml(exchange.response, html);
};

const renderPage: Route = (exchange) =>
  sendHtml(exchange.response, readPage(exchange, "render.html"));

const toStartPage: Route = ({ cutroom, response }) => redirect(response, `${cutroom.baseUrl}/`);

/** /p/<project> at the main address leads to the project's own. */
const toProject: Route = (exchange) => {
  const { slug } = exchange.cutroom.store.get(readSegment(exchange, 1));
  redirect(exchange.response, `${projectUrl(exchange.cutroom.baseUrl, slug)}/p/${slug}`);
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

const savePreference: Route = async ({ cutroom, request, response }) => {
  requirePost(request);
  const { name, value } = await readJson<PreferenceBody>(request);
  cutroom.preferences.set(name, value);
  cutroom.store.emit("*", { type: "preference", name, value });
  sendJson(response, {});
};

const api: Route = (exchange) => {
  switch (exchange.segments[1]) {
    case "connect":
      return connect(exchange);
    case "preferences":
      return savePreference(exchange);
    case "projects":
      if (exchange.site) throw notFound();
      return projects(exchange);
    case "p":
      return handleProjectRequest(exchange, ownSlug(exchange, 2), exchange.segments[3]);
    default:
      throw notFound();
  }
};

/** The project in the path. At a project's own address, only that one exists. */
function ownSlug(exchange: Exchange, index: number): string {
  const slug = readSegment(exchange, index);
  if (exchange.site && exchange.site !== slug) throw notFound();
  return slug;
}

const ofProject =
  (route: Route): Route =>
  (exchange) => {
    ownSlug(exchange, 1);
    return route(exchange);
  };

/** By the first part of the path, at every address. */
const SHARED_ROUTES: Record<string, Route> = {
  "favicon.ico": ({ response }) => {
    response.writeHead(204);
    response.end();
  },
  web,
  api,
  thumb: ofProject(thumb),
  renders: ofProject(renders),
};

/** Nothing that a project brought along may run here: no scenes, no films, no media. */
const MAIN_ROUTES: Record<string, Route> = {
  ...SHARED_ROUTES,
  "": appPage,
  p: toProject,
  mcp,
};

const PROJECT_ROUTES: Record<string, Route> = {
  ...SHARED_ROUTES,
  "": toStartPage,
  p: ofProject(appPage),
  "render.html": renderPage,
  media: ofProject(media),
  film: ofProject(film),
  plate: ofProject(plate),
  audio: ofProject(audio),
  peaks: ofProject(peaks),
};

export function handleRequest(exchange: Exchange): Promise<void> | void {
  const [name = ""] = exchange.segments;
  const routes = exchange.site ? PROJECT_ROUTES : MAIN_ROUTES;
  const route = Object.hasOwn(routes, name) ? routes[name] : undefined;
  if (!route) throw notFound();
  return route(exchange);
}
