import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  publicDir: "static",
  resolve: {
    dedupe: ["react", "react-dom"],
  },
  clearScreen: false,
  server: {
    port: 1423,
    strictPort: true,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
});
