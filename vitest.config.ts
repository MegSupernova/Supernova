import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      { test: { name: "unit", include: ["tests/unit/**/*.test.ts"] } },
      // sul sito costruito: serve `npm run build` prima
      { test: { name: "build", include: ["tests/build/**/*.test.ts"] } },
    ],
  },
});
