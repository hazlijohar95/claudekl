import { cloudflare } from "@cloudflare/vite-plugin";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  server: { port: 3417 },
  plugins: [
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    // Only the landing page is static. The ideas board reads the database on
    // every request, so nothing else may be discovered and prerendered.
    tanstackStart({
      prerender: { enabled: true, crawlLinks: false, autoStaticPathsDiscovery: false },
      pages: [{ path: "/" }],
    }),
    react(),
  ],
});
