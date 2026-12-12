import { defineConfig } from "vitest/config";
import path from "path";

/**
 * Security / RLS tests against a LOCAL Supabase stack.
 *   npx supabase start
 *   npx supabase status -o env   -> export SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY,
 *                                   SUPABASE_TEST_SERVICE_ROLE_KEY
 *   npm run test:security
 * Every suite is skipped when those variables are missing.
 */
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/security/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
