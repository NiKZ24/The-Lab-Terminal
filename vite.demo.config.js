import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

// Isolated config so verifying the Phase-1 spine NEVER touches the production
// build. Different entry (workspace-demo.html) and a different outDir.
// Production builds keep using `vite.config.js` / `npm run build` unchanged.
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist-demo",
    rollupOptions: {
      input: { demo: resolve(process.cwd(), "workspace-demo.html") },
    },
  },
});
