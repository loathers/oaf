import cors from "cors";
import express, { type Express } from "express";
import type { ViteDevServer } from "vite";

import { errorHandler } from "../../errorHandler.js";
import { serveBuiltAssets, spaFallback } from "../../spaFallback.js";
import { pricesRouter } from "./routes/prices.js";

export function createTulipsApp(viteDevServer: ViteDevServer | null): Express {
  const app = express();

  app
    .use(cors())
    .use(viteDevServer ? viteDevServer.middlewares : serveBuiltAssets())
    .get("/favicon.ico", (_req, res) => void res.send())
    .use("/api/prices", pricesRouter)
    // SPA fallback
    .get("*path", spaFallback(viteDevServer, "tulips"))
    .use(errorHandler);

  return app;
}
