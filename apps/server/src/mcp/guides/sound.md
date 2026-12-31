# Sound

write_sound runs your code against a Web Audio OfflineAudioContext and saves a WAV. You get ctx, dur, out (connect to this), random(), noise(seconds) (a buffer source of white noise), and await load("file.wav") (an AudioBuffer from the project's media).

```js
// kick on every beat at 120 bpm, with a sub
for (let t = 0; t < dur; t += 0.5) {
  const o = ctx.createOscillator(),
    g = ctx.createGain();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  g.gain.setValueAtTime(0.9, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.4);
}
```

Make separate sounds for music, hits and voice so each is its own clip with its own volume. Voice should sit about 10 dB above the bed. The export has a limiter at -0.3 dB; aim for peaks near 0.8. Read the code of an earlier sound from get_project (asset.code) before rewriting it.
