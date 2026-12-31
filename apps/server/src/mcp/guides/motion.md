# Moving, combining and grading clips

Everything here is a field in add_clips or update_clips, and works on every kind of clip: footage, stills, text, scenes, whole groups. What happens inside a drawn shot belongs in its scene.

## Keyframes

`keyframes: { scale: [{ t: 0, v: 1 }, { t: 0.6, v: 1.2, ease: "expo" }] }`. t is seconds from the clip's start. The ease says how it gets to that keyframe.

- **Place**: x, y, scale, scaleX, scaleY, rotation, skew, opacity
- **Depth**: tiltX (leans back), tiltY (turns to the side), in degrees
- **Colour**: brightness, contrast, saturation (1 = unchanged), hue (degrees)
- **Effects**: blur, glow, split (red and blue apart), warp (bends like water), all in pixels, and grain (0 to 1)
- **Mask**: maskX, maskY, maskW, maskH
- **Sound**: volume
- **Time**: time, the second of the source to show

Each key also works as a plain field for a value that stays. Eases: linear, in, out, inOut, back, hold, expo, spring, elastic, bounce, or a curve `[x1, y1, x2, y2]` as in CSS. `loop: "cycle" | "pingpong"` repeats the keyframes. anchorX and anchorY move the point that a clip scales and turns around, in pixels from the centre. `filter` takes any CSS filter on top, such as drop-shadow.

glow, grain, warp, split and key are slower to draw than the rest. Put grain on one adjustment layer, not on every clip. warp, split and blur show the edge of a clip that just fills the frame: give it scale 1.05 or more.

## Time

`speed` plays a clip steadily faster or slower. `time` keyframes play it any way you like: on footage, scenes, films and groups. `time: [{ t: 0, v: 0 }, { t: 1, v: 3, ease: "linear" }, { t: 3, v: 3.4, ease: "linear" }]` races through 3 seconds and then hangs in slow motion. Equal values freeze, falling values run backwards. Footage loses its sound while it has time keyframes: put the sound on a track of its own.

## Groups

`{ type: "group", dur: 6 }` is an empty composition. Give clips `group: "<its id>"` and they are drawn inside it. Everything you do to the group happens to all of them as one picture: opacity, tilt, mask, glow, blend, time. Groups can hold groups. Moving a group moves what is in it. Add what is at the back first: later clips go in front. Clips keep their own tracks, and their times on the timeline.

- Picture inside words: in a group put footage, and in front of it black with white words (one scene) with blend "multiply". Give the group blend "screen".
- Picture in picture, split screens, a phone or a card with a whole edit in it: one group each, with a mask.

## Parents and cameras

`parent: "<clip id>"` follows another clip's place, scale, rotation and tilt, and nothing else. For a camera, add a shape with opacity 0 that lasts as long as the film, make it everybody's parent, and move it. For depth, use parents that move by different amounts for the back, the middle and the front. A parent holds still before its start and after its end.

## Masks and keys

`mask: { shape: "rect" | "ellipse", feather: 40, invert: true }` with maskX, maskY, maskW, maskH, in pixels from the centre of the frame. Leave out a size for the whole frame. `mask: { shape: "path", path: "M-300 -200 L300 -260 L240 220 Z" }` cuts out any form, without feather. Keyframe maskW from 0 for a wipe, or an ellipse to follow a face.

`key: { color: "#00b140", tolerance: 0.45, softness: 0.2 }` takes out a green or blue screen, or any strong colour. Take the colour from a screenshot of the footage. Put the new background on a track behind it.

blend (CSS blend mode) mixes a clip with what is behind it: screen for light, smoke and sparks on black, multiply for shadow and paper.

## Adjustment layers

A shape with `adjust: true` changes everything behind it: all of the colours and effects above. It covers the frame unless it has w and h, and with a mask it only works inside it. Grade a whole film with one, blur what is behind a title, darken the edges with a large feathered ellipse, inverted.

## Wiggle

`wiggle: { x: 6, y: 6, rotation: 0.4, speed: 1.5, seed: 1 }` is smooth random movement, the same in every export. Small numbers feel hand-held; x: 30 with speed: 14 is a shake.

## Recipes

- **Push in**: scale 1 to 1.06 over the whole shot, linear.
- **Whip**: x 0 to -1200 and blur 0 to 40 in the last 5 frames, ease "in". The next shot comes from 1200 with blur 40 to 0, "expo".
- **Impact**: scale 1.15 to 1 in 0.25 s with "expo", split 20 to 0, shake for 0.3 s, a hit sound on the same frame.
- **Match cut**: put the same shape in the same place in both shots, and cut in the middle of its movement.
- **Freeze and label**: time holds, an adjustment layer takes the saturation down, words come in with lines to the picture.
- **Duck the music** under a voice: volume 0.8 to 0.25 in 0.2 s before the words, and back in 0.6 s after. lowpass: 500 makes it sound like next door.
