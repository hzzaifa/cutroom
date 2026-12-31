import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    /* The tests in `test` start real browsers and export real videos. */
    testTimeout: 60_000,
    hookTimeout: 60_000,
    maxWorkers: 3,
  },
});
