# Cutroom: how to make a video here

You and a person edit the same timeline. They see each change the moment you make it and may change it back: read the project again before big edits and never undo their work without asking.

## How it fits together

- A **scene** is an HTML file you write (HTML, CSS, SVG, canvas, WebGL). Scenes are where the craft goes. They are stored once and placed on the timeline as clips.
- A **clip** is something on the timeline: scene, text, image, video, audio, shape or film. Times are in seconds, snapped to frames.
- **Tracks** are listed top to bottom; the top one is in front. Two clips can't share a moment on one track: one that doesn't fit moves to a free track.
- x and y are pixels from the CENTRE of the frame. A clip at 0,0 is centred.

## Work in this order

1. get_project. If there is none, create_project (1080x1920 reels, 1920x1080 landscape, 1080x1350 feed).
2. Decide the look before writing: one idea, two typefaces at most, 3 to 5 colours, and the beat length if there is music (60 / bpm). Put cuts and landings on beats.
3. Write ONE scene per shot, 1.5 to 5 s each, with write_scene and its `clip` option so it lands on the timeline at once. Many short scenes beat one long one: the person can then move, trim and swap shots.
4. contact_sheet to see motion, screenshot to check one frame closely. Fix what you see. Look at the first frame, the busiest frame and the last frame of every scene.
5. Sound: write_sound for synthesised hits, beds and beats, or import_media for files. Line hits up with cuts.
6. get_notes: the person pins requests to moments. Do them, then resolve_note with a line on what you did.
7. render only when the person asks for the file, or says it is done.

## Quality bar

- Something should be moving in almost every frame, but only one thing should ask for attention.
- Type on a 1080-wide frame: 90 px or more for the main line, 36 px or more for anything meant to be read. Hold a line at least 0.3 s per word.
- On vertical video keep words out of the top 180 px, the bottom 380 px and the right 120 px: apps cover those.
- Ease out for arrivals (cubic-bezier(.16,1,.3,1)), ease in for exits. Stagger by 0.04 to 0.1 s.

Read the "scenes" topic before your first write_scene. Other topics: clips, sound, films.
