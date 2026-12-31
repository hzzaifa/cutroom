/* Projects on disk, one folder each: project.json (the timeline), scenes/*.html, media/, renders/.
   Every change, from a person or an agent, is a list of operations passed to commit(), so both share one undo history. */
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
import { hash, propDefs, editLayer, layers, rawText } from "./scene.mjs";

export const ROOT = path.resolve(import.meta.dirname, ".."), HOME = process.env.CUTROOM_HOME || path.join(ROOT, "projects");
const open = new Map(), listeners = new Set(); export const ui = { slug: null, playhead: 0, selection: [], layer: null, seen: 0 };
export const onEvent = f => { listeners.add(f); return () => listeners.delete(f); }; export const emit = (slug, e) => listeners.forEach(f => f(slug, e));
const id = p => p + "_" + crypto.randomBytes(3).toString("hex"), round = x => Math.round(x * 1e5) / 1e5;
export const slugify = s => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "untitled";
export const VISUAL = ["scene", "text", "image", "video", "film", "shape"], TYPES = [...VISUAL, "audio"];
export const isSlug = s => /^[a-z0-9][a-z0-9-]*$/.test(s);
export const dirOf = slug => { if (!isSlug(slug)) throw new Error("Bad project name"); return path.join(HOME, slug); };

export function list() { fs.mkdirSync(HOME, { recursive: true }); return fs.readdirSync(HOME).filter(d => isSlug(d) && fs.existsSync(path.join(HOME, d, "project.json"))).map(slug => { const d = get(slug).data, s = fs.statSync(path.join(HOME, slug, "project.json")); return { slug, name: d.name, width: d.width, height: d.height, fps: d.fps, duration: d.duration, clips: d.clips.length, changed: s.mtimeMs }; }).sort((a, b) => b.changed - a.changed); }
export function create({ name = "Untitled", width = 1080, height = 1920, fps = 30, background = "#000000" }) {
  let slug = slugify(name), n = 2; while (fs.existsSync(path.join(HOME, slug))) slug = slugify(name) + "-" + n++;
  for (const d of ["scenes", "media", "renders", "cache"]) fs.mkdirSync(path.join(HOME, slug, d), { recursive: true });
  const data = { name, width: size(width), height: size(height), fps: num(fps, "fps", 1, 120), background, duration: 0, tracks: [{ id: id("t"), name: "Main", kind: "visual" }], clips: [], assets: [], notes: [], markers: [] };
  fs.writeFileSync(path.join(HOME, slug, "project.json"), JSON.stringify(data, null, 1)); return get(slug);
}
const num = (v, k, a = -1e6, b = 1e6) => { v = Number(v); if (!Number.isFinite(v) || v < a || v > b) throw new Error(`"${k}" must be a number from ${a} to ${b}.`); return v; }, size = v => 2 * Math.round(num(v, "width/height", 16, 7680) / 2);

