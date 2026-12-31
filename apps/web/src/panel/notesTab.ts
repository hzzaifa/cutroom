import type { Note } from "@cutroom/contracts/project";
import { openNoteForm } from "../editor/noteForm.ts";
import { seek } from "../editor/playback.ts";
import { change } from "../editor/project.ts";
import { selectClips } from "../editor/selection.ts";
import { editor, findClip, formatProjectTime } from "../editor/state.ts";
import { h, type Child } from "../lib/dom.ts";
import { emptyState } from "./panelItem.ts";

export function notesTab(): Child[] {
  const notes = editor.project.notes.toSorted(
    (a, b) => Number(a.done) - Number(b.done) || a.t - b.t,
  );
  const pin = ({ currentTarget }: MouseEvent) => openNoteForm(currentTarget as Element);
  return [
    h("div", { class: "row" }, h("button", { class: "button", onclick: pin }, "Pin a note here")),
    notes.map(noteItem),
    !notes.length &&
      emptyState(
        "Pin what you want changed to the moment it happens, then tell your agent to go through your notes.",
      ),
  ];
}

function noteItem(note: Note): HTMLElement {
  const clip = findClip(note.clip);
  const show = () => {
    seek(note.t);
    if (clip) selectClips([clip.id]);
  };
  const button = (label: string, title: string, act: () => void) =>
    h(
      "button",
      {
        title,
        onclick: (event) => {
          event.stopPropagation();
          act();
        },
      },
      label,
    );
  return h(
    "div",
    { class: `note${note.done ? " done" : ""}`, onclick: show },
    h(
      "header",
      {},
      h("time", {}, formatProjectTime(note.t)),
      h("span", { class: "dim grow" }, clip?.name),
      button(note.done ? "Reopen" : "Done", "", () =>
        change({ op: "updateNote", id: note.id, patch: { done: !note.done } }),
      ),
      button("×", "Delete note", () => change({ op: "deleteNote", id: note.id })),
    ),
    h("p", {}, note.text),
    note.reply && h("div", { class: "reply" }, note.reply),
  );
}
