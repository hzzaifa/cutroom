import fs from "node:fs";
import path from "node:path";
import { HttpError, notFound } from "./httpError.ts";
import type { Exchange } from "./exchange.ts";

const CONTENT_TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  woff2: "font/woff2",
  woff: "font/woff",
  ttf: "font/ttf",
  otf: "font/otf",
  mp4: "video/mp4",
  mov: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  wav: "audio/wav",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
};

/** A path from a request, held inside a folder. */
export function resolveInside(root: string, relative: string): string {
  const file = path.resolve(root, relative);
  if (file !== root && !file.startsWith(root + path.sep)) {
    throw new HttpError(403, "outside the folder");
  }
  return file;
}

export interface ByteRange {
  start: number;
  end: number;
}

/** Reads a Range header. Null when there is none, "invalid" when it lies outside the file. */
export function parseRange(header: string | undefined, size: number): ByteRange | "invalid" | null {
  const match = header?.match(/^bytes=(\d*)-(\d*)$/);
  if (!match || (!match[1] && !match[2])) return null;
  const range = match[1]
    ? { start: Number(match[1]), end: match[2] ? Math.min(size - 1, Number(match[2])) : size - 1 }
    : { start: Math.max(0, size - Number(match[2])), end: size - 1 };
  return range.start > range.end ? "invalid" : range;
}

/** Sends a file, or the part that was asked for. Video players ask for parts to seek. */
export function sendFile(
  { request, response }: Pick<Exchange, "request" | "response">,
  file: string,
  { cache = "no-cache" } = {},
): void {
  const stats = fs.statSync(file, { throwIfNoEntry: false });
  if (!stats?.isFile()) throw notFound();
  const { size } = stats;

  const range = parseRange(request.headers.range, size);
  if (range === "invalid") {
    response.writeHead(416, { "content-range": `bytes */${size}` });
    response.end();
    return;
  }
  const { start, end } = range ?? { start: 0, end: size - 1 };
  const extension = path.extname(file).slice(1).toLowerCase();
  response.writeHead(range ? 206 : 200, {
    "content-type": CONTENT_TYPES[extension] ?? "application/octet-stream",
    "cache-control": cache,
    "accept-ranges": "bytes",
    "content-length": end - start + 1,
    ...(range ? { "content-range": `bytes ${start}-${end}/${size}` } : {}),
  });
  if (request.method === "HEAD" || !size) {
    response.end();
    return;
  }
  fs.createReadStream(file, { start, end })
    .on("error", () => response.destroy())
    .pipe(response);
}
