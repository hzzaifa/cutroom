/** /api/p/<project>/...: what the editor calls. */
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import type {
  ExportBody,
  OperationsAnswer,
  OperationsBody,
  SceneSourceAnswer,
  UiStateBody,
} from "@cutroom/contracts/api";
import type { ExportJob, ServerEvent } from "@cutroom/contracts/events";
import { noEditor } from "../cutroom.ts";
import { viewProject, type OpenProject } from "../projects/openProject.ts";
import { readJson, requirePost, sendJson, type Exchange } from "./exchange.ts";
import { resolveInside } from "../resolveInside.ts";
import { HttpError, notFound } from "./httpError.ts";

type ProjectRoute = (exchange: Exchange, project: OpenProject) => Promise<void> | void;

/** An agent that called this recently still counts as connected, in milliseconds. */
const AGENT_PRESENCE = 600_000;
const HEARTBEAT = 20_000;

/** A live stream of changes, as server-sent events. */
const streamEvents: ProjectRoute = ({ cutroom, request, response }, project) => {
  const { slug } = project;
  response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
  const write = (event: ServerEvent) => response.write(`data: ${JSON.stringify(event)}\n\n`);
  const agent = Date.now() - cutroom.agentSeenAt < AGENT_PRESENCE;
  write({ type: "hello", project: viewProject(project), agent });
  cutroom.editor.slug = slug;

  const unsubscribe = cutroom.store.subscribe((target, event) => {
    if (target === slug || target === "*") write(event);
  });
  const heartbeat = setInterval(() => response.write(":\n\n"), HEARTBEAT);
  request.on("close", () => {
    unsubscribe();
    clearInterval(heartbeat);
  });
};

const sendScene: ProjectRoute = ({ query, response }, { scenes }) => {
  const name = query.get("name") ?? "";
  const html = scenes[name];
  if (html === undefined) throw notFound("no such scene");
  const answer: SceneSourceAnswer = { name, html };
  sendJson(response, answer);
};

/** Running exports first, then the files in the renders folder, newest first. */
const sendExports: ProjectRoute = ({ cutroom, response }, { slug, dir }) => {
  const running = cutroom.exporter.list(slug).filter(({ state }) => state === "running");
  const folder = path.join(dir, "renders");
  const finished = fs
    .readdirSync(folder)
    .filter((name) => !running.some((job) => job.name === name))
    .map((name) => {
      const { size, mtimeMs: at } = fs.statSync(path.join(folder, name));
      return { name, state: "done" as const, size, at };
    })
    .toSorted((a, b) => b.at - a.at);
  const answer: ExportJob[] = [...running, ...finished];
  sendJson(response, answer);
};

const receiveUpload: ProjectRoute = async (exchange, { slug, dir }) => {
  const { cutroom, query, request, response } = exchange;
  const name = path.basename(query.get("name") || "file");
  const temporary = path.join(dir, "cache", `up-${crypto.randomUUID()}`);
  try {
    await pipeline(request, fs.createWriteStream(temporary));
    const options = { name, by: "user", move: true } as const;
    sendJson(response, await cutroom.importer.importFile(slug, temporary, options));
  } finally {
    fs.rmSync(temporary, { force: true });
  }
};

const applyOperations: ProjectRoute = async ({ cutroom, request, response }, project) => {
  const { ops, label, key } = await readJson<OperationsBody>(request);
  const out = cutroom.store.commit(project.slug, ops, { by: "user", label, key });
  const answer: OperationsAnswer = { out, rev: project.rev };
  sendJson(response, answer);
};

const travel =
  (direction: "undo" | "redo"): ProjectRoute =>
  ({ cutroom, response }, { slug }) =>
    sendJson(response, { ok: cutroom.store.travel(slug, direction) });

const rememberUiState: ProjectRoute = async ({ cutroom, request, response }, { slug }) => {
  const { playhead, selection = [], layer = null } = await readJson<UiStateBody>(request);
  cutroom.editor = { slug, playhead: Number(playhead) || 0, selection, layer };
  sendJson(response, {});
};

const startExport: ProjectRoute = async ({ cutroom, request, response }, { slug }) =>
  sendJson(response, cutroom.exporter.start(slug, await readJson<ExportBody>(request)));

const cancelExport: ProjectRoute = async ({ cutroom, request, response }, { slug }) => {
  const { id = "" } = await readJson<{ id?: string }>(request);
  cutroom.exporter.cancel(slug, id);
  sendJson(response, {});
};

/** An export, or the project's own folder when there is no name. */
const reveal: ProjectRoute = async ({ request, response }, { dir }) => {
  const { name } = await readJson<{ name?: string }>(request);
  const file = name ? resolveInside(path.join(dir, "renders"), name) : dir;
  if (!fs.existsSync(file)) throw notFound("That file is gone.");
  showInFolder(file);
  sendJson(response, {});
};

const duplicate: ProjectRoute = ({ cutroom, response }, { slug }) => {
  const { dir } = cutroom.store.get(slug);
  const copy = cutroom.store.duplicate(slug);
  cutroom.filmFolders.copy(dir, copy.dir);
  sendJson(response, viewProject(copy));
};

const trash: ProjectRoute = async ({ cutroom, response }, { slug, dir }) => {
  if (cutroom.exporter.list(slug).some(({ state }) => state === "running")) {
    throw new HttpError(409, "This video is being exported. Wait for that, or cancel it first.");
  }
  await cutroom.store.remove(slug, cutroom.config.moveToTrash);
  cutroom.filmFolders.forget(dir);
  if (cutroom.editor.slug === slug) cutroom.editor = noEditor();
  sendJson(response, {});
};

function showInFolder(file: string): void {
  const [command, ...args] =
    process.platform === "darwin" ? ["open", "-R", file] : ["xdg-open", path.dirname(file)];
  spawn(command, args, { stdio: "ignore", detached: true }).unref();
}

const GET_ROUTES: Record<string, ProjectRoute> = {
  "": ({ response }, project) => sendJson(response, viewProject(project)),
  events: streamEvents,
  scene: sendScene,
  renders: sendExports,
};

const POST_ROUTES: Record<string, ProjectRoute> = {
  upload: receiveUpload,
  ops: applyOperations,
  undo: travel("undo"),
  redo: travel("redo"),
  ui: rememberUiState,
  render: startExport,
  cancel: cancelExport,
  reveal,
};

/** From the start page. A project's own page, and so its scenes, can't do these. */
const MAIN_POST_ROUTES: Record<string, ProjectRoute> = { ...POST_ROUTES, duplicate, trash };

export function handleProjectRequest(
  exchange: Exchange,
  slug: string,
  action = "",
): Promise<void> | void {
  const project = exchange.cutroom.store.get(slug);
  const { request } = exchange;
  const get = request.method === "POST" ? undefined : GET_ROUTES[action];
  if (get) return get(exchange, project);
  const post = (exchange.site ? POST_ROUTES : MAIN_POST_ROUTES)[action];
  if (!post) throw notFound();
  requirePost(request);
  return post(exchange, project);
}
