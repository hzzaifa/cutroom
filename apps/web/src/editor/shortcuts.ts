import { emit } from "./events.ts";
import { deleteSelection, duplicateSelection, run, splitAtPlayhead, travel } from "./actions.ts";
import { openNoteForm } from "./noteForm.ts";
import { pause, seek, togglePlayback } from "./playback.ts";
import { selectClips, stepOut } from "./selection.ts";
import { toggleSidePanels } from "./sidePanels.ts";
import { openShortcutList } from "../topBar/shortcutList.ts";
import { clipEnd, editor, frameLength, isLoaded } from "./state.ts";

type Shortcut = (event: KeyboardEvent) => void;

const TYPING = "input:not([type=range]), textarea, select, [contenteditable]";

const stepFrames =
  (direction: 1 | -1): Shortcut =>
  ({ shiftKey }) => {
    pause();
    seek(editor.time + direction * frameLength() * (shiftKey ? 10 : 1));
  };

const jumpToCut = (direction: 1 | -1) => () => {
  const edges = editor.project.clips.flatMap((clip) => [clip.start, clipEnd(clip)]);
  const cuts = [...new Set([0, ...edges])].toSorted((a, b) => a - b);
  const slack = frameLength() / 2;
  const cut =
    direction < 0
      ? cuts.findLast((time) => time < editor.time - slack)
      : cuts.find((time) => time > editor.time + slack);
  if (cut !== undefined) seek(cut);
};

const deleteWithKey: Shortcut = ({ shiftKey }) =>
  run(() => deleteSelection({ ripple: shiftKey }))();

const SHORTCUTS: Record<string, Shortcut> = {
  " ": togglePlayback,
  arrowleft: stepFrames(-1),
  arrowright: stepFrames(1),
  arrowup: jumpToCut(-1),
  arrowdown: jumpToCut(1),
  home: () => seek(0),
  end: () => seek(editor.project.duration),
  s: run(splitAtPlayhead),
  n: () => openNoteForm(),
  backspace: deleteWithKey,
  delete: deleteWithKey,
  escape: stepOut,
  "=": () => emit("zoom", 1.25),
  "+": () => emit("zoom", 1.25),
  "-": () => emit("zoom", 0.8),
  "?": openShortcutList,
};

/** With ⌘, or Ctrl. */
const COMMAND_SHORTCUTS: Record<string, Shortcut> = {
  z: ({ shiftKey }) => travel(shiftKey ? "redo" : "undo"),
  d: run(duplicateSelection),
  "\\": toggleSidePanels,
  a: () => selectClips(editor.project.clips.map(({ id }) => id)),
};

export function initShortcuts(): void {
  addEventListener("keydown", (event) => {
    if (!isLoaded()) return;
    if (event.target instanceof Element && event.target.closest(TYPING)) return;
    const shortcuts = event.metaKey || event.ctrlKey ? COMMAND_SHORTCUTS : SHORTCUTS;
    const shortcut = shortcuts[event.key.toLowerCase()];
    if (!shortcut) return;
    event.preventDefault();
    shortcut(event);
  });
}
