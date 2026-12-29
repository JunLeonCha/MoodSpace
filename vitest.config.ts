import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["apps/web/src/**/*.spec.ts"],
    environment: "node",
    coverage: {
      include: [
        "apps/web/src/app/domain/**",
        "apps/web/src/app/application/**",
      ],
    },
  },
});
