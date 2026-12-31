import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { refuseLinksOut, resolveInside } from "./resolveInside.ts";

let folder: string;
let media: string;

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "cutroom-inside-"));
  media = path.join(folder, "media");
  fs.mkdirSync(media);
  fs.writeFileSync(path.join(folder, "secret"), "");
  fs.writeFileSync(path.join(media, "a.png"), "");
});
afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

test("allows files in the folder, also ones that don't exist yet", () => {
  expect(resolveInside(media, "a.png")).toBe(path.join(media, "a.png"));
  expect(resolveInside(media, "b/c.png")).toBe(path.join(media, "b/c.png"));
});

test.each(["../secret", "/etc/passwd", "a/../../media-2/b"])("refuses %s", (file) => {
  expect(() => resolveInside(media, file)).toThrow("outside the folder");
});

test("refuses links that lead out, and allows those that stay in", () => {
  fs.symlinkSync(path.join(media, "a.png"), path.join(media, "in.png"));
  expect(resolveInside(media, "in.png")).toBe(path.join(media, "in.png"));
  expect(() => refuseLinksOut(media)).not.toThrow();

  fs.symlinkSync(path.join(folder, "secret"), path.join(media, "out.png"));
  expect(() => resolveInside(media, "out.png")).toThrow("outside the folder");
  expect(() => refuseLinksOut(media)).toThrow("out.png is a link");
});

test("refuses a link to a file that isn't there yet, which we would create", () => {
  fs.symlinkSync(path.join(folder, "new"), path.join(media, "later.png"));
  expect(() => refuseLinksOut(media)).toThrow("later.png is a link");
});
