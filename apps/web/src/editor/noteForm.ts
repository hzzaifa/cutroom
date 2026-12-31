import { h, query } from "../lib/dom.ts";
import { closePopover, openPopover } from "../lib/popover.ts";
import { toast } from "../lib/toast.ts";
import { applyOperations } from "./project.ts";
import { editor, formatProjectTime, selectedClips } from "./state.ts";

/** Asks what should change at this moment, and pins it there for the agent. */
export function openNoteForm(
  anchor: Pick<Element, "getBoundingClientRect"> = query("#timeline .note-button"),
): void {
  const [clip] = selectedClips();
  const { time } = editor;
  const field = h("textarea", { class: "area", placeholder: "What should change here?" });

  const save = async () => {
    const text = field.value.trim();
    if (!text) return;
    await applyOperations([{ op: "addNote", t: time, text, clip: clip?.id }], { label: "Note" });
    closePopover();
    toast("Pinned. Ask your agent to go through your notes.");
  };
  const submit = () => {
    save().catch(() => {});
  };
  field.onkeydown = (event) => {
    event.stopPropagation();
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    submit();
  };
  const place = clip ? ` on ${clip.name}` : "";
  openPopover(
    anchor,
    h("h2", {}, `Note at ${formatProjectTime(time)}${place}`),
    field,
    h(
      "div",
      { class: "row note-actions" },
      h("button", { class: "button", onclick: submit }, "Pin note"),
    ),
  );
}
