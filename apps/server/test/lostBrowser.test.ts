/** After the computer slept, the link to Chrome is dead but nothing says so. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import type { Browser } from "../src/browser/browser.ts";
import { closeAllChromes, launchChrome } from "../src/browser/chrome.ts";
import { readConfig } from "../src/config.ts";
import { startServer, type RunningServer } from "../src/http/startServer.ts";

const launched: Browser[] = [];
let folder: string;
let server: RunningServer;

beforeAll(async () => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "cutroom-test-"));
  server = await startServer({ ...readConfig(), port: 0, projectsDir: folder }, async () => {
    const browser = await launchChrome();
    launched.push(browser);
    return browser;
  });
});
afterAll(() => {
  server.close();
  closeAllChromes();
  fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

async function post<Answer>(route: string, body: object): Promise<Answer> {
  const response = await fetch(`${server.url}${route}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await response.json()) as Answer;
}

test("previews go on in a new browser when the old one is lost", async () => {
  const size = { width: 320, height: 180 };
  const { slug } = await post<{ slug: string }>("/api/projects", { name: "Lost", ...size });
  const { out } = await post<{ out: [{ id: string }] }>(`/api/p/${slug}/ops`, {
    ops: [{ op: "addClip", clip: { type: "text", text: "Hi", dur: 2 } }],
  });
  const getThumbnail = async (time: number) => {
    const response = await fetch(`${server.url}/thumb/${slug}/${out[0].id}?t=${time}`);
    await response.arrayBuffer();
    return response.status;
  };

  expect(await getThumbnail(0.5)).toBe(200);
  expect(launched).toHaveLength(1);
  launched[0]?.close();
  expect(await getThumbnail(1)).toBe(200);
  expect(launched).toHaveLength(2);
});
