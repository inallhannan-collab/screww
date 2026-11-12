import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const fast2SmsKey = env.FAST2SMS_API_KEY || process.env.FAST2SMS_API_KEY || "";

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
      proxy: {
        "/api/send-sms-otp": {
          target: "https://screww.in",
          changeOrigin: true,
          secure: true,
        },
        "/api/fast2sms": {
          target: "https://www.fast2sms.com",
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api\/fast2sms/, ""),
          configure: (proxy) => {
            proxy.on("proxyReq", (proxyReq) => {
              if (fast2SmsKey) {
                proxyReq.setHeader("authorization", fast2SmsKey);
              }
            });
          },
        },
      },
    },
    plugins: [react()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
      dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
    },
    build: {
      chunkSizeWarningLimit: 1500,
    },
  };
});
