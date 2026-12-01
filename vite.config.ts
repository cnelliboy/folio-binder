import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

// `npm run build:single` produces one self-contained folio.html. Normal builds keep the
// data files in /data so they load lazily. Inside Figma Make, FIGMA_* variables set the
// public URL and dev-server host/port.
export default defineConfig(({ mode }) => ({
  base: process.env.FIGMA_PUBLIC_URL ? `${process.env.FIGMA_PUBLIC_URL}/` : "./",
  plugins: [react(), ...(mode === "single" ? [viteSingleFile()] : [])],
  build: mode === "single" ? { outDir: "dist-single", copyPublicDir: false } : { outDir: "dist" },
  server: process.env.FIGMA
    ? {
        host: process.env.FIGMA_DEV_SERVER_HOST || "0.0.0.0",
        port: Number(process.env.PORT || 8443),
        strictPort: true,
        watch: { ignored: ["**/.figma/**"] },
      }
    : undefined,
  preview: process.env.FIGMA ? { host: process.env.FIGMA_DEV_SERVER_HOST || "0.0.0.0", port: Number(process.env.PORT || 8443) } : undefined,
}));
