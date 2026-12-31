/**
 * Builds the two scripts that run inside scenes and film pages. They have to run before anything
 * else on the page and must not leak names into it, so each is one plain script and not a module.
 */
import { fileURLToPath } from "node:url";
import { build } from "vite";

const RUNTIMES = ["scene", "film"];
const watch = process.argv.includes("--watch") ? {} : null;

for (const name of RUNTIMES) {
  await build({
    configFile: false,
    logLevel: "warn",
    build: {
      target: "esnext",
      outDir: "dist",
      emptyOutDir: false,
      watch,
      lib: {
        entry: fileURLToPath(import.meta.resolve(`@cutroom/player/runtime/${name}`)),
        formats: ["iife"],
        name: `cutroom_${name}`,
        fileName: () => `${name}-runtime.js`,
      },
    },
  });
}
