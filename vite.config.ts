import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const fast2SmsKey = env.FAST2SMS_API_KEY || process.env.FAST2SMS_API_KEY || "";

  return {
    server: {
      host: "::",
      port: 8080,
      hmr: {
        overlay: false,
      },
      proxy: {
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
