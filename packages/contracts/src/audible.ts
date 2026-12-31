import type { Clip, ProjectData } from "./project.ts";

/** The clips that make sound. The preview and the export both follow this. */
export function findAudibleClips(
  project: Pick<ProjectData, "clips" | "tracks" | "assets">,
): Clip[] {
  return project.clips.filter((clip) => {
    const track = project.tracks.find(({ id }) => id === clip.track);
    if (clip.muted || track?.muted) return false;
    if (clip.type === "audio") return true;
    const asset = project.assets.find(({ id }) => id === clip.asset);
    return clip.type === "video" && Boolean(asset?.hasAudio) && !track?.hidden;
  });
}
