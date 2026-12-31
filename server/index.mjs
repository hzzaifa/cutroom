/* The local server: the editor, live updates, media, exports, and the MCP endpoint. Listens on this computer only. */
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { spawn } from "node:child_process";
import * as store from "./store.mjs"; import * as media from "./media.mjs"; import * as rend from "./render.mjs"; import { build, describe } from "./scene.mjs"; import { handle } from "./mcp.mjs"; import { closeAll } from "./chrome.mjs";
const WEB = path.join(store.ROOT, "web"), PORT = +process.env.CUTROOM_PORT || 4747;
const TYPE = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", avif: "image/avif", woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", otf: "font/otf", mp4: "video/mp4", mov: "video/mp4", m4v: "video/mp4", webm: "video/webm", wav: "audio/wav", mp3: "audio/mpeg", m4a: "audio/mp4" };
class Http extends Error { constructor(c, m) { super(m); this.code = c; } }
const inside = (root, rel) => { const f = path.resolve(root, rel); if (f !== root && !f.startsWith(root + path.sep)) throw new Http(403, "outside the folder"); return f; };
function file(q, r, f, { cache = "no-cache", type } = {}) {
  let s; try { s = fs.statSync(f); } catch { throw new Http(404, "not found"); } if (!s.isFile()) throw new Http(404, "not found");
  const h = { "content-type": type || TYPE[path.extname(f).slice(1).toLowerCase()] || "application/octet-stream", "cache-control": cache, "accept-ranges": "bytes" }, m = q.headers.range?.match(/^bytes=(\d*)-(\d*)$/); let a = 0, b = s.size - 1;
  if (m && (m[1] || m[2])) { if (m[1]) { a = +m[1]; if (m[2]) b = Math.min(b, +m[2]); } else a = Math.max(0, s.size - m[2]); if (a > b) { r.writeHead(416, { "content-range": `bytes */${s.size}` }); return r.end(); } h["content-range"] = `bytes ${a}-${b}/${s.size}`; }
  h["content-length"] = b - a + 1; r.writeHead(h["content-range"] ? 206 : 200, h); if (q.method === "HEAD" || !s.size) return r.end(); fs.createReadStream(f, { start: a, end: b }).on("error", () => r.destroy()).pipe(r);
}
const body = async (q, max = 32e6) => { const b = []; let n = 0; for await (const c of q) { n += c.length; if (n > max) throw new Http(413, "too large"); b.push(c); } return Buffer.concat(b); }, json = async q => { try { return JSON.parse(await body(q) || "{}"); } catch (e) { throw e instanceof Http ? e : new Http(400, "bad JSON"); } };
const send = (r, o, c = 200) => { r.writeHead(c, { "content-type": "application/json" }); r.end(JSON.stringify(o)); };
const reveal = f => spawn(process.platform === "darwin" ? "open" : "xdg-open", process.platform === "darwin" ? ["-R", f] : [path.dirname(f)], { stdio: "ignore", detached: true }).unref();

