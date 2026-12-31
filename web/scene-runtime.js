/* Runs inside every scene, before its own code. It replaces the clock: time only moves when the editor or the renderer says so,
   which is what makes any CSS animation, canvas or rAF loop scrubbable and gives the same frame in the preview and in the export. */
(() => {
  const C = window.__CR_CONF, errors = []; let now = 0, rid = 1, raf = new Map(); const frameFns = [], waits = [], driven = [], anims = new Set();
  const note = m => { if (errors.length < 20 && !errors.includes(m)) errors.push(m); };
  addEventListener("error", e => note(e.target && e.target !== window ? `could not load ${e.target.src || e.target.href}` : `${e.message} (line ${e.lineno})`), true);
  addEventListener("unhandledrejection", e => note(String(e.reason?.message || e.reason)));
  let sd = 1; const mul = () => { sd = (sd + 0x6D2B79F5) | 0; let t = Math.imul(sd ^ sd >>> 15, sd | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  Math.random = mul;
  window.requestAnimationFrame = f => { raf.set(rid, f); return rid++; }; window.cancelAnimationFrame = i => raf.delete(i);
  performance.now = () => now * 1000; const EPOCH = 1767225600000; Date.now = () => EPOCH + now * 1000;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ease = { linear: x => x, in: x => x * x * x, out: x => 1 - (1 - x) ** 3, inOut: x => x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2, back: x => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2, expo: x => x >= 1 ? 1 : 1 - 2 ** (-10 * x) };
  const scene = window.scene = {
    width: C.width, height: C.height, fps: C.fps, dur: C.dur, props: C.props, t: 0, frame: 0,
    onFrame(f) { frameFns.push(f); }, waitFor(p) { waits.push(p); return p; },
    /* anything with its own clock: a GSAP timeline, a Lottie player, a Web Animation */
    use(x) { x.pause?.(); driven.push(x); return x; },
    canvas() { const c = document.createElement("canvas"); c.width = C.width; c.height = C.height; c.style.cssText = "position:absolute;inset:0;width:100%;height:100%"; document.body.append(c); const g = c.getContext("2d"); frameFns.push(() => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); }); return g; },
    random: n => { let t = Math.imul((n | 0) ^ 0x9E3779B9, 0x85EBCA6B); t ^= t >>> 13; t = Math.imul(t, 0xC2B2AE35); return ((t ^ t >>> 16) >>> 0) / 4294967296; },
    clamp, ease, lerp: (a, b, x) => a + (b - a) * x,
    /* 0..1 between two times, eased */
    prog: (a, b, e = "out") => (ease[e] || e)(clamp((scene.t - a) / Math.max(1e-6, b - a))),
  };
  function seek(t) {
    now = scene.t = t; scene.frame = Math.round(t * C.fps); const pend = [];
    for (const f of frameFns) try { const r = f({ t, frame: scene.frame, dur: scene.dur, p: clamp(t / scene.dur), props: C.props, width: C.width, height: C.height }); r?.then && pend.push(r); } catch (e) { note("onFrame: " + e.message); }
    const q = raf; raf = new Map(); for (const f of q.values()) try { f(t * 1000); } catch (e) { note("requestAnimationFrame: " + e.message); }
    for (const x of driven) try { x.goToAndStop ? x.goToAndStop(t * 1000) : x.seek ? x.seek(t) : x.currentTime = t * 1000; } catch (e) { note(e.message); }
    for (const a of document.getAnimations()) window.CSSTransition && a instanceof CSSTransition ? a.finish() : anims.add(a);
    for (const a of anims) { if (a.effect?.target && !a.effect.target.isConnected) { anims.delete(a); continue; } if (a.playState !== "paused") a.pause(); a.currentTime = t * 1000; }
    for (const s of document.querySelectorAll("svg")) if (s.querySelector("animate,animateTransform,animateMotion,set")) { s.pauseAnimations(); s.setCurrentTime(t); }
    for (const v of document.querySelectorAll("video")) { v.muted = true; v.pause(); const want = v.loop && v.duration ? t % v.duration : Math.min(t, v.duration || t); if (Math.abs(v.currentTime - want) > .001) pend.push(new Promise(r => { v.addEventListener("seeked", r, { once: true }); setTimeout(r, 3000); v.currentTime = want; })); }
    return pend.length ? Promise.all(pend).catch(e => note(String(e?.message || e))) : null;
  }
  const loaded = new Promise(r => document.readyState === "complete" ? r() : addEventListener("load", r));
  const ready = loaded.then(async () => {
    await Promise.all([...document.fonts].map(f => f.load().catch(() => note("could not load font " + f.family))));
    await Promise.all(waits.map(p => Promise.resolve(p).catch(e => note(String(e?.message || e)))));
    await Promise.all([...document.images].map(i => i.decode?.().catch(() => {}))); await seek(0);
  });
  const ms = v => Array.isArray(v) ? v : v.split(",").map(s => s.trim()).map(s => s.endsWith("ms") ? parseFloat(s) / 1000 : parseFloat(s) || 0);
  window.__cr = { ready, seek, errors, conf(c) { Object.assign(C, c); scene.dur = C.dur; },
    /* what is on the canvas, for the layer list, the animation lanes and the agent */
    layers() { return [...document.querySelectorAll("[data-cr]")].filter(e => !/^(br|defs|script|style|source)$/i.test(e.tagName) && !e.closest("defs")).map(e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e), names = s.animationName.split(",").map(x => x.trim()), del = ms(s.animationDelay), dur = ms(s.animationDuration), it = s.animationIterationCount.split(",").map(x => x.trim());
      return { n: +e.dataset.cr, tag: e.tagName.toLowerCase(), name: e.dataset.name || e.id || (typeof e.className === "string" && e.className.split(/\s+/)[0]) || e.tagName.toLowerCase(), text: !e.children.length || [...e.children].every(c => c.tagName === "BR") ? e.innerText?.trim().slice(0, 200) : undefined, rect: [r.x, r.y, r.width, r.height].map(v => Math.round(v * 10) / 10),
        anims: names[0] === "none" ? [] : names.map((name, i) => ({ name, delay: del[i % del.length], dur: dur[i % dur.length], count: it[i % it.length] })) }; }); } };
})();
