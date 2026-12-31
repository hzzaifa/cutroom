import type { IncomingMessage, ServerResponse } from "node:http";
import type { Cutroom } from "../cutroom.ts";
import { HttpError, notFound } from "./httpError.ts";

const MAX_BODY = 32e6;

/** One request with its answer, and what is needed to give it. */
export interface Exchange {
  cutroom: Cutroom;
  request: IncomingMessage;
  response: ServerResponse;
  /** The project whose own address was asked for. Null at the main address. */
  site: string | null;
  /** The parts of the path, decoded. */
  segments: string[];
  query: URLSearchParams;
}

export type Route = (exchange: Exchange) => Promise<void> | void;

export function readSegment({ segments }: Exchange, index: number): string {
  const segment = segments[index];
  if (!segment) throw notFound();
  return segment;
}

export function sendJson(response: ServerResponse, value: unknown, status = 200): void {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(value));
}

/** A page built for this request. */
export function sendHtml(response: ServerResponse, html: string): void {
  response.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(html);
}

export async function readJson<Body>(request: IncomingMessage): Promise<Body> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, "too large");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString() || "{}") as Body;
  } catch {
    throw new HttpError(400, "bad JSON");
  }
}

/** Sends the browser to another address of ours. */
export function redirect(response: ServerResponse, url: string): void {
  response.writeHead(302, { location: url, "cache-control": "no-store" });
  response.end();
}

export function requirePost(request: IncomingMessage): void {
  if (request.method !== "POST") throw new HttpError(405, "use POST");
}
