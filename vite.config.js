import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import binanceHandler from "./api/binance.js";
import { buildInfo } from "./src/build-info.js";

// Match the production read-only relay in local dev. No order or account API.
const publicRelay = () => ({name:"thelab-public-relay",configureServer(server){
  server.middlewares.use("/api/binance",(req,res)=>{
    const query=Object.fromEntries(new URL(req.url||"/","http://localhost").searchParams);
    res.status=(n)=>{res.statusCode=n;return res};
    res.json=(value)=>{res.setHeader("Content-Type","application/json");res.end(JSON.stringify(value));return res};
    Promise.resolve(binanceHandler({method:req.method,query},res)).catch(()=>{if(!res.headersSent)res.status(502).json({error:"Local relay error"})});
  });
}});

export default defineConfig({
  plugins: [react(), publicRelay()],
  define: { __THELAB_BUILD__: JSON.stringify(buildInfo(process.env)) },
  build: {
    rollupOptions: {
      output: {
        // Split heavy third-party libs into their own cacheable chunks.
        // Pure build-time change — no source or runtime behaviour is affected.
        manualChunks: {
          "vendor-react": ["react", "react-dom"],
          "vendor-supabase": ["@supabase/supabase-js"],
          "vendor-icons": ["lucide-react"],
        },
      },
    },
  },
});
