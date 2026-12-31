import http from "node:http";
import { afterAll, beforeAll, expect, test } from "vitest";
import { startTestCutroom, type TestCutroom } from "./support/cutroom.ts";

let cutroom: TestCutroom;

beforeAll(async () => {
  cutroom = await startTestCutroom();
});
afterAll(() => cutroom.close());

const EVIL = { origin: "https://evil.example" };

test("other websites can't read or change anything", async () => {
  const read = await fetch(`${cutroom.url}/api/projects`, { headers: EVIL });
  expect(read.status).toBe(403);
  const write = await fetch(`${cutroom.url}/mcp`, { method: "POST", headers: EVIL, body: "{}" });
  expect(write.status).toBe(403);
});

test("a name that points at this computer doesn't get in either", async () => {
  /* fetch doesn't allow another Host header. */
  const status = await new Promise((resolve) => {
    const headers = { host: "evil.example" };
    http.get(`${cutroom.url}/api/projects`, { headers }, (response) => {
      resolve(response.statusCode);
    });
  });
  expect(status).toBe(403);
});

test("only files of the editor are served", async () => {
  const response = await fetch(`${cutroom.url}/web/..%2f..%2fpackage.json`);
  expect(response.status).toBeGreaterThanOrEqual(400);
  expect((await fetch(`${cutroom.url}/web/scene-runtime.js`)).status).toBe(200);
});
