/* Bringing files in, and the ffmpeg jobs around them: probing, waveforms, frames, sound. */
import fs from "node:fs"; import path from "node:path"; import { execFile } from "node:child_process"; import { commit, get, findAsset } from "./store.mjs"; import { hash } from "./scene.mjs";
export const run = (cmd, args, o = {}) => new Promise((ok, no) => execFile(cmd, args, { maxBuffer: 1 << 29, encoding: "buffer", ...o }, (e, out, err) => e ? no(new Error(e.code === "ENOENT" ? `${cmd} is not installed (brew install ffmpeg)` : `${cmd}: ${err?.toString().trim().split("\n").slice(-4).join(" ") || e.message}`)) : ok(out)));
export const KIND = { mp4: "video", mov: "video", webm: "video", mkv: "video", m4v: "video", mp3: "audio", wav: "audio", m4a: "audio", aac: "audio", aif: "audio", aiff: "audio", caf: "audio", flac: "audio", ogg: "audio", png: "image", jpg: "image", jpeg: "image", webp: "image", gif: "image", svg: "image", avif: "image", woff2: "font", woff: "font", ttf: "font", otf: "font", html: "film" };
export const fileOf = (p, a) => path.join(p.dir, "media", a.file);
export async function probe(f) { const j = JSON.parse(await run("ffprobe", ["-v", "error", "-show_format", "-show_streams", "-of", "json", f])), v = j.streams.find(s => s.codec_type === "video" && !s.disposition?.attached_pic), a = j.streams.find(s => s.codec_type === "audio"), rot = Math.abs(v?.side_data_list?.find(s => s.rotation)?.rotation || 0) % 180 === 90, [n, d] = (v?.avg_frame_rate || "0/1").split("/"); return { dur: +j.format.duration || 0, w: rot ? v.height : v?.width, h: rot ? v.width : v?.height, fps: +(n / d).toFixed(3) || undefined, hasAudio: !!a }; }

export async function addFile(slug, src, { name, by, move } = {}) {
  const p = get(slug), base = (name || path.basename(src)).replace(/[^\w.\- ]+/g, "_").replace(/^\.+/, ""), ext = path.extname(base).slice(1).toLowerCase(), kind = KIND[ext];
  if (!kind || kind === "film") throw new Error(`Can't import .${ext || "?"} files. Supported: ${Object.keys(KIND).filter(k => k !== "html").join(", ")}, and .html for film pages.`);
  let file = base, n = 2; while (fs.existsSync(path.join(p.dir, "media", file))) file = base.replace(/(\.\w+)$/, `-${n++}$1`);
  const dst = path.join(p.dir, "media", file); if (move) fs.renameSync(src, dst); else fs.copyFileSync(src, dst, fs.constants.COPYFILE_FICLONE);
  let asset = { kind, name: file, file };
  try {
    if (kind === "video" || kind === "audio") { const i = await probe(dst); if (kind === "video" && !i.w) throw new Error("no picture in this file"); if (kind === "audio" && !i.hasAudio) throw new Error("no sound in this file"); asset = { ...asset, ...i }; }
    else if (kind === "image" && ext !== "svg") { const i = await probe(dst); Object.assign(asset, { w: i.w, h: i.h }); }
    else if (kind === "font") asset.family = file.replace(/\.\w+$/, "").replace(/[-_](variable|regular|vf).*$/i, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ").trim();
  } catch (e) { fs.rmSync(dst, { force: true }); throw new Error(`${base}: ${e.message}`); }
  return commit(slug, [{ op: "addAsset", asset }], { by, label: `Import ${file}` })[0];
}
/* A finished film page stays where it is, so edits to it show up here. root: the folder its relative links stay inside. */
export async function addFilm(slug, page, { by, root, inspect }) {
  page = fs.realpathSync(page); root = fs.realpathSync(root || path.dirname(path.dirname(page))); if (!page.startsWith(root + path.sep)) throw new Error("The page must be inside its root folder.");
  const base = path.basename(page, ".html"), have = get(slug).data.assets.find(a => a.kind === "film" && a.root === root && a.page === path.relative(root, page)); if (have) return { film: have, audio: get(slug).data.assets.find(a => a.name === base + ".wav") };
  const [film] = commit(slug, [{ op: "addAsset", asset: { kind: "film", name: base, root, page: path.relative(root, page), dur: 1 } }], { by, label: `Import ${base}` });
  try { const i = await inspect(film); Object.assign(film, i, { dur: i.frames / i.fps }); commit(slug, [{ op: "updateAsset", id: film.id, patch: { ...i, dur: i.frames / i.fps } }], { by, key: "film" + film.id }); }
  catch (e) { commit(slug, [{ op: "deleteAsset", id: film.id }], { by }); throw new Error(`${base} did not draw a frame: ${e.message}. A film page must answer ?render=0,1,2 by drawing each frame and posting it to /frame/N.`); }
  const wav = path.join(root, "out", base + ".wav"), audio = fs.existsSync(wav) ? await addFile(slug, wav, { by }) : null; return { film: findAsset(get(slug), film.id), audio };
}
const busy = new Map(); const once = (k, f) => { if (!busy.has(k)) busy.set(k, f().finally(() => busy.delete(k))); return busy.get(k); };
const cached = (p, name, make) => { const f = path.join(p.dir, "cache", name); return fs.existsSync(f) ? Promise.resolve(f) : once(f, async () => { const t = f.replace(/(\.\w+)$/, ".part$1"); await make(t); fs.renameSync(t, f); return f; }); };
export const audioOf = (p, a) => cached(p, a.id + ".wav", t => run("ffmpeg", ["-y", "-v", "error", "-i", fileOf(p, a), "-vn", "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le", t]));
/* loudest moment in each 1/50 s, 0..255 */
export const peaks = (p, a) => cached(p, a.id + ".peaks", async t => { const b = await run("ffmpeg", ["-v", "error", "-i", fileOf(p, a), "-vn", "-ac", "1", "-ar", "8000", "-f", "s16le", "-"]), s = new Int16Array(b.buffer, b.byteOffset, b.length >> 1), n = Math.ceil(s.length / 160), o = Buffer.alloc(n); for (let i = 0; i < n; i++) { let m = 0; for (let j = i * 160; j < Math.min(s.length, i * 160 + 160); j++) m = Math.max(m, Math.abs(s[j])); o[i] = Math.min(255, m / 128); } fs.writeFileSync(t, o); });
export const still = (p, a, t) => cached(p, `${a.id}-${Math.round(t * 1000)}.jpg`, async f => { await run("ffmpeg", ["-y", "-v", "error", "-ss", String(Math.max(0, Math.min(t, a.dur - .05))), "-i", fileOf(p, a), "-frames:v", "1", "-q:v", "2", f]); });
/* every frame an export needs from one video clip, numbered from 0 */
export async function plates(p, a, c, fps, dir) { fs.mkdirSync(dir, { recursive: true }); const sp = c.speed || 1; await run("ffmpeg", ["-y", "-v", "error", "-ss", String(c.in || 0), "-t", String(c.dur * sp + .2), "-i", fileOf(p, a), "-an", "-vf", `setpts=(PTS-STARTPTS)/${sp},fps=${fps}`, "-start_number", "0", "-q:v", "2", path.join(dir, "%05d.jpg")]); const n = fs.readdirSync(dir).length; if (!n) throw new Error(`no frames in ${a.name}`); return n; }
export const key = hash;
