import { applyOperations } from "../editor/project.ts";
import { editor } from "../editor/state.ts";
import { h, query } from "../lib/dom.ts";
import { toast, toastError } from "../lib/toast.ts";

/** Opens a scene's source over the canvas. */
export async function openCodeEditor(name: string): Promise<void> {
  const panel = query("#code");
  let html: string;
  try {
    ({ html } = await editor.api.scene(name));
  } catch (error) {
    toastError(error);
    return;
  }
  const field = h("textarea", { value: html, spellcheck: false, "aria-label": "Scene source" });
  const close = () => {
    panel.hidden = true;
    panel.textContent = "";
  };
  const save = () => {
    applyOperations([{ op: "writeScene", name, html: field.value }], { label: `Edit ${name}` })
      .then(() => toast("Saved"))
      .catch(() => {});
  };
  field.onkeydown = (event) => {
    event.stopPropagation();
    if (event.key === "Escape") close();
    if (event.key === "Tab") {
      event.preventDefault();
      /* The only way to insert text that keeps the field's own undo. */
      document.execCommand("insertText", false, "  ");
    }
    if (event.key === "s" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      save();
    }
  };
  panel.replaceChildren(
    h(
      "header",
      {},
      h("b", {}, `${name}.html`),
      h("span", { class: "grow" }),
      h("button", { class: "button", onclick: save }, "Save"),
      h("button", { class: "button", onclick: close }, "Close"),
    ),
    field,
  );
  panel.hidden = false;
  field.focus();
}
