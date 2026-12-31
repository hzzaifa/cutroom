/** Projects that somebody prepared to reach outside their folder. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ProjectStore } from "./projectStore.ts";
import { saveVersion } from "./versions.ts";

let folder: string;
let store: ProjectStore;

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "cutroom-strange-"));
  store = new ProjectStore(path.join(folder, "projects"));
});
afterEach(() => {
  store.close();
  vi.restoreAllMocks();
  fs.rmSync(folder, { recursive: true, force: true });
});

const CLIP = { id: "c1", type: "audio", name: "", track: "t1", start: 0, dur: 1 };

function plant(slug: string, changes: object): string {
  const dir = path.join(folder, "projects", slug);
  fs.mkdirSync(dir, { recursive: true });
  const lists = { tracks: [], clips: [], assets: [], notes: [], markers: [] };
  const data = { name: slug, width: 100, height: 100, fps: 30, duration: 1, ...lists, ...changes };
  fs.writeFileSync(path.join(dir, "project.json"), JSON.stringify(data));
  return dir;
}

test.each([
  ["media outside the project", { assets: [{ id: "m1", kind: "image", file: "../../secret" }] }],
  ["a media id that is a path", { assets: [{ id: "../m1", kind: "image", file: "a.png" }] }],
  ["a clip id that is a path", { clips: [{ ...CLIP, id: "../c1" }] }],
  ["text for a number", { clips: [{ ...CLIP, speed: "1,movie=/etc/hosts" }] }],
  ["markup for a size", { width: '"><img src=x onerror=alert(1)>' }],
  [
    "text for a keyframe",
    { clips: [{ ...CLIP, keyframes: { volume: [{ t: 0, v: "1:eval=once" }] } }] },
  ],
])("refuses %s", (_what, changes) => {
  plant("strange", changes);
  expect(() => store.get("strange")).toThrow();
});

test("one bad project doesn't hide the others", () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  store.create({ name: "Coffee" });
  plant("strange", { width: "wide" });
  expect(store.list().map(({ slug }) => slug)).toEqual(["coffee"]);
});

test("a change can't point media outside the project either", () => {
  const { slug } = store.create({ name: "Coffee" });
  const asset = { kind: "image", name: "x", file: "../project.json" } as const;
  expect(() => store.commit(slug, [{ op: "addAsset", asset }])).toThrow("media folder");
  expect(store.get(slug).data.assets).toEqual([]);
});

test("old versions that lie about where they are don't get other files deleted", () => {
  const precious = path.join(folder, "precious.json");
  fs.writeFileSync(precious, "{}");
  const dir = plant("strange", {});
  fs.mkdirSync(path.join(dir, "versions"));
  for (let n = 0; n < 30; n++) {
    const version = { id: "x/../../../../precious", name: "", at: 0, automatic: true };
    fs.writeFileSync(path.join(dir, "versions", `${n}.json`), JSON.stringify(version));
  }
  saveVersion(store.get("strange"), "New", true);
  expect(fs.existsSync(precious)).toBe(true);
});

test("a version can't write scenes outside the project", () => {
  const { slug, dir, data } = store.create({ name: "Coffee" });
  fs.mkdirSync(path.join(dir, "versions"));
  const version = { id: "v1", name: "Old", at: 1, data, scenes: { "../../../out": "<p>" } };
  fs.writeFileSync(path.join(dir, "versions", "1-v1.json"), JSON.stringify(version));
  expect(() => store.restoreVersion(slug, "Old", "user")).toThrow("Bad scene name");
  expect(fs.existsSync(path.join(folder, "out.html"))).toBe(false);
});
