import cors from "cors";
import express, { type Express } from "express";
import type { ViteDevServer } from "vite";

import type { Context } from "../../../context.ts";

import { errorHandler } from "../../errorHandler.ts";
import { serveBuiltAssets, spaFallback } from "../../spaFallback.ts";
import { pricesRouter } from "./routes/prices.ts";

export function createTulipsApp(
  viteDevServer: ViteDevServer | null,
  ctx: Context,
): Express {
  const app = express();

  app
    .use(cors())
    .use(viteDevServer ? viteDevServer.middlewares : serveBuiltAssets())
    .get("/favicon.ico", (_req, res) => void res.send())
    .use("/api/prices", pricesRouter(ctx))
    // SPA fallback
    .get("*path", spaFallback(viteDevServer, "tulips"))
    .use(errorHandler);

  return app;
}
