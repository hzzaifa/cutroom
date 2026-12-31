# Clips

Common fields: name, track, start, dur, in (seconds skipped at the start of the source), speed, x, y, scale, rotation, opacity, blend (CSS blend mode), filter (CSS filter), enter / exit { type: fade | rise | drop | left | right | pop | blur | wipe, dur }.
keyframes, time, tilt, colour, effects, masks, keys, groups, parents, wiggle and adjustment layers: see the motion topic.

- **scene**: src (scene name), props (values for this clip only; the same scene can be placed several times with different words).
- **text**: text, w (box width), style { font, size, weight, color, align, lineHeight, letterSpacing (em), uppercase, bg, padding, radius, shadow }, reveal { by: words | letters | type | voice, stagger, dur } (voice: each word when it is spoken, see the timing topic). Good for captions.
- **image / video**: asset (name or id), fit contain | cover, w, h, radius. Video also volume, muted, fadeIn, fadeOut.
- **audio**: asset, volume (1 = as recorded), fadeIn, fadeOut, in, speed, lowpass, highpass (Hz).
- **shape**: w, h, fill (any CSS background, gradients too), radius.
- **group**: an empty composition. Clips with group: "<its id>" are drawn in it.
- **film**: see the films topic.

Send null for a field to remove it. update_clips with ripple:true moves everything after the clip when its length changes.