async function route(q, r) {
  /* only this computer, and only our own pages: stops other websites from calling in */
  const host = q.headers.host || "", origin = q.headers.origin, own = [`localhost:${port}`, `127.0.0.1:${port}`]; if (!own.includes(host)) throw new Http(403, "wrong host"); if (origin && !own.some(o => origin === "http://" + o)) throw new Http(403, "wrong origin"); if (["cross-site"].includes(q.headers["sec-fetch-site"]) && q.headers["sec-fetch-mode"] !== "navigate") throw new Http(403, "cross-site");
  const u = new URL(q.url, "http://x"), S = u.pathname.split("/").slice(1).map(decodeURIComponent), Q = u.searchParams, post = q.method === "POST";
  if (S[0] === "mcp") { if (!post) { r.writeHead(405, { allow: "POST" }); return r.end(); } const m = await json(q), out = Array.isArray(m) ? (await Promise.all(m.map(handle))).filter(Boolean) : await handle(m); if (!out || (Array.isArray(out) && !out.length)) { r.writeHead(202); return r.end(); } return send(r, out); }
  if (S[0] === "" || (S[0] === "p" && S.length <= 2)) return file(q, r, path.join(WEB, "index.html")); if (S[0] === "render.html") return file(q, r, path.join(WEB, "render.html")); if (S[0] === "web") return file(q, r, inside(WEB, S.slice(1).join("/"))); if (S[0] === "favicon.ico") { r.writeHead(204); return r.end(); }
  if (S[0] === "media") {
    const p = store.get(S[1]), m = S[2]?.match(/^__scene\.(\w+)\.html$/);
    if (m) { const snap = rend.snaps.get(Q.get("snap")), data = snap?.data || p.data, scenes = snap?.scenes || p.scenes, c = data.clips.find(c => c.id === m[1]); if (!c || scenes[c.src] == null) throw new Http(404, "no such scene");
      const html = build({ src: scenes[c.src], props: c.props, conf: { width: data.width, height: data.height, fps: data.fps, dur: c.dur * (c.speed || 1) + (c.in || 0) }, fonts: data.assets.filter(a => a.kind === "font").map(a => ({ family: a.family, url: `/media/${S[1]}/${a.file}` })) }); r.writeHead(200, { "content-type": TYPE.html, "cache-control": "no-store" }); return r.end(html); }
    return file(q, r, inside(path.join(p.dir, "media"), S.slice(2).join("/")));
  }
  if (S[0] === "film") { const a = store.findAsset(store.get(S[1]), S[2]); if (a?.kind !== "film") throw new Http(404, "no such film"); const rel = S.slice(3).join("/"), f = inside(a.root, rel); if (rel !== a.page) return file(q, r, f, { cache: "max-age=60" }); const html = fs.readFileSync(f, "utf8"), tag = `<script src="/web/film-runtime.js"></script>`; r.writeHead(200, { "content-type": TYPE.html, "cache-control": "no-store" }); return r.end(/<head\b[^>]*>/i.test(html) ? html.replace(/<head\b[^>]*>/i, m => m + tag) : html.replace(/^(\s*<!doctype[^>]*>)?/i, m => m + tag)); }
  if (S[0] === "plate") { const snap = rend.snaps.get(Q.get("snap")), f = Math.max(0, +Q.get("f") || 0), pl = snap?.plates[S[2]]; if (pl) return file(q, r, path.join(pl.dir, String(Math.min(f, pl.n - 1)).padStart(5, "0") + ".jpg")); const p = store.get(S[1]), c = p.data.clips.find(c => c.id === S[2]); if (!c) throw new Http(404, "no clip"); return file(q, r, await media.still(p, store.findAsset(p, c.asset), (c.in || 0) + f / p.data.fps * (c.speed || 1))); }
  if (S[0] === "audio" || S[0] === "peaks") { const p = store.get(S[1]), a = store.findAsset(p, S[2]); if (!a) throw new Http(404, "no media"); return file(q, r, await (S[0] === "audio" ? media.audioOf : media.peaks)(p, a), { cache: "max-age=3600" }); }
  if (S[0] === "thumb") return file(q, r, await rend.thumb(S[1], S[2], +Q.get("t") || 0), { cache: "max-age=3600" });
  if (S[0] === "renders") return file(q, r, inside(path.join(store.get(S[1]).dir, "renders"), S.slice(2).join("/")));
  if (S[0] !== "api") throw new Http(404, "not found");
  if (S[1] === "connect") return send(r, { command: `claude mcp add --scope user cutroom -- node "${path.join(store.ROOT, "bin", "cutroom.mjs")}" mcp` });
  if (S[1] === "projects") return post ? send(r, store.view(store.create(await json(q)))) : send(r, store.list());
  if (S[1] !== "p") throw new Http(404, "not found"); const slug = S[2], p = store.get(slug), what = S[3];
  if (!what) return send(r, store.view(p));
  if (what === "events") { r.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" }); const w = e => r.write(`data: ${JSON.stringify(e)}\n\n`); w({ type: "hello", project: store.view(p), agent: Date.now() - store.ui.seen < 6e5 }); store.ui.slug = slug; const off = store.onEvent((s, e) => (s === slug || s === "*") && w(e)), beat = setInterval(() => r.write(":\n\n"), 2e4); q.on("close", () => { off(); clearInterval(beat); }); return; }
  if (what === "scene" && !post) { const src = p.scenes[Q.get("name")]; if (src == null) throw new Http(404, "no such scene"); return send(r, { name: Q.get("name"), html: src, layers: describe(src) }); }
  if (what === "renders" && !post) { const d = path.join(p.dir, "renders"), live = [...rend.jobs.values()].filter(j => j.slug === slug); return send(r, [...live.filter(j => j.state === "running").map(rend.pub), ...fs.readdirSync(d).filter(f => !live.some(j => j.name === f && j.state === "running")).map(f => ({ name: f, state: "done", size: fs.statSync(path.join(d, f)).size, at: fs.statSync(path.join(d, f)).mtimeMs })).sort((a, b) => b.at - a.at)]); }
  if (!post) throw new Http(405, "use POST");
  if (what === "upload") { const name = path.basename(Q.get("name") || "file"), t = path.join(p.dir, "cache", "up-" + Date.now() + "-" + Math.random().toString(36).slice(2)); await new Promise((ok, no) => { const w = fs.createWriteStream(t); q.pipe(w).on("finish", ok).on("error", no); q.on("aborted", () => no(new Error("upload stopped"))); }); try { return send(r, await media.addFile(slug, t, { name, by: "user", move: true })); } finally { fs.rmSync(t, { force: true }); } }
  const b = await json(q);
  if (what === "ops") return send(r, { out: store.commit(slug, b.ops, { by: "user", label: b.label, key: b.key }), rev: p.rev });
  if (what === "undo" || what === "redo") return send(r, { ok: store.travel(slug, what) });
  if (what === "ui") { Object.assign(store.ui, { slug, playhead: +b.playhead || 0, selection: b.selection || [], layer: b.layer || null }); return send(r, {}); }
  if (what === "import") return send(r, await importPath(slug, b.path, { by: "user" }));
  if (what === "render") return send(r, rend.pub(rend.startRender(slug, b)));
  if (what === "cancel") { const j = rend.jobs.get(b.id); if (j) j.cancelled = true; return send(r, {}); }
  if (what === "reveal") { const f = inside(path.join(p.dir, "renders"), b.name); if (!fs.existsSync(f)) throw new Http(404, "That file is gone."); reveal(f); return send(r, {}); }
  throw new Http(404, "not found");
}
export async function importPath(slug, f, { by, root } = {}) { f = path.resolve(String(f || "").trim().replace(/^~(?=\/)/, os.homedir())); if (!fs.existsSync(f)) throw new Error(`There is no file at ${f}`); return /\.html?$/i.test(f) ? media.addFilm(slug, f, { by, root, inspect: rend.inspectFilm(slug) }) : { asset: await media.addFile(slug, f, { by }) }; }

let port = PORT;
export function start() { return new Promise((ok, no) => { const s = http.createServer((q, r) => route(q, r).catch(e => { if (r.headersSent) return r.destroy(); send(r, { error: e.message }, e.code >= 400 && e.code < 600 ? e.code : 400); })); s.requestTimeout = 0; s.on("error", no); s.listen(PORT, "127.0.0.1", () => { port = s.address().port; rend.cfg.base = `http://127.0.0.1:${port}`; ok(rend.cfg.base); }); for (const k of ["SIGINT", "SIGTERM"]) process.on(k, () => { closeAll(); process.exit(0); }); process.on("exit", closeAll); }); }
