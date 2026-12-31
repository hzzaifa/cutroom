import type { Track } from "@cutroom/contracts/project";
import { change } from "../editor/project.ts";
import { editor } from "../editor/state.ts";
import { blurOnEnter, h } from "../lib/dom.ts";
import { iconButton, type IconName } from "../lib/icons.ts";
import { openTrackMenu } from "../menus/trackMenu.ts";
import { drawClip } from "./clipElement.ts";

export function trackRow(track: Track): HTMLElement {
  const clips = editor.project.clips.filter((clip) => clip.track === track.id);
  const isOff = track.kind === "audio" ? track.muted : track.hidden;
  const canDelete = !clips.length && editor.project.tracks.length > 1;
  const name = nameField(track);
  return h(
    "div",
    { class: `track-row ${track.kind}${isOff ? " off" : ""}`, "data-track": track.id },
    h(
      "div",
      {
        class: "track-header",
        oncontextmenu: (event) => openTrackMenu(event, track, () => name.select()),
      },
      name,
      canDelete &&
        iconButton("trash", "Remove this empty track", () =>
          change({ op: "deleteTrack", id: track.id }),
        ),
      lockButton(track),
      onOffButton(track),
    ),
    h(
      "div",
      { class: "lane" },
      clips.map((clip) => drawClip(clip, track)),
    ),
  );
}

function nameField({ id, name }: Track): HTMLInputElement {
  const field = h("input", {
    value: name,
    spellcheck: false,
    "aria-label": "Track name",
    onchange: () => change({ op: "updateTrack", id, patch: { name: field.value } }),
    onkeydown: blurOnEnter,
  });
  return field;
}

/** Nobody can change what is on a locked track, and agents can't unlock it. */
const lockButton = ({ id, locked = false }: Track): HTMLElement =>
  iconButton(
    locked ? "lock" : "unlock",
    locked ? "Unlock" : "Lock, also for agents",
    () => change({ op: "updateTrack", id, patch: { locked: !locked } }),
    locked ? "" : "when-near",
  );

/** Sound tracks are muted, and the others are hidden. */
function onOffButton({ id, kind, muted = false, hidden = false }: Track): HTMLElement {
  const [iconName, title, patch]: [IconName, string, { muted?: boolean; hidden?: boolean }] =
    kind === "audio"
      ? [muted ? "mute" : "sound", muted ? "Unmute" : "Mute", { muted: !muted }]
      : [hidden ? "eyeOff" : "eye", hidden ? "Show" : "Hide", { hidden: !hidden }];
  return iconButton(iconName, title, () => change({ op: "updateTrack", id, patch }));
}
