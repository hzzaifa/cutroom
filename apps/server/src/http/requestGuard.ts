import type { IncomingHttpHeaders } from "node:http";
import { HttpError } from "./httpError.ts";
import { findSite, type Site } from "./sites.ts";

/**
 * Answers only this computer, and each of our addresses only to its own pages. Without this, any
 * website the person visits could call the server through their browser.
 */
export function guardRequest(headers: IncomingHttpHeaders, port: number): Site {
  const { host, origin } = headers;
  const site = findSite(host, port);
  if (!site) throw new HttpError(403, "wrong host");
  if (origin && origin !== `http://${host}`) throw new HttpError(403, "wrong origin");

  const from = headers["sec-fetch-site"];
  const isOurs = from === undefined || from === "same-origin" || from === "none";
  /* A link may lead here from anywhere. Being shown inside another page is not a link. */
  const isLink =
    headers["sec-fetch-mode"] === "navigate" && headers["sec-fetch-dest"] === "document";
  if (!isOurs && !isLink) throw new HttpError(403, "another site");
  return site;
}
