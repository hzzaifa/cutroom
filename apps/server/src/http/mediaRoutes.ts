/** Everything a player loads: media, scenes, film pages, video frames, sound and thumbnails. */
import fs from "node:fs";
import path from "node:path";
import { buildScene } from "@cutroom/scene/buildScene";
import { momentsOf } from "@cutroom/contracts/moments";
import type { Asset } from "@cutroom/contracts/project";
import { getAudio, getPeaks, getVideoStill, plateAt, plateFile } from "../media/derivedMedia.ts";
import { findAsset, requireClip, type OpenProject } from "../projects/openProject.ts";
import { readSegment, sendHtml, type Exchange, type Route } from "./exchange.ts";
import { resolveInside } from "../resolveInside.ts";
import { HttpError, notFound } from "./httpError.ts";
import { sendFile } from "./sendFile.ts";

const SCENE_RUNTIME = "/web/scene-runtime.js";
const FILM_RUNTIME = "/web/film-runtime.js";

const openProject = (exchange: Exchange): OpenProject =>
  exchange.cutroom.store.get(readSegment(exchange, 1));

function openAsset(exchange: Exchange): { project: OpenProject; asset: Asset } {
  const project = openProject(exchange);
  const asset = findAsset(project.data, readSegment(exchange, 2));
  if (!asset) throw notFound("no media");
  return { project, asset };
}

/** /media/<project>/<file>, and /media/<project>/__scene.<clip>.html for a scene as a page. */
export const media: Route = (exchange) => {
  const sceneClip = exchange.segments[2]?.match(/^__scene\.(\w+)\.html$/)?.[1];
  if (sceneClip) return sendScene(exchange, sceneClip);
  const folder = path.join(openProject(exchange).dir, "media");
  sendFile(exchange, resolveInside(folder, exchange.segments.slice(2).join("/")));
};

function sendScene(exchange: Exchange, clipId: string): void {
  const { cutroom, query, response } = exchange;
  const { slug, data, scenes } =
    cutroom.exporter.snapshot(readSegment(exchange, 1), query.get("snap")) ?? openProject(exchange);
  const clip = data.clips.find(({ id }) => id === clipId);
  const source = scenes[clip?.src ?? ""];
  if (!clip || source === undefined) throw notFound("no such scene");
  const fonts = data.assets
    .filter(({ kind }) => kind === "font")
    .map(({ family = "", file }) => ({ family, url: `/media/${slug}/${file}` }));
  const html = buildScene({
    source,
    props: clip.props,
    config: {
      width: data.width,
      height: data.height,
      fps: data.fps,
      dur: clip.dur * (clip.speed || 1) + (clip.in || 0),
      moments: momentsOf(data, clip),
    },
    fonts,
    runtimeUrl: SCENE_RUNTIME,
  });
  sendHtml(response, html);
}

/** /film/<project>/<film>/<path>: a page that lives elsewhere, with our clock added to it. */
export const film: Route = (exchange) => {
  const { project, asset } = openAsset(exchange);
  if (asset.kind !== "film" || !asset.root) throw notFound("no such film");
  if (!exchange.cutroom.filmFolders.allows(project.dir, asset.root)) {
    throw new HttpError(403, "This film page was never imported on this computer.");
  }
  const relative = exchange.segments.slice(3).join("/");
  const file = resolveInside(asset.root, relative);
  if (relative !== asset.page) return sendFile(exchange, file, { cache: "max-age=60" });
  sendHtml(exchange.response, addScript(fs.readFileSync(file, "utf8"), FILM_RUNTIME));
};

export function addScript(html: string, source: string): string {
  const script = `<script src="${source}"></script>`;
  const head = /<head\b[^>]*>/i;
  const place = head.test(html) ? head : /^(\s*<!doctype[^>]*>)?/i;
  return html.replace(place, (match) => match + script);
}

/** /plate/<project>/<clip>?f=12: a video clip at a frame, or with ?t=1.5 at a second of its file. */
export const plate: Route = async (exchange) => {
  const { cutroom, query } = exchange;
  const clipId = readSegment(exchange, 2);
  const frame = Math.max(0, Number(query.get("f")) || 0);
  const plates = cutroom.exporter
    .snapshot(readSegment(exchange, 1), query.get("snap"))
    ?.plates.get(clipId);
  const sourceTime = query.has("t") ? Math.max(0, Number(query.get("t")) || 0) : null;
  if (plates) {
    const wanted = sourceTime === null ? frame : plateAt(plates, sourceTime);
    return sendFile(exchange, plateFile(plates, wanted));
  }

  const project = openProject(exchange);
  const clip = requireClip(project, clipId);
  const asset = findAsset(project.data, clip.asset);
  if (!asset) throw notFound("no media");
  const time = sourceTime ?? (clip.in || 0) + (frame / project.data.fps) * (clip.speed || 1);
  sendFile(exchange, await getVideoStill(project, asset, time));
};

export const audio: Route = async (exchange) => {
  const { project, asset } = openAsset(exchange);
  sendFile(exchange, await getAudio(project, asset), { cache: "max-age=3600" });
};

export const peaks: Route = async (exchange) => {
  const { project, asset } = openAsset(exchange);
  sendFile(exchange, await getPeaks(project, asset), { cache: "max-age=3600" });
};

export const thumb: Route = async (exchange) => {
  const { cutroom, query } = exchange;
  const file = await cutroom.preview.thumbnail(
    readSegment(exchange, 1),
    readSegment(exchange, 2),
    Number(query.get("t")) || 0,
    query.get("size") === "large" ? "large" : "small",
  );
  sendFile(exchange, file, { cache: "max-age=3600" });
};

/** What we export, and no page that a shared project may have put next to it. */
const EXPORTED = /\.(mp4|gif|png)$/;

export const renders: Route = (exchange) => {
  if (!EXPORTED.test(exchange.segments.at(-1) ?? "")) throw notFound();
  const folder = path.join(openProject(exchange).dir, "renders");
  sendFile(exchange, resolveInside(folder, exchange.segments.slice(2).join("/")));
};
