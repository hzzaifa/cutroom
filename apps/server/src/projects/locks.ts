import type { ProjectData } from "@cutroom/contracts/project";
import type { SceneSources } from "./openProject.ts";

interface State {
  data: ProjectData;
  scenes: SceneSources;
}

/** A person locks a track to keep it as it is. Throws when an agent's change would touch one. */
export function checkLocks(before: State, after: State): void {
  for (const track of before.data.tracks.filter(({ locked }) => locked)) {
    const refuse = (what: string) => {
      throw new Error(
        `"${track.name}" is locked, and this would change ${what}. Leave it, or ask the person to unlock it. Nothing was changed.`,
      );
    };
    const now = after.data.tracks.find(({ id }) => id === track.id);
    if (JSON.stringify(now) !== JSON.stringify(track)) refuse("the track");

    const clipsOf = ({ data }: State) => data.clips.filter((clip) => clip.track === track.id);
    const [old, current] = [clipsOf(before), clipsOf(after)];
    for (const clip of old) {
      const same = current.find(({ id }) => id === clip.id);
      if (JSON.stringify(same) !== JSON.stringify(clip)) refuse(`the clip "${clip.name}"`);
      const scene = clip.src ?? "";
      if (before.scenes[scene] !== after.scenes[scene]) refuse(`the scene "${scene}"`);
    }
    if (current.length !== old.length) refuse("what is on it");
  }
}
