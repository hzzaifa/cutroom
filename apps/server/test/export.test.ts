import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import type { Asset } from "@cutroom/contracts/project";
import { startTestCutroom, type TestCutroom } from "./support/cutroom.ts";
import {
  findPeak,
  findSound,
  FRAME_COUNTER_SCENE,
  HEIGHT,
  readFrames,
  readSamples,
  SAMPLE_RATE,
  WIDTH,
} from "./support/decode.ts";

const SIZE = { width: WIDTH, height: HEIGHT, fps: 30 };

let cutroom: TestCutroom;

beforeAll(async () => {
  cutroom = await startTestCutroom();
});
afterAll(() => cutroom.close());

async function exportVideo(): Promise<string> {
  const { state, error, file } = await cutroom.call<{
    state: string;
    error?: string;
    file: string;
  }>("render");
  expect(state, error).toBe("done");
  return file;
}

test("every frame is the right one, across cuts, trims and speed", async () => {
  await cutroom.call("create_project", { name: "Frames", ...SIZE });
  const { problems } = await cutroom.call<{ problems: string[] }>("write_scene", {
    name: "counter",
    html: FRAME_COUNTER_SCENE,
    clip: { start: 0, dur: 2 },
  });
  expect(problems).toEqual([]);
  await cutroom.call("add_clips", {
    clips: [
      { type: "scene", src: "counter", start: 2, dur: 1, in: 1 },
      { type: "scene", src: "counter", start: 3, dur: 1, speed: 2 },
    ],
  });

  const frames = readFrames(await exportVideo());
  const expected = Array.from({ length: 120 }, (_, index) => {
    if (index < 60) return index;
    return index < 90 ? 30 + index - 60 : (index - 90) * 2;
  });
  expect(frames.map(({ number }) => number)).toEqual(expected);
  for (const [index, { dotX }] of frames.slice(0, 60).entries()) {
    expect(Math.abs(dotX - (index / 60) * WIDTH), `dot in frame ${index}`).toBeLessThanOrEqual(4);
  }
});

test("video clips keep their frames", async () => {
  const { folder } = await cutroom.call<{ folder: string }>("get_project", { project: "frames" });
  const renders = path.join(folder, "renders");
  const [video = ""] = fs.readdirSync(renders);
  await cutroom.call("create_project", { name: "Plates", ...SIZE });
  const asset = await cutroom.call<Asset>("import_media", { path: path.join(renders, video) });
  expect(asset.w).toBe(WIDTH);
  await cutroom.call("add_clips", { clips: [{ asset: asset.id, start: 0.5, in: 0.5, dur: 1 }] });

  const numbers = readFrames(await exportVideo()).map(({ number }) => number);
  expect(numbers).toHaveLength(45);
  expect(numbers.slice(15)).toEqual(Array.from({ length: 30 }, (_, index) => index + 15));
});

test("footage runs backwards and freezes, also when a group bends its time", async () => {
  const { media } = await cutroom.call<{ media: Asset[] }>("get_project", { project: "plates" });
  const [asset] = media;
  const project = "backwards";
  await cutroom.call("create_project", { name: project, ...SIZE });
  await cutroom.call("import_media", {
    path: path.join(
      (await cutroom.call<{ folder: string }>("get_project", { project: "plates" })).folder,
      "media",
      asset?.file ?? "",
    ),
  });
  const time = [
    { t: 0, v: 1.5 },
    { t: 1, v: 0.5, ease: "linear" },
    { t: 1.5, v: 0.5 },
  ];
  const [, group] = await cutroom.call<[unknown, { id: string }]>("add_clips", {
    clips: [
      { asset: asset?.name, start: 0, dur: 1.5, keyframes: { time } },
      { type: "group", start: 1.5, dur: 1, time: 0.5 },
    ],
  });
  await cutroom.call("add_clips", {
    clips: [{ asset: asset?.name, start: 1.5, dur: 1, group: group.id }],
  });

  const numbers = readFrames(await exportVideo()).map(({ number }) => number);
  expect(numbers).toEqual([
    ...Array.from({ length: 30 }, (_, index) => 45 - index),
    ...Array.from({ length: 15 }, () => 15),
    ...Array.from({ length: 30 }, () => 15),
  ]);
});

/** A short, flat click a quarter of a second in. */
const CLICK = `const buffer = ctx.createBuffer(1, 2400, 48000);
buffer.getChannelData(0).fill(0.8);
const source = ctx.createBufferSource();
source.buffer = buffer;
source.connect(out);
source.start(0.25);`;

test("sound lands on time and at the right volume", async () => {
  await cutroom.call("create_project", { name: "Sound", ...SIZE });
  await cutroom.call("add_clips", {
    clips: [{ type: "shape", start: 0, dur: 4, fill: "#333" }],
  });
  const click = await cutroom.call<{ id: string; peak: number }>("write_sound", {
    name: "click",
    dur: 1,
    code: CLICK,
    clip: { start: 1, volume: 0.5 },
  });
  expect(click.peak).toBeCloseTo(0.8, 2);
  await cutroom.call("add_clips", {
    clips: [
      { type: "audio", asset: click.id, start: 2, in: 0.2 },
      {
        ...{ type: "audio", asset: click.id, start: 3 },
        keyframes: {
          volume: [
            { t: 0, v: 0 },
            { t: 0.2, v: 0.25, ease: "linear" },
          ],
        },
      },
    ],
  });

  const samples = readSamples(await exportVideo());
  expect(Math.abs(samples.length / SAMPLE_RATE - 4)).toBeLessThan(0.05);
  expect(Math.abs(findSound(samples, 0, 0.15) - 1.25)).toBeLessThan(0.012);
  expect(Math.abs(findSound(samples, 1.6, 0.15) - 2.05)).toBeLessThan(0.012);
  const ratio = findPeak(samples, 1.2, 1.4) / findPeak(samples, 2, 2.2);
  expect(Math.abs(ratio - 0.5)).toBeLessThan(0.12);
  const quiet = findPeak(samples, 3.2, 3.4) / findPeak(samples, 2, 2.2);
  expect(Math.abs(quiet - 0.25)).toBeLessThan(0.06);
});
