import type { Note } from "@cutroom/contracts/project";
import { createId, snapToFrame } from "../values.ts";
import type { Handlers } from "./handler.ts";

export const noteHandlers: Handlers<"addNote" | "updateNote" | "deleteNote"> = {
  addNote({ project: { data } }, { text, t = 0, clip = null, by = "user" }) {
    const note: Note = {
      id: createId("n"),
      t: snapToFrame(t, data.fps),
      text: String(text),
      clip,
      by,
      done: false,
    };
    data.notes.push(note);
    return note;
  },

  updateNote({ project: { data } }, { id, patch }) {
    const note = data.notes.find((candidate) => candidate.id === id);
    if (!note) throw new Error(`No note "${id}".`);
    const { text, done, reply, t } = patch;
    if (text !== undefined) note.text = text;
    if (done !== undefined) note.done = done;
    if (reply !== undefined) note.reply = reply;
    if (t !== undefined) note.t = t;
    return note;
  },

  deleteNote({ project: { data } }, { id }) {
    data.notes = data.notes.filter((note) => note.id !== id);
  },
};
