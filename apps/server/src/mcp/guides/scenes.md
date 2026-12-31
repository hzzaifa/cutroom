# Writing scenes

A scene is a piece of HTML that fills the frame. Its clock is controlled: time moves only when the editor or the export asks for a frame, so the frame at 1.5 s must depend on nothing but the time 1.5 s.

## Three ways to move things. Prefer the first.

**1. CSS animations.** The person can click any element, drag it, retype it, and slide its animation on the timeline. Always use `both` as the fill mode and put the delay in the style attribute:

```html
<style>
  .stage {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 0 90px;
    background: var(--bg);
    color: var(--ink);
  }
  .line {
    font:
      700 150px/1 Inter,
      sans-serif;
    letter-spacing: -0.04em;
    animation: up 0.7s cubic-bezier(0.16, 1, 0.3, 1) both;
  }
  @keyframes up {
    from {
      opacity: 0;
      transform: translateY(80px);
    }
  }
</style>
<script type="application/json" data-props>
  {
    "headline": { "type": "text", "label": "Headline", "value": "Ship it" },
    "bg": { "type": "color", "value": "#10110f" },
    "ink": { "type": "color", "value": "#f3f1ea" }
  }
</script>
<div class="stage" data-name="Background">
  <div class="line" data-name="Headline" style="animation-delay:.1s">{{headline}}</div>
  <div class="line" data-name="Second line" style="animation-delay:.22s">today.</div>
</div>
```

**2. scene.onFrame** for counters, canvas, WebGL, SVG paths:

```html
<script>
  const g = scene.canvas(); // full-size 2D context, cleared for you each frame
  scene.onFrame(({ t, p, frame }) => {
    // t seconds, p 0..1 through the clip
    const r = 400 * scene.prog(0, 0.8, "out"); // 0..1 between two times; ease: linear in out inOut back expo spring elastic bounce
    g.beginPath();
    g.arc(scene.width / 2, scene.height / 2, r, 0, 7);
    g.fillStyle = scene.props.ink;
    g.fill();
  });
</script>
```

Set sizes and state from t each time. Never add to a variable frame by frame: scrubbing backwards would break it.

**3. Your own timeline.** `scene.use(tl)` drives anything with seek(seconds), goToAndStop(ms) or currentTime: a paused GSAP timeline, a Lottie player.

## Also available

scene.cue(name), scene.said(words) and scene.words for when things happen on the timeline (see the timing topic). scene.width, height, fps, dur, props, t, frame, clamp, lerp, ease, bezier(x1, y1, x2, y2), scene.random(n) (same n, same number), scene.waitFor(promise) to hold the first frame until something has loaded. requestAnimationFrame, performance.now, Date.now and Math.random follow the scene's clock.

## Rules

- **Props**: anything a person would want to change (words, colours, numbers) goes in data-props. Use {{name}} in the HTML and CSS, var(--name) in CSS, scene.props.name in scripts. Types: text, color, number (min, max, step), select (options).
- Give every element that matters a short data-name: it is what the person sees in the layer list.
- One text per element, so it can be retyped on the canvas. For word-by-word motion write one span per word.
- Media: import it, then use its file name as a relative path: <img src="logo.png">. Fonts: import the .woff2, then use its family name.
- Leave the background transparent to layer a scene over another clip.
- No CSS transitions, setTimeout, setInterval or autoplaying video. <video> inside a scene follows the clock but is slow; use a video clip when you can.
- Avoid external URLs: exports should work offline.
- Moving an element by hand sets the CSS `translate` property, so animate `transform`, not `translate`.

write_scene replaces the whole file. For small changes use edit_scene (exact text replacement) or edit_layers.