export function get(slug) {
  if (open.has(slug)) return open.get(slug);
  const dir = dirOf(slug), f = path.join(dir, "project.json"); if (!fs.existsSync(f)) throw new Error(`No project called "${slug}". Use list_projects to see what exists.`);
  const p = { slug, dir, data: JSON.parse(fs.readFileSync(f, "utf8")), scenes: {}, undo: [], redo: [], rev: 1, lastKey: null };
  for (const d of ["scenes", "media", "renders", "cache"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
  for (const s of fs.readdirSync(path.join(dir, "scenes"))) if (s.endsWith(".html")) p.scenes[s.slice(0, -5)] = fs.readFileSync(path.join(dir, "scenes", s), "utf8");
  open.set(slug, p); watch(p); return p;
}
/* agents with a shell may edit the files directly: pick that up like any other change */
function watch(p) {
  const later = {}, soon = (k, f) => { clearTimeout(later[k]); later[k] = setTimeout(f, 60); };
  const w1 = fs.watch(path.join(p.dir, "scenes"), (_, f) => f?.endsWith(".html") && soon(f, () => { const n = f.slice(0, -5), file = path.join(p.dir, "scenes", f); if (!fs.existsSync(file)) return; const src = fs.readFileSync(file, "utf8"); if (src && src !== p.scenes[n]) try { commit(p.slug, [{ op: "writeScene", name: n, html: src }], { by: "disk", label: `Edit ${n} on disk` }); } catch (e) { emit(p.slug, { type: "problem", message: `scenes/${f}: ${e.message}` }); } }));
  const w2 = fs.watch(p.dir, (_, f) => f === "project.json" && soon("p", () => { try { const raw = fs.readFileSync(path.join(p.dir, f), "utf8"); if (raw === p.saved || raw === JSON.stringify(p.data, null, 1)) return; const d = JSON.parse(raw); if (!Array.isArray(d.clips) || !Array.isArray(d.tracks)) throw new Error("clips and tracks must be lists"); snapshot(p); p.data = d; finish(p, "disk", [], "Edit project.json on disk"); } catch (e) { emit(p.slug, { type: "problem", message: `project.json: ${e.message}` }); } }));
  w1.on("error", () => {}); w2.on("error", () => {});
}
const state = p => JSON.stringify({ d: p.data, s: p.scenes }), snapshot = p => { p.undo.push(state(p)); if (p.undo.length > 200) p.undo.shift(); p.redo = []; };
function save(p) {
  p.saved = JSON.stringify(p.data, null, 1); const f = path.join(p.dir, "project.json"); fs.writeFileSync(f + ".tmp", p.saved); fs.renameSync(f + ".tmp", f);
  const dir = path.join(p.dir, "scenes"), have = new Set(fs.readdirSync(dir).filter(s => s.endsWith(".html")).map(s => s.slice(0, -5)));
  for (const [n, src] of Object.entries(p.scenes)) { const s = path.join(dir, n + ".html"); if (!have.has(n) || fs.readFileSync(s, "utf8") !== src) fs.writeFileSync(s, src); have.delete(n); }
  for (const n of have) fs.rmSync(path.join(dir, n + ".html"));
}
function finish(p, by, touched, label) { p.data.duration = duration(p.data); p.rev++; save(p); emit(p.slug, { type: "change", by, touched, label, project: view(p) }); }
export const duration = d => round(d.clips.reduce((m, c) => Math.max(m, c.start + c.dur), 0));
export function view(p) {
  const scenes = {}; for (const [n, src] of Object.entries(p.scenes)) { let props = {}, problem; try { props = propDefs(src); } catch (e) { problem = e.message; } scenes[n] = { hash: hash(src), props, problem }; }
  return { slug: p.slug, rev: p.rev, ...p.data, scenes, canUndo: p.undo.length > 0, canRedo: p.redo.length > 0 };
}
export function travel(slug, way, by = "user") { const p = get(slug), from = p[way], to = p[way === "undo" ? "redo" : "undo"]; if (!from.length) return false; to.push(state(p)); const s = JSON.parse(from.pop()); p.data = s.d; p.scenes = s.s; p.lastKey = null; finish(p, by, [], way === "undo" ? "Undo" : "Redo"); return true; }

/* key: changes that share one (a drag, typing in a field) become a single undo step */
export function commit(slug, ops, { by = "user", label = "", key = null } = {}) {
  const p = get(slug), before = state(p), touched = new Set(), out = [];
  try { for (const o of ops) { if (!OPS[o.op]) throw new Error(`Unknown operation "${o.op}"`); out.push(OPS[o.op](p, o, touched)); } }
  catch (e) { const s = JSON.parse(before); p.data = s.d; p.scenes = s.s; throw e; }
  if (state(p) !== before) { if (!key || key !== p.lastKey || Date.now() - p.lastAt > 2000) { p.undo.push(before); if (p.undo.length > 200) p.undo.shift(); } p.redo = []; p.lastKey = key; p.lastAt = Date.now(); finish(p, by, [...touched], label); }
  return out;
}

/* ---------- operations ---------- */
const FIELDS = { name: 1, src: 1, asset: 1, x: 1, y: 1, w: 1, h: 1, scale: 1, rotation: 1, opacity: 1, fit: 1, radius: 1, blend: 1, filter: 1, props: "merge", keyframes: "merge", style: "merge", text: 1, reveal: 1, enter: 1, exit: 1, volume: 1, muted: 1, fadeIn: 1, fadeOut: 1, speed: 1, in: 1, start: 1, dur: 1, track: 1, fill: 1 };
const KF = ["x", "y", "scale", "rotation", "opacity"], NUM = { x: [-2e4, 2e4], y: [-2e4, 2e4], w: [1, 2e4], h: [1, 2e4], scale: [0, 100], rotation: [-1e5, 1e5], opacity: [0, 1], radius: [0, 1e4], volume: [0, 4], fadeIn: [0, 600], fadeOut: [0, 600], speed: [.1, 10], in: [0, 1e5], start: [0, 36000], dur: [0, 36000] };
const find = (p, i) => p.data.clips.find(c => c.id === i) || (() => { throw new Error(`No clip with id "${i}" in "${p.slug}".`); })();
export const findAsset = (p, i) => p.data.assets.find(a => a.id === i || a.name === i || a.file === i);
const kindOf = c => c.type === "audio" ? "audio" : "visual", same = (a, b) => Math.abs(a - b) < 1e-4;
const snap = (p, t) => round(Math.round(t * p.data.fps) / p.data.fps);

function patch(p, c, v) {
  for (const [k, val] of Object.entries(v)) {
    if (["id", "type", "op", "ripple"].includes(k)) continue;
    if (!FIELDS[k]) throw new Error(`Clips have no "${k}". Fields: ${Object.keys(FIELDS).join(", ")}.`);
    if (val === null) { delete c[k]; continue; }
    if (k in NUM) c[k] = num(val, k, ...NUM[k]);
    else if (FIELDS[k] === "merge") { if (typeof val !== "object") throw new Error(`"${k}" must be an object.`); c[k] = { ...c[k] }; for (const [a, b] of Object.entries(val)) b === null || (k === "keyframes" && !b.length) ? delete c[k][a] : c[k][a] = b; if (!Object.keys(c[k]).length) delete c[k]; }
    else c[k] = val;
  }
  if (c.keyframes) for (const [k, list] of Object.entries(c.keyframes)) { if (!KF.includes(k)) throw new Error(`Keyframes work on ${KF.join(", ")}, not "${k}".`); c.keyframes[k] = list.map(f => ({ t: round(num(f.t, "keyframe t", 0)), v: num(f.v, "keyframe v"), ...(f.ease ? { ease: f.ease } : {}) })).sort((a, b) => a.t - b.t); }
  if (c.type === "scene" && !p.scenes[c.src]) throw new Error(`No scene called "${c.src}". Scenes here: ${Object.keys(p.scenes).join(", ") || "none"}.`);
  if (["image", "video", "audio", "film"].includes(c.type)) { const a = findAsset(p, c.asset); if (!a) throw new Error(`No media called "${c.asset}". Import it first.`); c.asset = a.id; const okay = { audio: ["audio", "video"], video: ["video"], image: ["image"], film: ["film"] }[c.type]; if (!okay.includes(a.kind)) throw new Error(`"${a.name}" is ${a.kind}, it can't be used as a ${c.type} clip.`); if (a.dur && c.type !== "image") { c.in = Math.min(c.in || 0, Math.max(0, a.dur - 1 / p.data.fps)); c.dur = Math.min(c.dur, (a.dur - c.in) / (c.speed || 1)); } }
  c.start = snap(p, c.start); c.dur = Math.max(round(1 / p.data.fps), snap(p, c.dur)); if (c.in) c.in = round(c.in); else delete c.in;
}
/* two clips never share a moment on one track: a clip that doesn't fit goes to the nearest track that is free, or a new one */
function place(p, c, fresh) {
  const T = p.data.tracks, kind = kindOf(c), free = t => t.kind === kind && !t.locked && !p.data.clips.some(o => o !== c && o.track === t.id && o.start < c.start + c.dur - 1e-4 && c.start < o.start + o.dur - 1e-4);
  let i = T.findIndex(t => t.id === c.track || t.name === c.track); if (i >= 0 && T[i].kind === kind) { c.track = T[i].id; if (free(T[i])) return; } else i = fresh && kind === "visual" ? T.findLastIndex(t => t.kind === kind) : T.findIndex(t => t.kind === kind);
  const mine = T.map((t, k) => [t, k]).filter(([t]) => t.kind === kind).sort((a, b) => kind === "visual" ? (a[1] > i) - (b[1] > i) || b[1] - a[1] : a[1] - b[1]).map(x => x[0]), hit = mine.find(free);
  if (hit && !(kind === "visual" && T.indexOf(hit) > i && i >= 0)) { c.track = hit.id; return; }
  const n = T.filter(t => t.kind === kind).length + 1, t = { id: id("t"), name: kind === "audio" ? `Audio ${n}` : `Layer ${n}`, kind }; if (kind === "audio") T.push(t); else T.splice(Math.max(0, T.findIndex(x => x.kind === "visual")), 0, t); c.track = t.id;
}
function make(p, v) {
  let type = v.type; if (!type) type = v.src ? "scene" : v.text != null ? "text" : v.asset ? findAsset(p, v.asset)?.kind : null; if (!TYPES.includes(type)) throw new Error(`Clip "type" must be one of ${TYPES.join(", ")}.`);
  const a = v.asset && findAsset(p, v.asset), kind = type === "audio" ? "audio" : "visual", c = { id: id("c"), type, name: v.name || (type === "scene" ? v.src : type === "text" ? String(v.text).split("\n")[0].slice(0, 30) : a?.name.replace(/\.\w+$/, "") || type), track: v.track, start: 0, dur: 3 };
  if (a?.dur && type !== "image") c.dur = Math.max(.05, (a.dur - (v.in || 0)) / (v.speed || 1));
  if (v.start == null) { const i = p.data.tracks.find(t => t.id === v.track || t.name === v.track) || p.data.tracks.findLast(t => t.kind === kind); v = { ...v, start: kind === "audio" ? 0 : i ? p.data.clips.filter(o => o.track === i.id).reduce((m, o) => Math.max(m, o.start + o.dur), 0) : 0 }; }
  patch(p, c, v); if (type === "text" && c.text == null) c.text = "Text"; place(p, c, true); p.data.clips.push(c); return c;
}
const OPS = {
  addClip(p, o, t) { const c = make(p, o.clip); t.add(c.id); return c; },
  updateClip(p, o, t) { const c = find(p, o.id), end = c.start + c.dur, before = JSON.stringify([c.start, c.dur, c.track]); patch(p, c, o.patch); if (o.ripple) { const d = c.start + c.dur - end; if (!same(d, 0)) for (const x of p.data.clips) if (x !== c && x.start >= end - 1e-4) { x.start = snap(p, Math.max(0, x.start + d)); t.add(x.id); } } if (!o.hold && JSON.stringify([c.start, c.dur, c.track]) !== before) place(p, c); t.add(c.id); return c; },
  /* move several clips together, then settle them once they are all where they belong */
  moveClips(p, o, t) { const cs = o.moves.map(m => { const c = find(p, m.id); patch(p, c, { start: m.start, ...(m.track ? { track: m.track } : {}) }); t.add(c.id); return c; }); cs.forEach(c => place(p, c)); return cs; },
  deleteClips(p, o) { const gone = o.ids.map(i => find(p, i)); p.data.clips = p.data.clips.filter(c => !gone.includes(c)); if (o.ripple) for (const g of gone.sort((a, b) => b.start - a.start)) for (const c of p.data.clips) if (c.start >= g.start + g.dur - 1e-4) c.start = snap(p, c.start - g.dur); return gone.length; },
  splitClip(p, o, t) { const c = find(p, o.id), at = snap(p, o.t); if (at <= c.start + 1e-4 || at >= c.start + c.dur - 1e-4) throw new Error(`${at}s is not inside "${c.name}" (${c.start}s to ${round(c.start + c.dur)}s).`); const k = at - c.start, b = structuredClone(c); b.id = id("c"); b.start = at; b.dur = round(c.dur - k); if (c.type !== "image" && c.type !== "text" && c.type !== "shape") b.in = round((c.in || 0) + k * (c.speed || 1)); if (b.keyframes) for (const q in b.keyframes) b.keyframes[q] = b.keyframes[q].map(f => ({ ...f, t: round(f.t - k) })).filter((f, i, l) => f.t >= 0 || !(l[i + 1]?.t <= 0)).map(f => ({ ...f, t: Math.max(0, f.t) })); c.dur = round(k); delete c.exit; delete b.enter; delete c.fadeOut; delete b.fadeIn; p.data.clips.push(b); t.add(c.id).add(b.id); return b; },
  duplicateClip(p, o, t) { const c = structuredClone(find(p, o.id)); c.id = id("c"); c.start = o.start ?? round(c.start + c.dur); if (o.patch) patch(p, c, o.patch); else c.start = snap(p, c.start); p.data.clips.push(c); place(p, c); t.add(c.id); return c; },
  addTrack(p, o) { const kind = o.kind === "audio" ? "audio" : "visual", t = { id: id("t"), name: o.name || (kind === "audio" ? "Audio" : "Layer"), kind }; kind === "audio" ? p.data.tracks.push(t) : p.data.tracks.splice(o.index ?? 0, 0, t); return t; },
  updateTrack(p, o) { const t = p.data.tracks.find(t => t.id === o.id || t.name === o.id); if (!t) throw new Error(`No track "${o.id}".`); for (const k of ["name", "muted", "hidden", "locked"]) if (k in o.patch) t[k] = o.patch[k]; if (o.patch.index != null) { p.data.tracks.splice(p.data.tracks.indexOf(t), 1); p.data.tracks.splice(o.patch.index, 0, t); } return t; },
  deleteTrack(p, o) { const t = p.data.tracks.find(t => t.id === o.id); if (!t) return; p.data.tracks = p.data.tracks.filter(x => x !== t); p.data.clips = p.data.clips.filter(c => c.track !== t.id); },
  updateProject(p, o) { const v = o.patch, d = p.data; if (v.name) d.name = String(v.name); if (v.width) d.width = size(v.width); if (v.height) d.height = size(v.height); if (v.background) d.background = String(v.background); if (v.fps) { d.fps = num(v.fps, "fps", 1, 120); for (const c of d.clips) { c.start = snap(p, c.start); c.dur = Math.max(1 / d.fps, snap(p, c.dur)); } } if (v.markers) d.markers = v.markers.map(m => ({ t: snap(p, num(m.t, "marker t", 0)), label: String(m.label || "") })); return d; },
  writeScene(p, o, t) { const n = o.name; if (!/^[\w-]{1,60}$/.test(n)) throw new Error("Scene names use letters, numbers, - and _."); propDefs(o.html); p.scenes[n] = o.html; p.data.clips.filter(c => c.type === "scene" && c.src === n).forEach(c => t.add(c.id)); return n; },
  deleteScene(p, o) { if (p.data.clips.some(c => c.src === o.name)) throw new Error("That scene is still on the timeline."); delete p.scenes[o.name]; },
  /* text that comes from a {{prop}} is changed on the clip, so other clips of the same scene keep theirs */
  editLayer(p, o, t) { const c = o.clip && find(p, o.clip), n = c?.src || o.scene, src = p.scenes[n]; if (src == null) throw new Error(`No scene called "${n}".`); let text = o.text; const l = layers(src)[o.n], m = text != null && l && rawText(src, l)?.trim().match(/^\{\{\s*([\w-]+)\s*\}\}$/); if (m && c) { c.props = { ...c.props, [m[1]]: text }; text = null; } if (text != null || o.style || o.remove) p.scenes[n] = editLayer(src, o.n, { text, style: o.style, remove: o.remove }); p.data.clips.filter(x => x.src === n).forEach(x => t.add(x.id)); },
  addAsset(p, o) { const a = { id: id("m"), ...o.asset }; p.data.assets.push(a); return a; },
  updateAsset(p, o) { const a = findAsset(p, o.id); Object.assign(a, o.patch); return a; },
  deleteAsset(p, o) { p.data.assets = p.data.assets.filter(a => a.id !== o.id); p.data.clips = p.data.clips.filter(c => c.asset !== o.id); },
  addNote(p, o) { const n = { id: id("n"), t: snap(p, o.t || 0), text: String(o.text), clip: o.clip || null, by: o.by || "user", done: false }; (p.data.notes ||= []).push(n); return n; },
  updateNote(p, o) { const n = p.data.notes.find(n => n.id === o.id); if (!n) throw new Error(`No note "${o.id}".`); for (const k of ["text", "done", "reply", "t"]) if (k in o.patch) n[k] = o.patch[k]; return n; },
  deleteNote(p, o) { p.data.notes = p.data.notes.filter(n => n.id !== o.id); },
};
