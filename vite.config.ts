import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

/** True for Supabase keys that must never reach a browser: `sb_secret_…` or a legacy service_role JWT. */
function isSecretSupabaseKey(key: string): boolean {
  if (key.startsWith("sb_secret_")) return true;
  const parts = key.split(".");
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { role?: unknown };
    return payload.role === "service_role";
  } catch {
    return false;
  }
}

/**
 * Stops a production build (Netlify, Android) whose configuration would ship a broken or unsafe site:
 * without the Supabase values the app throws on load, and every VITE_ value ends up in the public bundle.
 * Never prints values, only variable names.
 */
function checkProductionEnv(mode: string): void {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const problems: string[] = [];
  const url = env.VITE_SUPABASE_URL?.trim() ?? "";
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";

  if (!url) problems.push("VITE_SUPABASE_URL is not set.");
  else if (!/^https:\/\/[^/\s]+\/?$/.test(url)) problems.push("VITE_SUPABASE_URL must look like https://<project-ref>.supabase.co");
  if (!key) problems.push("VITE_SUPABASE_PUBLISHABLE_KEY is not set.");
  else if (isSecretSupabaseKey(key)) {
    problems.push("VITE_SUPABASE_PUBLISHABLE_KEY holds a SECRET key. Use the publishable (anon) key from Project Settings > API.");
  }
  for (const [name, value] of Object.entries(env)) {
    if (/SECRET|SERVICE_ROLE|PRIVATE/i.test(name) && value) {
      problems.push(`${name} looks like a secret. VITE_ variables are public: remove it from the build environment.`);
    } else if (name !== "VITE_SUPABASE_PUBLISHABLE_KEY" && isSecretSupabaseKey(value.trim())) {
      problems.push(`${name} holds a Supabase secret key. Remove it from the build environment.`);
    }
  }

  if (problems.length) {
    throw new Error(`Build stopped: the build environment is not ready.\n  - ${problems.join("\n  - ")}\nSee .env.example (local) or docs/hardening/NETLIFY.md (Netlify).`);
  }
  // Netlify sets CONTEXT. Sign-in still works without the captcha key until captcha is turned on in Supabase.
  if (process.env.CONTEXT === "production" && !env.VITE_TURNSTILE_SITE_KEY?.trim()) {
    console.warn("[screww] VITE_TURNSTILE_SITE_KEY is not set: sign-in breaks once Supabase captcha is turned on.");
  }
}

// https://vitejs.dev/config/
export default defineConfig(({ command, mode }) => {
  if (command === "build" && mode === "production") checkProductionEnv(mode);
  return {
    server: {
      host: "0.0.0.0",
      port: 8080,
      watch: {
        ignored: [
          "**/dist/**",
          "**/android/**",
          "**/supabase/**",
          "**/.git/**",
          "**/node_modules/**",
          "**/*.aab",
          "**/*.apk",
          "**/*.jks",
          "**/*.keystore",
        ],
      },
      hmr: {
        overlay: false,
      },
    },
    plugins: [react()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
      dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
    },
    define: {
      // Shown in error reports; set VITE_APP_VERSION in CI (e.g. the git commit) to tell builds apart.
      __APP_VERSION__: JSON.stringify(process.env.VITE_APP_VERSION || process.env.COMMIT_REF?.slice(0, 7) || mode),
    },
    build: {
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          // Long-lived vendor chunks: an app update does not make users re-download React or Supabase.
          manualChunks(id: string) {
            if (!id.includes("node_modules")) return undefined;
            // Vite module ids always use forward slashes, also on Windows.
            if (/\/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return "vendor-react";
            if (id.includes("/@supabase/")) return "vendor-supabase";
            if (id.includes("/@radix-ui/")) return "vendor-radix";
            if (id.includes("/@capacitor/")) return "vendor-capacitor";
            if (id.includes("/recharts/") || /\/node_modules\/d3-/.test(id)) return "vendor-charts";
            return undefined;
          },
        },
      },
    },
  };
});
