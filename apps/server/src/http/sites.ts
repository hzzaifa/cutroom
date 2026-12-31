/**
 * Scenes are code, and may come from somebody else. So each project has an address of its own,
 * such as http://my-video.localhost:4747, and the browser keeps its scenes away from the rest.
 * Only the main address, http://127.0.0.1:4747, reaches all projects and the agent's tools.
 */
import { isSlug } from "../projects/values.ts";

/** Which address was asked for: a project's own, or the main one. */
export interface Site {
  project: string | null;
}

export const projectUrl = (baseUrl: string, slug: string): string =>
  `http://${slug}.localhost:${new URL(baseUrl).port}`;

/** Undefined when it is not an address of ours. */
export function findSite(host: string | undefined, port: number): Site | undefined {
  if (host === `127.0.0.1:${port}` || host === `localhost:${port}`) return { project: null };
  const ending = `.localhost:${port}`;
  if (!host?.endsWith(ending)) return undefined;
  const project = host.slice(0, -ending.length);
  return isSlug(project) ? { project } : undefined;
}
