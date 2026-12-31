/* Scenes are HTML files that agents write and people edit by hand on the canvas.
   Everything here works on the source text itself, so an edit on the canvas changes a few characters and leaves the rest as written. */
import crypto from "node:crypto";

const TOKEN = /<!--[\s\S]*?-->|<!doctype[^>]*>|<(script|style|textarea|title)\b(?:"[^"]*"|'[^']*'|[^'">])*>[\s\S]*?<\/\1\s*>|<([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
const SKIP = new Set(["html", "head", "body", "meta", "link", "base"]);
export const hash = s => crypto.createHash("sha1").update(s).digest("hex").slice(0, 10);
export const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const unesc = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, "\u00a0").replace(/&amp;/g, "&");

/* every element that can be a layer, numbered in source order */
export function layers(src) {
  const out = []; let m; TOKEN.lastIndex = 0;
  while ((m = TOKEN.exec(src))) if (m[2] && !SKIP.has(m[2].toLowerCase())) out.push({ n: out.length, tag: m[2].toLowerCase(), attrs: m[3], nameEnd: m.index + 1 + m[2].length, end: TOKEN.lastIndex });
  return out;
}
/* text directly inside a layer, or null when it holds other elements */
function textSpan(src, l) {
  if (/\/\s*$/.test(l.attrs)) return null;
  const re = /<(?!br\b)[^>]*>/gi; re.lastIndex = l.end; const m = re.exec(src);
  if (!m || !new RegExp(`^</${l.tag}\\s*>$`, "i").test(m[0])) return null;
  return [l.end, m.index];
}
export const rawText = (src, l) => { const s = textSpan(src, l); return s && src.slice(...s); };
export const plainText = raw => unesc(raw.replace(/\s*<br\s*\/?>\s*/gi, "\n").replace(/[ \t\r]*\n[ \t\r]*/g, m => m.includes("\n") ? "\n" : " ")).trim();

const parseStyle = s => { const out = []; let cur = "", depth = 0, q = ""; for (const c of s + ";") { if (q) { if (c === q) q = ""; } else if (c === "'" || c === '"') q = c; else if (c === "(") depth++; else if (c === ")") depth--; if (c === ";" && !depth && !q) { const i = cur.indexOf(":"); if (i > 0) out.push([cur.slice(0, i).trim(), cur.slice(i + 1).trim()]); cur = ""; } else cur += c; } return out; };
export const kebab = k => k.startsWith("--") ? k : k.replace(/[A-Z]/g, c => "-" + c.toLowerCase());

export function editLayer(src, n, { text, style, remove }) {
  const l = layers(src)[n]; if (!l) throw new Error(`This scene has no layer ${n}. Read the scene again: layer numbers shift when elements are added or removed.`);
  if (remove) {
    const open = src.lastIndexOf("<", l.nameEnd); let depth = 1, end = l.end;
    if (!/\/\s*$/.test(l.attrs) && !/^(br|img|input|hr|source)$/.test(l.tag)) { const re = new RegExp(`<(/?)${l.tag}\\b(?:"[^"]*"|'[^']*'|[^'">])*>`, "gi"); re.lastIndex = l.end; let m; while (depth && (m = re.exec(src))) { depth += m[1] ? -1 : /\/>$/.test(m[0]) ? 0 : 1; end = re.lastIndex; } if (depth) throw new Error(`Layer ${n} has no closing tag.`); }
    return src.slice(0, open) + src.slice(end);
  }
  if (text != null) { const s = textSpan(src, l); if (!s) throw new Error(`Layer ${n} (<${l.tag}>) holds other elements, so its text can't be set as one string. Edit the layers inside it.`); src = src.slice(0, s[0]) + esc(text).replace(/\n/g, "<br>") + src.slice(s[1]); }
  if (style) {
    const m = l.attrs.match(/(\sstyle\s*=\s*)("([^"]*)"|'([^']*)')/i), cur = m ? parseStyle((m[3] ?? m[4]).replace(/&quot;/g, '"')) : [];
    for (const [k0, v] of Object.entries(style)) { const k = kebab(k0), i = cur.findIndex(d => d[0].toLowerCase() === k); if (v == null || v === "") { if (i >= 0) cur.splice(i, 1); } else if (i >= 0) cur[i][1] = String(v); else cur.push([k, String(v)]); }
    const val = cur.map(d => d.join(": ")).join("; ").replace(/"/g, "&quot;"), attrs = m ? l.attrs.slice(0, m.index) + (val ? ` style="${val}"` : "") + l.attrs.slice(m.index + m[0].length) : (val ? ` style="${val}"` : "") + l.attrs;
    src = src.slice(0, l.nameEnd) + attrs + src.slice(l.nameEnd + l.attrs.length);
  }
  return src;
}

/* <script type="application/json" data-props>{ "headline": { "type": "text", "value": "Hi" } }</script> */
export function propDefs(src) {
  const m = src.match(/<script\b[^>]*\bdata-props\b[^>]*>([\s\S]*?)<\/script\s*>/i); if (!m) return {};
  let o; try { o = JSON.parse(m[1]); } catch (e) { throw new Error("The scene's data-props block is not valid JSON: " + e.message); }
  for (const [k, v] of Object.entries(o)) { if (v === null || typeof v !== "object") o[k] = { value: v }; o[k].type ||= typeof o[k].value === "number" ? "number" : /^#[0-9a-f]{3,8}$/i.test(o[k].value) ? "color" : "text"; }
  return o;
}
export function describe(src) { return layers(src).map(l => { const raw = rawText(src, l), at = k => l.attrs.match(new RegExp(`\\s${k}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1]; return { n: l.n, tag: l.tag, name: at("data-name") || at("id") || at("class")?.split(/\s+/)[0] || l.tag, text: raw?.trim() ? plainText(raw) : undefined }; }); }

export function build({ src, props = {}, conf, fonts = [] }) {
  const defs = propDefs(src), vals = {}; for (const k in defs) vals[k] = props[k] ?? defs[k].value; Object.assign(vals, props);
  /* number the layers, then fill {{props}} everywhere but in scripts */
  let out = "", at = 0; for (const l of layers(src)) { out += src.slice(at, l.nameEnd) + ` data-cr="${l.n}"`; at = l.nameEnd; } out += src.slice(at);
  out = out.split(/(<script\b[\s\S]*?<\/script\s*>|<style\b[\s\S]*?<\/style\s*>)/i).map((s, i) => i % 2 && /^<script/i.test(s) ? s : s.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (m, k) => k in vals ? (i % 2 ? String(vals[k]) : esc(vals[k]).replace(/\n/g, "<br>")) : m)).join("");
  const head = `<meta charset="utf-8"><style>${fonts.map(f => `@font-face{font-family:"${f.family}";src:url("${encodeURI(f.url)}");font-weight:100 900;font-display:block}`).join("")}:root{${Object.entries(vals).filter(([, v]) => !/[;{}<]/.test(String(v))).map(([k, v]) => `--${k}:${v}`).join(";")}}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent}*{box-sizing:border-box}</style><script>window.__CR_CONF=${JSON.stringify({ ...conf, props: vals }).replace(/</g, "\\u003c")}</script><script src="/web/scene-runtime.js"></script>`;
  if (/<html\b/i.test(out)) return /<head\b[^>]*>/i.test(out) ? out.replace(/<head\b[^>]*>/i, m => m + head) : out.replace(/<html\b[^>]*>/i, m => m + "<head>" + head + "</head>");
  return `<!doctype html><html><head>${head}</head><body>${out}</body></html>`;
}
