import fs from "node:fs";
import path from "node:path";
import { HttpError } from "./http/httpError.ts";

const isInside = (folder: string, file: string): boolean =>
  file === folder || file.startsWith(folder + path.sep);

/** A path from a request or a project, held inside a folder. Links that lead out don't count. */
export function resolveInside(root: string, relative: string): string {
  const file = path.resolve(root, relative);
  const isHeld =
    isInside(root, file) &&
    (!fs.existsSync(file) || isInside(fs.realpathSync(root), fs.realpathSync(file)));
  if (!isHeld) throw new HttpError(403, "outside the folder");
  return file;
}

/** Refuses a folder with links that lead out of it: we would read and write through them. */
export function refuseLinksOut(folder: string): void {
  const root = fs.realpathSync(folder);
  for (const entry of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isSymbolicLink()) continue;
    const link = path.join(entry.parentPath, entry.name);
    if (fs.existsSync(link) && isInside(root, fs.realpathSync(link))) continue;
    throw new Error(`${path.relative(root, link)} is a link to something outside the project.`);
  }
}
