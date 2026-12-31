/* A small driver for headless Chrome over its own debugging protocol. No packages. */
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn } from "node:child_process";
const PLACES = [process.env.CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "C:/Program Files/Google/Chrome/Application/chrome.exe"];
export const CHROME = PLACES.find(f => f && fs.existsSync(f)); const all = new Set();
export async function launch() {
  if (!CHROME) throw new Error("Google Chrome was not found. Install it, or set CHROME to its path.");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cutroom-")), kid = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--force-color-profile=srgb", "--disable-features=Translate", "about:blank"], { stdio: "ignore" });
  all.add(kid); let dead = false; const gone = () => { dead = true; for (const w of wait.values()) w.no(new Error("Chrome closed")); wait.clear(); }; kid.on("exit", () => { gone(); all.delete(kid); fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }, () => {}); });
  const wait = new Map(), subs = new Map(); let n = 0, port;
  for (let i = 0; i < 200 && !port && !dead; i++) { await new Promise(r => setTimeout(r, 50)); try { port = fs.readFileSync(path.join(dir, "DevToolsActivePort"), "utf8").split("\n"); if (!port[1]) port = null; } catch {} }
  if (!port) { kid.kill(); throw new Error("Chrome did not start"); }
  const ws = new WebSocket(`ws://127.0.0.1:${port[0]}${port[1]}`); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error("Could not reach Chrome")); });
  /* sleep can cut this link while Chrome lives on: then nothing would ever answer, so give this Chrome up */
  ws.onclose = ws.onerror = () => { gone(); kid.kill(); };
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { const w = wait.get(d.id); wait.delete(d.id); d.error ? w?.no(new Error(d.error.message)) : w?.ok(d.result); } else subs.get(d.sessionId)?.(d); };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { if (dead || ws.readyState !== 1) return no(new Error("Chrome closed")); const id = ++n, t = setTimeout(() => { if (wait.has(id)) { gone(); kid.kill(); } }, 45000), end = f => v => { clearTimeout(t); f(v); }; wait.set(id, { ok: end(ok), no: end(no) }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  return { get dead() { return dead; }, close() { try { ws.close(); } catch {} kid.kill(); }, drop() { ws.close(); },
    async page(url, w, h, dsf = 1) {
      const { targetId } = await send("Target.createTarget", { url: "about:blank" }), { sessionId: s } = await send("Target.attachToTarget", { targetId, flatten: true }), S = (m, p) => send(m, p, s); let loaded;
      subs.set(s, d => d.method === "Page.loadEventFired" && loaded?.()); await S("Page.enable"); await S("Runtime.enable");
      const pg = { w, h, async size(a, b, k = 1) { pg.w = a; pg.h = b; await S("Emulation.setDeviceMetricsOverride", { width: a, height: b, deviceScaleFactor: k, mobile: false }); },
        async goto(u) { const p = new Promise(r => loaded = r); await S("Page.navigate", { url: u }); await p; },
        async eval(js) { const r = await S("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split("\n")[0] || r.exceptionDetails.exception?.value || r.exceptionDetails.text); return r.result.value; },
        async shot({ format = "jpeg", quality = 95, scale = 1, clip } = {}) { const r = await S("Page.captureScreenshot", { format, ...(format === "jpeg" ? { quality } : {}), optimizeForSpeed: format === "png", clip: { x: 0, y: 0, width: pg.w, height: pg.h, ...clip, scale } }); return Buffer.from(r.data, "base64"); },
        close: () => send("Target.closeTarget", { targetId }).catch(() => {}) };
      await pg.size(w, h, dsf); if (url) await pg.goto(url); return pg;
    } };
}
export const closeAll = () => all.forEach(k => k.kill());
/* one thing at a time */
export const lock = () => { let last = Promise.resolve(); return f => { const r = last.then(f, f); last = r.catch(() => {}); return r; }; };
