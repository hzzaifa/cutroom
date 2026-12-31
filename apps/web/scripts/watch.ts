/** Builds everything again whenever a file changes. The server always serves the last build. */
import { build } from "vite";

await build({ build: { watch: {} } });
await import("./buildRuntimes.ts");
