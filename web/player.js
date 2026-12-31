/* Draws a project at any moment. The editor and the exporter run this same file.
   mode "edit": keep up with playback, never block.   mode "render": wait until every pixel is right. */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const EASE = { linear: x => x, in: x => x ** 3, out: x => 1 - (1 - x) ** 3, inOut: x => x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2, back: x => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2, hold: x => x < 1 ? 0 : 1 };
export const ENTER = ["fade", "rise", "drop", "left", "right", "pop", "blur", "wipe"];
export const valueAt = (c, k, t, base) => { const f = c.keyframes?.[k]; if (!f?.length) return c[k] ?? base; if (t <= f[0].t) return f[0].v; for (let i = 1; i < f.length; i++) if (t < f[i].t) { const a = f[i - 1], b = f[i]; return a.v + (b.v - a.v) * (EASE[b.ease] || EASE.inOut)((t - a.t) / (b.t - a.t)); } return f.at(-1).v; };
const el = (tag, css, parent) => { const e = document.createElement(tag); if (css) e.style.cssText = css; parent?.append(e); return e; };
const strip = c => JSON.stringify([c.type, c.asset, c.src, c.props]);

export class Player {
  constructor(root, { mode = "edit", snap = "" } = {}) { this.root = root; this.mode = mode; this.snap = snap; this.nodes = new Map(); this.t = 0; this.playing = false; this.only = null; root.style.position = "relative"; root.style.overflow = "hidden"; this.fontCss = el("style", "", document.head); }
  load(p) {
    this.p = p; this.assets = new Map(p.assets.map(a => [a.id, a])); this.root.style.width = p.width + "px"; this.root.style.height = p.height + "px"; this.root.style.background = p.background;
    const css = p.assets.filter(a => a.kind === "font").map(a => `@font-face{font-family:"${a.family}";src:url("/media/${p.slug}/${encodeURIComponent(a.file)}");font-weight:100 900;font-display:block}`).join(""); if (css !== this.css) { this.css = this.fontCss.textContent = css; this.fonts = Promise.all([...document.fonts].map(f => f.load().catch(() => {}))); }
    const vis = p.tracks.filter(t => t.kind === "visual"); this.clips = p.clips.filter(c => c.type !== "audio").map(c => ({ c, z: vis.length - vis.findIndex(t => t.id === c.track), hidden: vis.find(t => t.id === c.track)?.hidden }));
    for (const [id, n] of this.nodes) if (!p.clips.some(c => c.id === id)) { n.wrap.remove(); this.nodes.delete(id); }
  }
  key(c) { return strip(c) + (c.type === "scene" ? this.p.scenes[c.src]?.hash : "") + (c.type === "scene" ? `${this.p.width}x${this.p.height}@${this.p.fps}` : "") + (this.css || ""); }
  node(c) {
    let n = this.nodes.get(c.id); const key = this.key(c); if (n?.key === key) return n;
    if (!n) { n = { wrap: el("div", "position:absolute;inset:0;display:grid;place-items:center;visibility:hidden;transform-origin:50% 50%", this.root) }; n.wrap.dataset.clip = c.id; this.nodes.set(c.id, n); }
    n.key = key; const old = n.api, api = this.make(c, n.wrap); api.box.style.visibility = old ? "hidden" : ""; n.next = api;
    /* a changed scene takes the old one's place only when it can draw, so edits don't flash */
    n.ready = api.ready.then(() => { if (n.next !== api) { api.box.remove(); return n.ready; } old?.box.remove(); n.old && n.old !== old && n.old.box.remove(); api.box.style.visibility = ""; n.api = api; n.next = null; }, e => { if (n.next === api) { old?.box.remove(); n.api = api; api.error = e.message; } });
    if (this.mode === "edit") n.ready.then(() => this.seek(this.t)); return n;
  }
  make(c, wrap) {
    const p = this.p, a = this.assets.get(c.asset), full = "position:absolute;inset:0;width:100%;height:100%;border:0;display:block", q = `rev=${p.scenes[c.src]?.hash || ""}${this.snap ? "&snap=" + this.snap : ""}`;
    if (c.type === "scene") {
      const f = el("iframe", full + ";background:transparent;pointer-events:none;color-scheme:normal"), api = { box: f, errors: () => f.contentWindow?.__cr?.errors || [], frame: f };
      api.ready = new Promise((ok, no) => { f.onload = () => { const s = f.contentWindow?.__cr; s ? s.ready.then(ok, no) : no(new Error("scene did not load")); }; }); let last;
      f.src = `/media/${p.slug}/__scene.${c.id}.html?${q}&k=${encodeURIComponent(JSON.stringify(c.props || {}).length + "." + Math.random().toString(36).slice(2, 7))}`; wrap.append(f);
      api.draw = (t, cl) => { const s = f.contentWindow?.__cr; if (!s) return; if (api.dur !== cl.dur) { api.dur = cl.dur; s.conf({ dur: cl.dur * (cl.speed || 1) + (cl.in || 0) }); last = null; } if (last === t) return; last = t; return s.seek(t); }; return api;
    }
    if (c.type === "film") {
      const box = el("div", full), cv = el("canvas", "width:100%;height:100%;object-fit:contain;display:block", box), f = el("iframe", `position:absolute;left:0;top:0;width:${a.w || 640}px;height:${a.h || 640}px;border:0;opacity:0;pointer-events:none`, box); let last = -1, busy = false, want;
      const paint = s => { if (!s) return; if (cv.width !== s.width || cv.height !== s.height) { cv.width = s.width; cv.height = s.height; } cv.getContext("2d").drawImage(s, 0, 0); }; f.src = `/film/${p.slug}/${a.id}/${a.page}?render=0`; wrap.append(box);
      const go = async n => { const s = await f.contentWindow.__film.seek(n); paint(s); };
      return { box, frame: f, ready: new Promise((ok, no) => { f.onload = () => f.contentWindow?.__film ? go(0).then(ok, no) : no(new Error("film page did not load")); }), draw: (t, cl) => { const n = clamp(Math.floor(t * (a.fps || 30) + 1e-3), 0, (a.frames || 1) - 1); if (n === last) return; last = n; if (this.mode === "render") return go(n); want = n; if (busy) return; busy = true; (async () => { while (want !== null) { const k = want; want = null; await go(k).catch(() => {}); } busy = false; })(); } };
    }
    const box = el("div", "position:relative;overflow:hidden", wrap), src = a && `/media/${p.slug}/${encodeURIComponent(a.file)}`;
    if (c.type === "image") { const i = el("img", "width:100%;height:100%;display:block", box); i.src = src; return { box, ready: i.decode().catch(() => { throw new Error("could not load " + a.name); }), draw: (t, cl) => { this.size(box, cl, a); i.style.objectFit = cl.fit || "contain"; } }; }
    if (c.type === "video") {
      if (this.mode === "render") { const i = el("img", "width:100%;height:100%;display:block", box); let last; return { box, ready: Promise.resolve(), draw: (t, cl, lt) => { this.size(box, cl, a); i.style.objectFit = cl.fit || "contain"; const u = `/plate/${p.slug}/${c.id}?${this.snap ? "snap=" + this.snap + "&" : ""}f=${Math.round(lt * p.fps)}`; if (u === last) return; last = i.src = u; return i.decode(); } }; }
      const v = el("video", "width:100%;height:100%;display:block", box); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = src;
      return { box, ready: new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error("Chrome can't play " + a.name)); }), stop: () => v.pause(), draw: (t, cl) => { this.size(box, cl, a); v.style.objectFit = cl.fit || "contain"; v.playbackRate = clamp(cl.speed || 1, .1, 10); if (this.playing) { if (v.paused) { v.currentTime = t; v.play().catch(() => {}); } else if (Math.abs(v.currentTime - t) > .18) v.currentTime = t; } else { v.pause(); if (Math.abs(v.currentTime - t) > .01) v.currentTime = t; } } };
    }
    if (c.type === "shape") return { box, ready: Promise.resolve(), draw: (t, cl) => { this.size(box, cl, { w: 400, h: 400 }); box.style.background = cl.fill || "#ffffff"; } };
    /* text */
    let sig, bits = []; const inner = el("div", "", box); box.style.overflow = "visible";
    return { box, text: inner, ready: this.fonts || Promise.resolve(), draw: (t, cl, lt) => {
      const s = cl.style || {}, k = JSON.stringify([cl.text, s, cl.reveal, cl.w]);
      if (k !== sig) { sig = k; box.style.width = (cl.w || Math.round(p.width * .84)) + "px"; inner.style.cssText = `font-family:"${s.font || "Inter"}",Inter,-apple-system,"Helvetica Neue",Arial,sans-serif;font-size:${s.size || 96}px;font-weight:${s.weight || 700};color:${s.color || "#ffffff"};text-align:${s.align || "center"};line-height:${s.lineHeight || 1.08};letter-spacing:${s.letterSpacing ?? -.02}em;white-space:pre-wrap;text-wrap:balance;overflow-wrap:break-word;${s.shadow ? `text-shadow:${s.shadow};` : ""}${s.uppercase ? "text-transform:uppercase;" : ""}`;
        inner.textContent = ""; bits = []; const host = s.bg ? el("span", `background:${s.bg};padding:${s.padding ?? 12}px ${(s.padding ?? 12) * 1.6}px;border-radius:${s.radius ?? 0}px;-webkit-box-decoration-break:clone;box-decoration-break:clone`, inner) : inner, by = cl.reveal?.by;
        if (!by || by === "none") host.textContent = cl.text; else if (by === "type") { for (const ch of cl.text) { const b = el("span", "", host); b.textContent = ch; bits.push(b); } } else for (const w of cl.text.split(/(\s+)/)) { if (!w) continue; if (/^\s/.test(w)) { host.append(w); continue; } const o = el("span", "display:inline-block;white-space:nowrap", host); for (const x of by === "letters" ? [...w] : [w]) { const b = el("span", "display:inline-block", o); b.textContent = x; bits.push(b); } } }
      const r = cl.reveal; bits.forEach((b, i) => { const at = lt - i * (r.stagger ?? (r.by === "words" ? .08 : .035)); if (r.by === "type") { b.style.opacity = at >= 0 ? 1 : 0; return; } const e = EASE.out(clamp(at / (r.dur || .45))); b.style.opacity = e; b.style.transform = e < 1 ? `translateY(${(1 - e) * .5}em)` : ""; });
    } };
  }
  size(box, c, a) { const p = this.p, own = !c.w && !c.h, k = Math.min(p.width / (a?.w || p.width), p.height / (a?.h || p.height)), cover = own && c.fit === "cover"; box.style.width = (cover || !a?.w ? p.width : c.w || (c.h ? c.h * a.w / a.h : c.type === "shape" ? a.w : a.w * k)) + "px"; box.style.height = (cover || !a?.h ? p.height : c.h || (c.w && c.type !== "shape" ? c.w * a.h / a.w : c.type === "shape" ? a.h : a.h * k)) + "px"; box.style.borderRadius = c.radius ? c.radius + "px" : ""; }
  /* position, keyframes and the ready-made entrances and exits */
  pose(n, c, lt) {
    const w = n.wrap.style, W = this.p.width, H = this.p.height; let x = valueAt(c, "x", lt, 0), y = valueAt(c, "y", lt, 0), s = valueAt(c, "scale", lt, 1), r = valueAt(c, "rotation", lt, 0), o = valueAt(c, "opacity", lt, 1), blur = 0, clip = "";
    for (const [m, out] of [[c.enter, 0], [c.exit, 1]]) { if (!m?.type) continue; const d = Math.min(m.dur || .5, c.dur), k = out ? (c.dur - lt) / d : lt / d; if (k >= 1) continue; const e = EASE.out(clamp(k)), q = 1 - e; if (m.type !== "wipe") o *= m.type === "pop" ? clamp(k * 3) : e;
      if (m.type === "rise") y += q * H * .06 * (out ? -1 : 1); if (m.type === "drop") y -= q * H * .06 * (out ? -1 : 1); if (m.type === "left") x -= q * W * .12 * (out ? -1 : 1); if (m.type === "right") x += q * W * .12 * (out ? -1 : 1); if (m.type === "pop") s *= out ? .8 + .2 * e : .7 + .3 * EASE.back(clamp(k)); if (m.type === "blur") blur = q * 40; if (m.type === "wipe") clip = out ? `inset(0 0 0 ${q * 100}%)` : `inset(0 ${q * 100}% 0 0)`; }
    w.transform = `translate(${x}px,${y}px) scale(${s}) rotate(${r}deg)`; w.opacity = o; w.filter = [c.filter, blur ? `blur(${blur}px)` : ""].filter(Boolean).join(" "); w.clipPath = clip; w.mixBlendMode = c.blend || "";
  }
  live(t) { const h = .4 / this.p.fps; return this.clips.filter(({ c, hidden }) => !hidden && t >= c.start - h && t < c.start + c.dur - h && (!this.only || this.only.includes(c.id))).sort((a, b) => b.z - a.z).map(x => x.c); }
  async seek(t) {
    this.t = t; const p = this.p, on = new Set(this.live(t)), jobs = [], ahead = this.mode === "edit" ? 3 : 0;
    for (const { c, z } of this.clips) {
      const act = on.has(c); let n = this.nodes.get(c.id);
      if (!act) { if (n) { if (n.wrap.style.visibility !== "hidden") { n.wrap.style.visibility = "hidden"; n.api?.stop?.(); } if (t < c.start - 10 || t > c.start + c.dur + 10) { n.wrap.remove(); this.nodes.delete(c.id); } } if (!this.only && c.start > t && c.start < t + ahead) this.node(c); continue; }
      n = this.node(c); n.wrap.style.zIndex = z; const lt = Math.max(0, t - c.start), src = (c.in || 0) + lt * (c.speed || 1);
      const draw = () => { this.pose(n, c, lt); const r = n.api?.draw(src, c, lt); n.wrap.style.visibility = "visible"; return r; };
      if (this.mode === "render") jobs.push(n.ready.then(() => { if (n.api?.error) throw new Error(`${c.name}: ${n.api.error}`); return draw(); })); else if (n.api) draw();
    }
    if (this.mode === "render") { await Promise.all([this.fonts, ...jobs]); }
  }
  setPlaying(v) { this.playing = v; if (!v) this.seek(this.t); }
}

