/** Checks what a project file says before we act on it. It may come from somebody else. */
import path from "node:path";
import type { ProjectData } from "@cutroom/contracts/project";
import { NUMBER_FIELDS } from "./clipPatch.ts";

/** Names that become part of a path. */
const isId = (value: unknown): boolean => typeof value === "string" && /^[\w-]+$/.test(value);

export const isFileName = (value: unknown): boolean =>
  typeof value === "string" && value !== "" && value !== ".." && path.basename(value) === value;

/** Numbers end up in ffmpeg's filters, where text could ask for something else. */
function checkNumbers(owner: string, values: object, fields: string[]): void {
  for (const field of fields) {
    const value = (values as Record<string, unknown>)[field];
    if (value == null || Number.isFinite(value)) continue;
    throw new Error(`"${field}" of ${owner} must be a number.`);
  }
}

export function checkProjectData(data: ProjectData): void {
  const { clips, tracks, assets } = data;
  if (![clips, tracks, assets].every(Array.isArray)) {
    throw new Error("clips, tracks and assets must be lists.");
  }
  checkNumbers("the project", data, ["width", "height", "fps", "duration"]);
  for (const asset of assets) {
    if (!isId(asset.id)) throw new Error(`Bad media id: ${asset.id}`);
    if (asset.file !== undefined && !isFileName(asset.file)) {
      throw new Error(`Media must be in the project's media folder, not at ${asset.file}`);
    }
    checkNumbers(asset.id, asset, ["dur", "fps", "w", "h", "frames"]);
  }
  for (const clip of clips) {
    if (!isId(clip.id)) throw new Error(`Bad clip id: ${clip.id}`);
    checkNumbers(clip.id, clip, NUMBER_FIELDS);
    for (const frame of Object.values(clip.keyframes ?? {}).flat()) {
      checkNumbers(`a keyframe of ${clip.id}`, frame, ["t", "v"]);
    }
  }
}

export function checkSceneNames(scenes: Record<string, string>): void {
  const bad = Object.keys(scenes).find((name) => !isFileName(name));
  if (bad !== undefined) throw new Error(`Bad scene name: ${bad}`);
}
