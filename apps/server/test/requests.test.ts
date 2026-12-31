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

test("other pages can link to the editor but not show it inside them", async () => {
  const ask = (dest: string) =>
    new Promise((resolve) => {
      const headers = {
        "sec-fetch-site": "cross-site",
        "sec-fetch-mode": "navigate",
        "sec-fetch-dest": dest,
      };
      http.get(cutroom.url, { headers }, (response) => resolve(response.statusCode));
    });
  expect(await ask("document")).toBe(200);
  expect(await ask("iframe")).toBe(403);
  const { headers } = await fetch(cutroom.url);
  expect(headers.get("content-security-policy")).toContain("frame-ancestors 'self'");
});

test("a project opens at its own address, and leads back to the start page", async () => {
  await cutroom.call("create_project", { name: "Coffee" });
  const open = await fetch(`${cutroom.url}/p/coffee`, { redirect: "manual" });
  const own = `http://coffee.localhost:${cutroom.port}`;
  expect(open.headers.get("location")).toBe(`${own}/p/coffee`);
  const back = await fetch(`${own}/`, { redirect: "manual" });
  expect(back.headers.get("location")).toBe(`${cutroom.url}/`);
});

test("preferences are in the page, and can't break out of their element", async () => {
  const body = JSON.stringify({ name: "theme", value: "</script><script>alert(1)" });
  await fetch(`${cutroom.url}/api/preferences`, { method: "POST", body });
  const page = await (await fetch(cutroom.url)).text();
  expect(page).toContain('id="preferences"');
  expect(page).not.toContain("<script>alert(1)");
  const unknown = await fetch(`${cutroom.url}/api/preferences`, {
    method: "POST",
    body: JSON.stringify({ name: "other", value: "x" }),
  });
  expect(unknown.status).toBe(400);
});

test("only files of the editor are served", async () => {
  const response = await fetch(`${cutroom.url}/web/..%2f..%2fpackage.json`);
  expect(response.status).toBeGreaterThanOrEqual(400);
  expect((await fetch(`${cutroom.url}/web/scene-runtime.js`)).status).toBe(200);
});
