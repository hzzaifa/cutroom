import type { PropDefinition, PropValue } from "@cutroom/contracts/project";
import { changeLive } from "../editor/project.ts";
import { editor } from "../editor/state.ts";
import { h, type Child } from "../lib/dom.ts";
import type { ClipEditor } from "./clipPane.ts";
import { colorField, numberField, section, selectField, spaced, textArea } from "./fields.ts";

/** What the scene lets a person change, with this clip's own values. */
export function propsSection({ clip, current }: ClipEditor): Child {
  const definitions = Object.entries(editor.project.scenes[clip.src ?? ""]?.props ?? {});
  if (!definitions.length) return null;

  const field = ([name, definition]: [string, PropDefinition]): Child => {
    const { type, label = name, options = [] } = definition;
    const value = clip.props?.[name] ?? definition.value;
    const set = (next: PropValue) =>
      void changeLive(
        { op: "updateClip", id: clip.id, patch: { props: { [name]: next } } },
        { key: `${clip.id}-prop-${name}`, label: `Change ${name}` },
      );
    switch (type) {
      case "color":
        return spaced(colorField(label, String(value), set));
      case "select":
        return spaced(
          selectField({
            label,
            options: options.map(String),
            value: String(value),
            set,
            isWide: true,
          }),
        );
      case "number":
        return spaced(
          numberField({
            label,
            get: () => Number(current().props?.[name] ?? definition.value),
            set,
            step: definition.step || 1,
            min: definition.min,
            max: definition.max,
            isWide: true,
          }),
        );
      default:
        return [h("div", { class: "label" }, label), textArea(label, String(value), set)];
    }
  };
  return section("Content", definitions.map(field));
}
