import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    // Fixed dummy values: unit tests never read the developer's .env (which points at production)
    // and run the same in CI, where there is no .env. Nothing listens at this address.
    env: {
      VITE_SUPABASE_URL: "https://unit-test.supabase.invalid",
      VITE_SUPABASE_PUBLISHABLE_KEY: "unit-test-placeholder",
      VITE_SITE_URL: "https://screww.in",
      VITE_TURNSTILE_SITE_KEY: "",
    },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
