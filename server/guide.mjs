export const GUIDE = {
start: `# Cutroom: how to make a video here

You and a person edit the same timeline. They see each change the moment you make it and may change it back: read the project again before big edits and never undo their work without asking.

## How it fits together
- A **scene** is an HTML file you write (HTML, CSS, SVG, canvas, WebGL). Scenes are where the craft goes. They are stored once and placed on the timeline as clips.
- A **clip** is something on the timeline: scene, text, image, video, audio, shape or film. Times are in seconds, snapped to frames.
- **Tracks** are listed top to bottom; the top one is in front. Two clips can't share a moment on one track: one that doesn't fit moves to a free track.
- x and y are pixels from the CENTRE of the frame. A clip at 0,0 is centred.

## Work in this order
1. get_project. If there is none, create_project (1080x1920 reels, 1920x1080 landscape, 1080x1350 feed).
2. Decide the look before writing: one idea, two typefaces at most, 3 to 5 colours, and the beat length if there is music (60 / bpm). Put cuts and landings on beats.
3. Write ONE scene per shot, 1.5 to 5 s each, with write_scene and its \`clip\` option so it lands on the timeline at once. Many short scenes beat one long one: the person can then move, trim and swap shots.
4. contact_sheet to see motion, screenshot to check one frame closely. Fix what you see. Look at the first frame, the busiest frame and the last frame of every scene.
5. Sound: write_sound for synthesised hits, beds and beats, or import_media for files. Line hits up with cuts.
6. get_notes: the person pins requests to moments. Do them, then resolve_note with a line on what you did.
7. render only when the person asks for the file, or says it is done.

## Quality bar
- Something should be moving in almost every frame, but only one thing should ask for attention.
- Type on a 1080-wide frame: 90 px or more for the main line, 36 px or more for anything meant to be read. Hold a line at least 0.3 s per word.
- On vertical video keep words out of the top 180 px, the bottom 380 px and the right 120 px: apps cover those.
- Ease out for arrivals (cubic-bezier(.16,1,.3,1)), ease in for exits. Stagger by 0.04 to 0.1 s.

Read the "scenes" topic before your first write_scene. Other topics: clips, sound, films.`,
scenes: `# Writing scenes

A scene is a piece of HTML that fills the frame. Its clock is controlled: time moves only when the editor or the export asks for a frame, so the frame at 1.5 s must depend on nothing but the time 1.5 s.

## Three ways to move things. Prefer the first.
**1. CSS animations.** The person can click any element, drag it, retype it, and slide its animation on the timeline. Always use \`both\` as the fill mode and put the delay in the style attribute:

\`\`\`html
<style>
  .stage { position:absolute; inset:0; display:flex; flex-direction:column; justify-content:center; padding:0 90px; background:var(--bg); color:var(--ink) }
  .line { font:700 150px/1 Inter, sans-serif; letter-spacing:-.04em; animation:up .7s cubic-bezier(.16,1,.3,1) both }
  @keyframes up { from { opacity:0; transform:translateY(80px) } }
</style>
<script type="application/json" data-props>
{ "headline": { "type":"text", "label":"Headline", "value":"Ship it" }, "bg": { "type":"color", "value":"#10110f" }, "ink": { "type":"color", "value":"#f3f1ea" } }
</script>
<div class="stage" data-name="Background">
  <div class="line" data-name="Headline" style="animation-delay:.1s">{{headline}}</div>
  <div class="line" data-name="Second line" style="animation-delay:.22s">today.</div>
</div>
\`\`\`

**2. scene.onFrame** for counters, canvas, WebGL, SVG paths:
\`\`\`html
<script>
  const g = scene.canvas();                      // full-size 2D context, cleared for you each frame
  scene.onFrame(({ t, p, frame }) => {           // t seconds, p 0..1 through the clip
    const r = 400 * scene.prog(0, .8, "out");    // 0..1 between two times; ease: linear in out inOut back expo
    g.beginPath(); g.arc(scene.width/2, scene.height/2, r, 0, 7); g.fillStyle = scene.props.ink; g.fill();
  });
</script>
\`\`\`
Set sizes and state from t each time. Never add to a variable frame by frame: scrubbing backwards would break it.

**3. Your own timeline.** \`scene.use(tl)\` drives anything with seek(seconds), goToAndStop(ms) or currentTime: a paused GSAP timeline, a Lottie player.

## Also available
scene.width, height, fps, dur, props, t, frame, clamp, lerp, ease, scene.random(n) (same n, same number), scene.waitFor(promise) to hold the first frame until something has loaded. requestAnimationFrame, performance.now, Date.now and Math.random follow the scene's clock.

## Rules
- **Props**: anything a person would want to change (words, colours, numbers) goes in data-props. Use {{name}} in the HTML and CSS, var(--name) in CSS, scene.props.name in scripts. Types: text, color, number (min, max, step), select (options).
- Give every element that matters a short data-name: it is what the person sees in the layer list.
- One text per element, so it can be retyped on the canvas. For word-by-word motion write one span per word.
- Media: import it, then use its file name as a relative path: <img src="logo.png">. Fonts: import the .woff2, then use its family name.
- Leave the background transparent to layer a scene over another clip.
- No CSS transitions, setTimeout, setInterval or autoplaying video. <video> inside a scene follows the clock but is slow; use a video clip when you can.
- Avoid external URLs: exports should work offline.
- Moving an element by hand sets the CSS \`translate\` property, so animate \`transform\`, not \`translate\`.

write_scene replaces the whole file. For small changes use edit_scene (exact text replacement) or edit_layers.`,
clips: `# Clips

Common fields: name, track, start, dur, in (seconds skipped at the start of the source), speed, x, y, scale, rotation, opacity, blend (CSS blend mode), filter (CSS filter), enter / exit { type: fade | rise | drop | left | right | pop | blur | wipe, dur }.
keyframes: { scale: [{ t:0, v:1 }, { t:2, v:1.15, ease:"inOut" }] }. t is seconds from the clip's start. Keys: x, y, scale, rotation, opacity. Ease: linear, in, out, inOut, back, hold.

- **scene**: src (scene name), props (values for this clip only; the same scene can be placed several times with different words).
- **text**: text, w (box width), style { font, size, weight, color, align, lineHeight, letterSpacing (em), uppercase, bg, padding, radius, shadow }, reveal { by: words | letters | type, stagger, dur }. Good for captions.
- **image / video**: asset (name or id), fit contain | cover, w, h, radius. Video also volume, muted, fadeIn, fadeOut.
- **audio**: asset, volume (1 = as recorded), fadeIn, fadeOut, in, speed.
- **shape**: w, h, fill (any CSS background, gradients too), radius.
- **film**: see the films topic.

Send null for a field to remove it. update_clips with ripple:true moves everything after the clip when its length changes.`,
sound: `# Sound

write_sound runs your code against a Web Audio OfflineAudioContext and saves a WAV. You get ctx, dur, out (connect to this), random(), noise(seconds) (a buffer source of white noise), and await load("file.wav") (an AudioBuffer from the project's media).

\`\`\`js
// kick on every beat at 120 bpm, with a sub
for (let t = 0; t < dur; t += .5) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .12);
  g.gain.setValueAtTime(.9, t); g.gain.exponentialRampToValueAtTime(.001, t + .35);
  o.connect(g).connect(out); o.start(t); o.stop(t + .4);
}
\`\`\`
Make separate sounds for music, hits and voice so each is its own clip with its own volume. Voice should sit about 10 dB above the bed. The export has a limiter at -0.3 dB; aim for peaks near 0.8. Read the code of an earlier sound from get_project (asset.code) before rewriting it.`,
films: `# Films: finished pages from elsewhere

import_media with a path to an .html page brings in a whole ad built as a single page, live. The page must draw any frame on request: with ?render=0,1,2 in the address it draws each frame to a canvas, calls canvas.toBlob, and posts it to /frame/N. A global FILM = { width, height, fps, frames, T or at } gives its size, length and named moments, which appear as marks on the clip.
The page is not copied. Edit the original file and the clip follows after a reload. If root/out/<page name>.wav exists it is imported as the soundtrack. Trim, split, reorder, speed and overlays all work; what is inside the page is changed in its own source.`,
};
