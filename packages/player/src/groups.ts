/** Clips drawn inside another clip, so that its effects, masks and time work on all of them at once. */
import type { Clip, ProjectData } from "@cutroom/contracts/project";
import { hasValue, valueAt } from "./keyframes.ts";

/** More than anybody needs, and an end to groups that contain each other. */
const MAX_DEPTH = 16;

type Clips = Pick<ProjectData, "clips">;

/** The groups a clip is in, from the nearest to the outermost. */
export function groupsOf({ clips }: Clips, clip: Clip): Clip[] {
  const groups: Clip[] = [];
  for (let next = clip.group; next && groups.length < MAX_DEPTH;) {
    const group = clips.find(({ id, type }) => id === next && type === "group");
    if (!group) break;
    groups.push(group);
    next = group.group;
  }
  return groups;
}

/** The project's time as it is inside a group: slowed, frozen or reversed by the group's `time`. */
export function timeInside(group: Clip, time: number): number {
  return hasValue(group, "time") ? group.start + valueAt(group, "time", time - group.start) : time;
}
