import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// Added at build time only: the dev server injects inline scripts that this policy would block.
function contentSecurityPolicy(apiOrigin: string): Plugin {
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' https: data: blob:",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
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

// Caches the built files so the app opens without a network. A new build gets a new cache.
function serviceWorker(): Plugin {
  return {
    name: "sw",
    apply: "build",
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).filter((f) => /\.(js|mjs|css|woff2)$/.test(f) && !/pdf|latin-ext|cyrillic|vietnamese|greek/.test(f));
      const source = `const CACHE="bv-${Date.now()}";const FILES=${JSON.stringify(["./", ...files])};
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==location.origin||u.pathname.includes("/api/"))return;
if(e.request.mode==="navigate"){e.respondWith(fetch(e.request).catch(()=>caches.match("./")));return}
e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy))}return r})))});`;
      this.emitFile({ type: "asset", fileName: "sw.js", source });
    },
  };
}

export default defineConfig(({ mode }) => {
  const api = loadEnv(mode, process.cwd(), "VITE_").VITE_API_BASE_URL;
  return {
    base: process.env.GITHUB_ACTIONS === "true" ? "/Book-fair/" : "/",
    plugins: [react(), contentSecurityPolicy(api ? new URL(api).origin : ""), serviceWorker()],
    build: { assetsInlineLimit: 0 },
    server: { port: 5173, proxy: { "/api": { target: "http://localhost:4000", changeOrigin: true } } },
  };
});
