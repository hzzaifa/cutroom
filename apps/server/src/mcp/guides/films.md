# Films: finished pages from elsewhere

import_media with a path to an .html page brings in a whole ad built as a single page, live. The page must draw any frame on request: with ?render=0,1,2 in the address it draws each frame to a canvas, calls canvas.toBlob, and posts it to /frame/N. A global FILM = { width, height, fps, frames, T or at } gives its size, length and named moments, which appear as marks on the clip.
The page is not copied. Edit the original file and the clip follows after a reload. If root/out/<page name>.wav exists it is imported as the soundtrack. Trim, split, reorder, speed and overlays all work; what is inside the page is changed in its own source.
