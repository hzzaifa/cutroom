import { defineConfig } from "vite";

/** Bundles the app with the server inside it. */
export default defineConfig({
  build: {
    ssr: true,
    target: "node24",
    rolldownOptions: {
      input: { main: "src/main.ts", mcp: "src/mcp.ts" },
      external: ["electron"],
      output: { entryFileNames: "[name].js", chunkFileNames: "[name]-[hash].js" },
    },
  },
});
