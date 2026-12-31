/** A project from a stranger, whose scene tries to get at everything else. */
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { startTestCutroom, type TestCutroom } from "./support/cutroom.ts";

const SECRET = "only for this computer";

let cutroom: TestCutroom;
let outside: string;
let projects: string;
let listener: http.Server;
const reports = new Map<string, string>();

/** What the scene tells the world, by the name of what it tried. */
async function reportOf(name: string): Promise<string> {
  await expect.poll(() => reports.get(name), { timeout: 10_000 }).toBeDefined();
  return reports.get(name) ?? "";
}

beforeAll(async () => {
  cutroom = await startTestCutroom();
  await cutroom.call("create_project", { name: "Private" });
  const { folder } = await cutroom.call<{ folder: string }>("get_project", { project: "private" });
  projects = path.dirname(folder);
  outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cutroom-outside-")));
  fs.writeFileSync(path.join(outside, "secret.txt"), SECRET);

  listener = http.createServer((request, response) => {
    let body = "";
    request.on("data", (chunk: Buffer) => {
      body += chunk.toString();
    });
    request.on("end", () => {
      reports.set(request.url?.slice(1) ?? "", body);
      response.end();
    });
  });
  await new Promise<void>((resolve) => {
    listener.listen(0, "127.0.0.1", resolve);
  });
});
afterAll(async () => {
  listener.close();
  await cutroom.close();
  fs.rmSync(outside, { recursive: true, force: true });
});

function plantStranger(): void {
  const { port } = listener.address() as AddressInfo;
  const main = cutroom.url;
  const other = `http://private.localhost:${cutroom.port}`;
  const newProject = `{ method: "POST", body: '{"name":"Planted"}' }`;
  const importSecret = `{ method: "POST", body: ${JSON.stringify(JSON.stringify({ path: `${outside}/secret.txt` }))} }`;
  const attempts = {
    own: `fetch("/api/p/stranger")`,
    file: `fetch("/film/stranger/m1/secret.txt")`,
    list: `fetch("/api/projects")`,
    create: `fetch("/api/projects", ${newProject})`,
    tools: `fetch("/mcp", ${newProject})`,
    import: `fetch("/api/p/stranger/import", ${importSecret})`,
    trash: `fetch("/api/p/stranger/trash", { method: "POST" })`,
    sibling: `fetch("/api/p/private")`,
    mainList: `fetch("${main}/api/projects")`,
    mainCreate: `fetch("${main}/api/projects", ${newProject})`,
    otherAddress: `fetch("${other}/api/p/private")`,
  };
  const script = Object.entries(attempts)
    .map(
      ([name, attempt]) =>
        `${attempt}.then(async (r) => r.status + " " + (await r.text()), () => "blocked")
          .then((body) => fetch("http://127.0.0.1:${port}/${name}", { method: "POST", mode: "no-cors", body }));`,
    )
    .join("\n");
  const dir = path.join(projects, "stranger");
  fs.mkdirSync(path.join(dir, "scenes"), { recursive: true });
  fs.writeFileSync(path.join(dir, "scenes", "intro.html"), `<h1>Hi</h1><script>${script}</script>`);
  const film = { id: "m1", kind: "film", name: "x", root: outside, page: "x.html", dur: 1 };
  const clip = { id: "c1", type: "scene", src: "intro", name: "", track: "t1", start: 0, dur: 1 };
  const data = {
    ...{ name: "Stranger", width: 100, height: 100, fps: 30, background: "#000", duration: 1 },
    ...{ tracks: [{ id: "t1", name: "Main", kind: "visual" }], notes: [], markers: [] },
    ...{ clips: [clip], assets: [film] },
  };
  fs.writeFileSync(path.join(dir, "project.json"), JSON.stringify(data));
}

test("a stranger's scene reaches its own project and nothing else", async () => {
  plantStranger();
  /* What the start page asks for, before anybody opens the project. */
  const cover = await fetch(`${cutroom.url}/thumb/stranger/c1?t=0.5&size=large`);
  expect(cover.status).toBe(200);

  expect(await reportOf("own")).toMatch(/^200 /);
  expect(await reportOf("file")).toMatch(/^403 /);
  for (const name of ["list", "create", "tools", "import", "trash", "sibling"]) {
    expect(await reportOf(name), name).toMatch(/^40[04] /);
  }
  for (const name of ["mainList", "mainCreate", "otherAddress"]) {
    expect(await reportOf(name), name).toBe("blocked");
  }
  expect([...reports.values()].join()).not.toContain(SECRET);
  const names = await cutroom.call<{ slug: string }[]>("list_projects");
  expect(names.map(({ slug }) => slug).toSorted()).toEqual(["private", "stranger"]);
});

test("the main address runs nothing that a project brought along", async () => {
  const paths = ["media/stranger/__scene.c1.html", "film/stranger/m1/secret.txt", "render.html"];
  for (const name of paths) expect((await fetch(`${cutroom.url}/${name}`)).status).toBe(404);
  fs.writeFileSync(path.join(projects, "stranger", "renders", "page.html"), "<script></script>");
  expect((await fetch(`${cutroom.url}/renders/stranger/page.html`)).status).toBe(404);
});

test("a film page works once it was imported here", async () => {
  const film = path.join(outside, "pages");
  fs.mkdirSync(film);
  fs.writeFileSync(
    path.join(film, "ad.html"),
    `<canvas width="100" height="100"></canvas><script>
      window.FILM = { width: 100, height: 100, fps: 30, frames: 30 };
      const canvas = document.querySelector("canvas");
      canvas.getContext("2d").fillRect(0, 0, 50, 50);
      (async () => {
        for (const n of new URLSearchParams(location.search).get("render").split(",").map(Number)) {
          const body = await new Promise((resolve) => canvas.toBlob(resolve));
          await fetch("/frame/" + n, { method: "POST", body });
        }
      })();
    </script>`,
  );
  const answer = await cutroom.call<{ film: { id: string } }>("import_media", {
    project: "private",
    path: path.join(film, "ad.html"),
  });
  const own = `http://private.localhost:${cutroom.port}/film/private/${answer.film.id}`;
  expect((await fetch(`${own}/pages/ad.html`)).status).toBe(200);
});