/* Sound for the preview. The audio clock is the master clock while playing. */
export class Sound {
  constructor() { this.buf = new Map(); this.nodes = []; this.volume = 1; }
  get ctx() { return this._c ||= new AudioContext({ sampleRate: 48000 }); }
  static sources(p) { return p.clips.filter(c => { const t = p.tracks.find(t => t.id === c.track), a = p.assets.find(a => a.id === c.asset); return (c.type === "audio" || (c.type === "video" && a?.hasAudio)) && !c.muted && !t?.muted && !(t?.hidden && c.type === "video"); }); }
  fetch(p, id) { if (!this.buf.has(id)) this.buf.set(id, fetch(`/audio/${p.slug}/${id}`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => this.ctx.decodeAudioData(b)).catch(() => { this.buf.delete(id); return null; })); return this.buf.get(id); }
  async start(p, t) {
    const list = Sound.sources(p).filter(c => c.start + c.dur > t), run = this.run = {}; const bufs = await Promise.race([Promise.all(list.map(c => this.fetch(p, c.asset))), new Promise(r => setTimeout(r, 4000, []))]); if (this.run !== run) return; await this.ctx.resume(); if (this.run !== run) return; this.stop(true); this.run = run;
    const t0 = this.ctx.currentTime + .06; this.base = t0 - t;
    list.forEach((c, i) => { const b = bufs[i]; if (!b) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), sp = c.speed || 1, from = Math.max(t, c.start), k = from - c.start, end = c.start + c.dur, v = c.volume ?? 1, at = x => t0 + x - t; s.buffer = b; s.playbackRate.value = sp; const fi = c.fadeIn || 0, fo = c.fadeOut || 0, env = x => v * Math.min(fi ? clamp((x - c.start) / fi) : 1, fo ? clamp((end - x) / fo) : 1); g.gain.setValueAtTime(env(from), at(from)); if (fi && from < c.start + fi) g.gain.linearRampToValueAtTime(v, at(c.start + fi)); if (fo) { const f0 = Math.max(from, end - fo); g.gain.setValueAtTime(env(f0), at(f0)); g.gain.linearRampToValueAtTime(0, at(end)); } s.connect(g).connect(this.ctx.destination); s.start(at(from), (c.in || 0) + k * sp, (end - from) * sp); this.nodes.push(s); });
  }
  now() { return this.base == null ? null : this.ctx.currentTime - this.base; }
  stop(keep) { for (const n of this.nodes) try { n.stop(); } catch {} this.nodes = []; if (!keep) { this.run = null; this.base = null; } }
}
