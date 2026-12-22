import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const WEB_APPS = ["oaf", "calendar", "tulips"];

export default defineConfig({
  logLevel: "warn",
  clearScreen: false,
  root: "src/web",
  build: {
    outDir: "../../build/client",
    emptyOutDir: true,
    rolldownOptions: {
      input: WEB_APPS.map((app) =>
        path.resolve(import.meta.dirname, "src/web", app, "index.html"),
      ),
    },
  },
  plugins: [react()],
});
