/* Lets the editor drive a finished "film" page: any page that answers ?render=0,1,2 by drawing each frame and posting it to /frame/N.
   The page's own loop runs untouched. We only hand it the frame number we want and hold its upload until we want another. */
(() => {
  let want = 0, wake = null, waiting = [], err = null, last = -1, out = null;
  const g = URLSearchParams.prototype.get, frames = { [Symbol.iterator]: () => ({ next: () => ({ value: want, done: false }) }), length: 1 };
  URLSearchParams.prototype.get = function (k) { return k === "render" ? { split: () => ({ map: () => frames }) } : g.call(this, k); };
  const keep = c => { if (!out || out.width !== c.width || out.height !== c.height) { out = document.createElement("canvas"); out.width = c.width; out.height = c.height; } const x = out.getContext("2d"); x.clearRect(0, 0, out.width, out.height); x.drawImage(c, 0, 0); };
  HTMLCanvasElement.prototype.toBlob = function (cb) { keep(this); queueMicrotask(() => cb(new Blob(["x"]))); };
  if (window.OffscreenCanvas) OffscreenCanvas.prototype.convertToBlob = function () { keep(this); return Promise.resolve(new Blob(["x"])); };
  const real = window.fetch, fail = m => { err = new Error(m); waiting.splice(0).forEach(w => w.no(err)); };
  window.fetch = function (u, o) {
    const p = typeof u === "string" ? u : u.url, m = p.match(/^\/frame\/(\d+)/);
    if (m) { last = +m[1]; const w = waiting; waiting = []; for (const x of w) last === want || x.f === last ? x.ok(out) : waiting.push(x); return last !== want ? Promise.resolve(new Response("ok")) : new Promise(r => wake = () => r(new Response("ok"))); }
    if (p === "/error") { fail(String(o?.body)); return new Promise(() => {}); }
    if (p === "/done") return Promise.resolve(new Response("ok"));
    return real.apply(this, arguments);
  };
  window.__film = { seek(f) { if (err) return Promise.reject(err); if (f === last && f === want) return Promise.resolve(out); want = f; const p = new Promise((ok, no) => waiting.push({ f, ok, no })); if (wake) { const w = wake; wake = null; w(); } return p; },
    info() { const F = window.FILM || {}, beat = F.beat || 1, marks = []; const add = (o, k) => { for (const [n, v] of Object.entries(o || {})) if (typeof v === "number" && v >= 0) marks.push({ label: n, t: v * k }); };
      add(F.T, 1); if (F.at && typeof F.at === "object") add(F.at, F.bpm || F.beats ? beat : 1);
      const fps = F.fps || 30, frames = F.frames || Math.round((F.seconds || 10) * fps), end = frames / fps; return { width: F.width || out?.width, height: F.height || out?.height, fps, frames, marks: marks.filter(m => m.t <= end + .01).sort((a, b) => a.t - b.t) }; } };
})();
