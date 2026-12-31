import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

const styles = fs.readFileSync(path.join(import.meta.dirname, "../styles/themes.css"), "utf8");
const picker = fs.readFileSync(path.join(import.meta.dirname, "theme.ts"), "utf8");

const page = fs.readFileSync(path.join(import.meta.dirname, "../../index.html"), "utf8");

const themes = new Map(
  [...styles.matchAll(/\[data-theme="(\w+)"\] \{([^}]*)\}/g)].map(([, name, body = ""]) => [
    name,
    new Set([...body.matchAll(/--([\w-]+):/g)].map(([, token]) => token)),
  ]),
);

test("the picker offers exactly the themes that exist", () => {
  const offered = [...picker.matchAll(/^ {2}\["(\w+)", "\w+"\]/gm)].map(([, name]) => name);
  expect(offered.toSorted()).toEqual([...themes.keys()].toSorted());
});

test("no theme forgets a colour", () => {
  const all = new Set([...themes.values()].flatMap((tokens) => [...tokens]));
  /* A theme may leave these to the hues that all themes share. */
  const hues = ["scene", "text", "image", "video", "film", "audio", "shape", "group"];
  for (const hue of hues) all.delete(hue);
  for (const [name, tokens] of themes) {
    expect(
      [...all].filter((token) => !tokens.has(token)),
      name,
    ).toEqual([]);
  }
});

test("the page starts with the same themes that the picker falls back to", () => {
  const [, light] = /SYSTEM_LIGHT: Theme = "(\w+)"/.exec(picker) ?? [];
  const [, dark] = /SYSTEM_DARK: Theme = "(\w+)"/.exec(picker) ?? [];
  expect(page).toContain(`isDark ? "${dark}" : "${light}"`);
});
