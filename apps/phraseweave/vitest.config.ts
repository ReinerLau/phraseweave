import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vitest/config";

import { appVersionDefines } from "./scripts/app-version";

export default defineConfig({
  define: appVersionDefines,
  plugins: [vue()],
  test: {
    environment: "happy-dom",
    include: ["src/**/*.spec.ts", "tests/**/*.spec.ts"],
    setupFiles: ["tests/setup.ts"],
    restoreMocks: true,
  },
});
