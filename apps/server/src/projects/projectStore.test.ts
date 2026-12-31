import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ServerEvent } from "@cutroom/contracts/events";
import { afterEach, beforeEach, expect, test } from "vitest";
import { ProjectStore } from "./projectStore.ts";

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
