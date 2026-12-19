import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// Public hostname of the reverse proxy that forwards to this dev server.
const PUBLIC_HOST = process.env.ISA_PUBLIC_HOST ?? "5173.home.sync.si";

// If the proxy serves the page on a different port/protocol (e.g. https on 443),
// set ISA_HMR_CLIENT_PORT=443 (and ISA_HMR_PROTOCOL=wss) so hot reload reconnects
// through the proxy instead of trying :5173 directly.
const hmrClientPort = process.env.ISA_HMR_CLIENT_PORT
    ? Number(process.env.ISA_HMR_CLIENT_PORT)
    : undefined;

export default defineConfig({
    root: "web",
    plugins: [vue()],
    server: {
        host: true, // listen on all interfaces
        port: 5173,
        strictPort: true,
        allowedHosts: [PUBLIC_HOST, "localhost"],
        hmr: hmrClientPort
            ? {
                  host: PUBLIC_HOST,
                  clientPort: hmrClientPort,
                  protocol: process.env.ISA_HMR_PROTOCOL ?? undefined,
              }
            : undefined,
    },
    preview: {
        host: true,
        port: 5173,
        allowedHosts: [PUBLIC_HOST, "localhost"],
    },
    build: {
        outDir: "../dist",
        emptyOutDir: true,
    },
});
