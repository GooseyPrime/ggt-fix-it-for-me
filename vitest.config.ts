import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  // Next.js needs "jsx": "preserve" in tsconfig.json. A test that renders a component needs
  // the JSX turned into function calls, so that is switched on here, for the test run only.
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
