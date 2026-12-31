import fs from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { startTestCutroom, type TestCutroom } from "./support/cutroom.ts";

/** As the tools describe it: tracks go by their names. */
interface DescribedClip {
  id: string;
  track: string;
  start: number;
  dur: number;
  props?: Record<string, unknown>;
}

interface DescribedProject {
  tracks: { name: string }[];
  clips: DescribedClip[];
}

interface WrittenScene {
  clip: string;
  layers: unknown[];
  problems: string[];
}

let cutroom: TestCutroom;

beforeAll(async () => {
  cutroom = await startTestCutroom();
});
afterAll(() => cutroom.close());

const getProject = () => cutroom.call<DescribedProject>("get_project");

test("tools are listed with their arguments", async () => {
  const { tools } = await cutroom.send<{ tools: { inputSchema: { type: string } }[] }>(
    "tools/list",
  );
  expect(tools).toHaveLength(35);
  for (const { inputSchema } of tools) expect(inputSchema.type).toBe("object");
});

test("clips never overlap on a track, and split, ripple and undo add up", async () => {
  await cutroom.call("create_project", { name: "Edit" });
  const [one, two] = await cutroom.call<[DescribedClip, DescribedClip]>("add_clips", {
    clips: [
      { text: "One", dur: 2 },
      { text: "Two", dur: 2 },
    ],
  });
  expect(two.start).toBe(2);

  const [over] = await cutroom.call<[DescribedClip]>("add_clips", {
    clips: [{ text: "Over", start: 1, dur: 2 }],
  });
  const trackNames = (await getProject()).tracks.map(({ name }) => name);
  expect(trackNames.indexOf(over.track)).toBeLessThan(trackNames.indexOf(one.track));

  const half = await cutroom.call<DescribedClip>("split_clip", { id: one.id, at: 0.5 });
  expect(half).toMatchObject({ start: 0.5, dur: 1.5 });

  const startOf = async (id: string) =>
    (await getProject()).clips.find((clip) => clip.id === id)?.start;
  await cutroom.call("update_clips", {
    updates: [{ id: one.id, set: { dur: 1 }, ripple: true }],
  });
  expect(await startOf(half.id)).toBe(1);
  expect(await startOf(two.id)).toBe(2.5);
  await cutroom.call("delete_clips", { ids: [half.id], ripple: true });
  expect(await startOf(two.id)).toBe(1);

  for (let step = 0; step < 6; step++) await cutroom.call("undo");
  expect((await getProject()).clips).toEqual([]);
});

test("canvas edits change only what they should in the source", async () => {
  await cutroom.call("create_project", { name: "Layers" });
  const html = `<script type="application/json" data-props>{"head":{"type":"text","value":"Hello"}}</script>
<!-- <div>not me</div> -->
<div data-name="Box" style='color:red;background:url("a;b.png")'>
  <p data-name="Head">{{head}}</p>
  <p>Plain &amp; <br>two</p>
</div>`;
  const { clip, layers } = await cutroom.call<WrittenScene>("write_scene", {
    name: "s",
    html,
    clip: { dur: 2 },
  });
  expect(layers).toHaveLength(3);

  await cutroom.call("edit_layers", {
    scene: "s",
    clip,
    layers: [
      { n: 1, text: "Changed" },
      { n: 2, text: "A < B\nC" },
      { n: 0, style: { color: "blue", translate: "10px 0" } },
    ],
  });
  const { html: edited } = await cutroom.call<{ html: string }>("get_scene", { name: "s" });
  for (const part of [
    "{{head}}",
    "<p>A &lt; B<br>C</p>",
    "color: blue",
    "a;b.png",
    "translate: 10px 0",
    "<!-- <div>not me</div> -->",
  ]) {
    expect(edited).toContain(part);
  }
  expect((await getProject()).clips[0]?.props?.head).toBe("Changed");

  const message = await cutroom.callExpectingError("edit_layers", {
    scene: "s",
    layers: [{ n: 0, text: "x" }],
  });
  expect(message).toMatch(/holds other elements/);
});

test("mistakes in a scene are reported", async () => {
  await cutroom.call("create_project", { name: "Broken" });
  const { problems } = await cutroom.call<WrittenScene>("write_scene", {
    name: "s",
    html: `<img src="nope.png"><script>scene.onFrame(() => missing())</script>`,
    clip: { dur: 1 },
  });
  expect(problems).toContainEqual(expect.stringContaining("missing"));
  expect(problems).toContainEqual(expect.stringContaining("nope.png"));
});

test("a scene file that changes on disk shows up, and can be undone", async () => {
  await cutroom.call("create_project", { name: "Disk" });
  await cutroom.call("write_scene", { name: "s", html: "<p>one</p>", clip: { dur: 1 } });
  const getScene = () => cutroom.call<{ html: string; file: string }>("get_scene", { name: "s" });
  const { file } = await getScene();
  /* The first write has to settle, or the two look like one. */
  await sleep(300);
  fs.writeFileSync(file, "<p>two</p>");
  await vi.waitFor(async () => expect((await getScene()).html).toContain("two"), 3000);
  await cutroom.call("undo");
  expect(fs.readFileSync(file, "utf8")).toBe("<p>one</p>");
});
