import type { IncomingHttpHeaders } from "node:http";
import { HttpError } from "./httpError.ts";

/**
 * Answers only this computer and only our own pages. Without this, any website the person visits
 * could call the server through their browser.
 */
export function guardRequest(headers: IncomingHttpHeaders, port: number): void {
  const ownHosts = [`localhost:${port}`, `127.0.0.1:${port}`];
  if (!ownHosts.includes(headers.host ?? "")) throw new HttpError(403, "wrong host");
  const { origin } = headers;
  if (origin && !ownHosts.some((host) => origin === `http://${host}`)) {
    throw new HttpError(403, "wrong origin");
  }
  const isCrossSite = headers["sec-fetch-site"] === "cross-site";
  if (isCrossSite && headers["sec-fetch-mode"] !== "navigate") {
    throw new HttpError(403, "cross-site");
  }
}
