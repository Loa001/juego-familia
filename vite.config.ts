import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// El cliente (React) vive en /client y se compila a dist/client, que sirve el servidor Node.
export default defineConfig({
  root: "client",
  plugins: [react()],
  build: { outDir: "../dist/client", emptyOutDir: true },
  server: {
    port: 5173,
    proxy: {
      "/ws": { target: "ws://localhost:3000", ws: true },
      "/health": "http://localhost:3000",
    },
  },
});
