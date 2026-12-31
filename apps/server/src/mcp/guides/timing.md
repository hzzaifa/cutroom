# Timing: speech, music and markers

For films that are cut to something you hear. Never guess when something happens in a recording: ask.

- `listen` finds every word in speech with its time, and the pauses. Give it a clip id and the times are on the timeline. If you have the script, pass it as `script`: names come out right. If the tool that made a voice gave you times, pass them as `words`.
- `listen` with `for: "beats"` finds the tempo, the beats and the hardest hits of music.

An interview or a talk: listen, choose the sentences that matter, and split and delete the rest at the pauses. Hide jumps with other pictures or a small change of scale. A narrated film: cut in the pauses, or on the first word of a sentence. Music: cut on beats, and keep the big moment for a hit. A picture may come up to 2 frames before its sound, never after.

`add_captions` puts the words on screen as they are spoken. Change its style in the call, not clip by clip.

## Don't write times into scenes. Ask for them.

A scene knows when things happen while it plays, in its own seconds:

```html
<script>
  const hit = scene.cue("Drop"); // a timeline marker, by its label
  const word = scene.said("ship it"); // when these words are spoken. scene.said("it", 2) is the second time
  scene.onFrame(() => {
    const p = scene.prog(hit, hit + 0.4, "expo");
    title.style.transform = `scale(${0.8 + 0.2 * p})`;
  });
</script>
```

In CSS, a marker called "Drop" is `animation-delay: var(--cue-drop)`. `scene.words` is the list of { t, end, word }.

When the person moves the marker, trims the voice or slides the shot, the picture follows by itself. Set markers with update_project; get_cues shows what a clip can use. `scene.cue(name, 1.2)` has a fallback for when there is no such marker.
