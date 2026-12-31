#!/usr/bin/env node
/* cutroom            start the editor and open it in its own window
   cutroom serve      start it without opening a window
   cutroom mcp        what an agent runs: starts the editor if needed and passes messages to it */
import { spawn } from "node:child_process"; import path from "node:path"; import readline from "node:readline";
const cmd = process.argv[2] || "open", port = +process.env.CUTROOM_PORT || 4747, base = `http://127.0.0.1:${port}`, self = path.resolve(import.meta.filename);
const up = async () => { try { const r = await fetch(base + "/api/projects", { signal: AbortSignal.timeout(1500) }); return r.ok; } catch { return false; } };
async function ensure() { if (await up()) return; spawn(process.execPath, [self, "serve"], { detached: true, stdio: "ignore" }).unref(); for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 100)); if (await up()) return; } throw new Error(`Cutroom did not start on port ${port}. Something else may be using it: set CUTROOM_PORT to another number.`); }
if (cmd === "serve") { const { start } = await import("../server/index.mjs"); try { console.log("Cutroom is running at " + await start()); } catch (e) { console.error(e.code === "EADDRINUSE" ? `Port ${port} is in use. Cutroom may already be running at ${base}` : e.message); process.exit(1); } }
else if (cmd === "open") { await ensure(); const { CHROME } = await import("../server/chrome.mjs"); if (CHROME) spawn(CHROME, [`--app=${base}/`, "--window-size=1500,950"], { detached: true, stdio: "ignore" }).unref(); console.log("Cutroom is running at " + base); }
else if (cmd === "mcp") {
  const say = o => process.stdout.write(JSON.stringify(o) + "\n"); let ready = ensure(), left = 0, closed = false; ready.catch(() => {}); const bye = () => closed && !left && process.exit(0);
  readline.createInterface({ input: process.stdin }).on("line", async l => { if (!l.trim()) return; left++; let m; try { m = JSON.parse(l); await ready; const post = () => fetch(base + "/mcp", { method: "POST", headers: { "content-type": "application/json" }, body: l }); const r = await post().catch(async () => { await (ready = ensure()); return post(); }); if (r.status !== 202) say(await r.json()); } catch (e) { if (!m || m.id !== undefined) say({ jsonrpc: "2.0", id: m?.id ?? null, error: { code: m ? -32603 : -32700, message: e.message } }); } left--; bye(); }).on("close", () => { closed = true; bye(); });
}
else { console.error("Use: cutroom [open | serve | mcp]"); process.exit(1); }
