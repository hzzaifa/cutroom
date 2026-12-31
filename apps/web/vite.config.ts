import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const fromHere = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** The two pages: the editor, and the one that previews and exports are drawn in. */
export default defineConfig({
  base: "/web/",
  build: {
    target: "esnext",
    modulePreload: { polyfill: false },
    rolldownOptions: {
      input: { index: fromHere("index.html"), render: fromHere("render.html") },
    },
  },
});
