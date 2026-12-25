import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// Added at build time only: the dev server injects inline scripts that this policy would block.
function contentSecurityPolicy(apiOrigin: string): Plugin {
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' https: data:",
    `connect-src 'self' ${apiOrigin}`.trim(),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
  return {
    name: "csp",
    apply: "build",
    transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: policy }, injectTo: "head-prepend" }],
  };
}

export default defineConfig(({ mode }) => {
  const api = loadEnv(mode, process.cwd(), "VITE_").VITE_API_BASE_URL;
  return {
    base: process.env.GITHUB_ACTIONS === "true" ? "/Book-fair/" : "/",
    plugins: [react(), contentSecurityPolicy(api ? new URL(api).origin : "")],
    server: { port: 5173, proxy: { "/api": { target: "http://localhost:4000", changeOrigin: true } } },
  };
});
