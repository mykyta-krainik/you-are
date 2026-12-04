import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['src/**/*.test.ts'] } },
      // HTTP tests against a real Postgres (`pnpm db:up`); each file gets its own database.
      { test: { name: 'api', include: ['test/**/*.test.ts'], testTimeout: 20_000, hookTimeout: 30_000 } },
    ],
  },
});
