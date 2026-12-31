import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ClipInput, ClipPatch } from "@cutroom/contracts/operations";
import type { ServerEvent } from "@cutroom/contracts/events";
import { afterEach, beforeEach, expect, test } from "vitest";
import { ProjectStore } from "./projectStore.ts";
import { listVersions } from "./versions.ts";

let folder: string;
let store: ProjectStore;

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "cutroom-store-"));
  store = new ProjectStore(path.join(folder, "projects"));
});
afterEach(() => {
  store.close();
  fs.rmSync(folder, { recursive: true, force: true });
});

const SCENE = "<!doctype html><h1>Hello</h1>";

test("a copy has the scenes but not the exports, and changes by itself", () => {
  const { slug, dir } = store.create({ name: "Coffee" });
  store.commit(slug, [{ op: "writeScene", name: "intro", html: SCENE }]);
  fs.writeFileSync(path.join(dir, "renders", "old.mp4"), "");

  const copy = store.duplicate(slug);
  expect(copy.data.name).toBe("Coffee copy");
  expect(copy.scenes).toEqual({ intro: SCENE });
  expect(fs.readdirSync(path.join(copy.dir, "renders"))).toEqual([]);

  store.commit(copy.slug, [{ op: "updateProject", patch: { name: "Tea" } }]);
  expect(store.get(slug).data.name).toBe("Coffee");
  expect(store.duplicate(slug).slug).not.toBe(copy.slug);
});

test("a removed project is gone from the list, and open editors hear of it", async () => {
  const { slug } = store.create({ name: "Coffee" });
  const events: ServerEvent[] = [];
  store.subscribe((_target, event) => events.push(event));
  const trash = path.join(folder, "trash");

  await store.remove(slug, async (dir) => fs.renameSync(dir, trash));
  expect(store.list()).toEqual([]);
  expect(fs.existsSync(path.join(trash, "project.json"))).toBe(true);
  expect(events).toEqual([{ type: "removed" }]);
});

test("a project that could not be removed is still there", async () => {
  const { slug } = store.create({ name: "Coffee" });
  const fail = () => Promise.reject(new Error("no Trash here"));
  await expect(store.remove(slug, fail)).rejects.toThrow("no Trash here");
  expect(store.get(slug).data.name).toBe("Coffee");
});

test("an agent can't change a locked track, whichever way it tries", () => {
  const { slug } = store.create({ name: "Coffee" });
  const [clip] = store.commit(slug, [{ op: "addClip", clip: { type: "shape", dur: 2 } }]);
  store.commit(slug, [{ op: "updateTrack", id: "Main", patch: { locked: true } }]);
  const before = structuredClone(store.get(slug).data);

  const asAgent = { by: "agent" } as const;
  const { id } = clip;
  const unlock = { op: "updateTrack", id: "Main", patch: { locked: false } } as const;
  const change = { op: "updateClip", id, patch: { x: 5 } } as const;
  expect(() => store.commit(slug, [change], asAgent)).toThrow("locked");
  expect(() => store.commit(slug, [unlock, change], asAgent)).toThrow("locked");
  expect(() => store.commit(slug, [{ op: "deleteClips", ids: [id] }], asAgent)).toThrow("locked");
  expect(() => store.travel(slug, "undo", "agent")).toThrow("locked");
  expect(store.get(slug).data).toEqual(before);

  store.commit(slug, [{ op: "addClip", clip: { type: "shape" } }], asAgent);
  store.commit(slug, [unlock]);
  store.commit(slug, [change], asAgent);
  expect(store.get(slug).data.clips.find((other) => other.id === id)?.x).toBe(5);
});

test("a version is saved before an agent begins, and going back can be undone", () => {
  const { slug, dir } = store.create({ name: "Coffee" });
  store.commit(slug, [{ op: "addClip", clip: { type: "shape", name: "Mine" } }]);
  store.commit(slug, [{ op: "addClip", clip: { type: "shape" } }], { by: "agent" });
  store.commit(slug, [{ op: "addClip", clip: { type: "shape" } }], { by: "agent" });
  const versions = listVersions({ dir });
  expect(versions).toHaveLength(1);

  store.restoreVersion(slug, versions[0]?.id ?? "", "agent");
  expect(store.get(slug).data.clips.map(({ name }) => name)).toEqual(["Mine"]);
  store.travel(slug, "undo");
  expect(store.get(slug).data.clips).toHaveLength(3);
});

test("a group takes its clips with it, and can't be in itself", () => {
  const { slug } = store.create({ name: "Coffee" });
  const add = (clip: ClipInput) => store.commit(slug, [{ op: "addClip", clip }])[0];
  const outer = add({ type: "group", dur: 4 });
  const inner = add({ type: "group", start: 1, dur: 2, group: outer.id });
  const text = add({ type: "text", start: 1.5, dur: 1, group: inner.id });
  const update = (id: string, patch: ClipPatch) =>
    store.commit(slug, [{ op: "updateClip", id, patch }]);

  update(outer.id, { start: 3 });
  const startOf = (id: string) => store.get(slug).data.clips.find((clip) => clip.id === id)?.start;
  expect([startOf(inner.id), startOf(text.id)]).toEqual([4, 4.5]);

  expect(() => update(outer.id, { group: inner.id })).toThrow("circle");
  expect(() => update(inner.id, { group: text.id })).toThrow("circle");
  expect(() => add({ type: "text", group: text.id })).toThrow("not a group");
});
