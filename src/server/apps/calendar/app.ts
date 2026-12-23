import cors from "cors";
import express, { type Express } from "express";
import type { ViteDevServer } from "vite";

import type { Context } from "../../../context.ts";

import { errorHandler } from "../../errorHandler.ts";
import { serveBuiltAssets, spaFallback } from "../../spaFallback.ts";
import { calendarRouter } from "./routes/calendar.ts";

export function createCalendarApp(
  viteDevServer: ViteDevServer | null,
  ctx: Context,
): Express {
  const app = express();

  app
    .use(cors())
    .use(viteDevServer ? viteDevServer.middlewares : serveBuiltAssets())
    .get("/favicon.ico", (_req, res) => void res.send())
    .use("/api/calendar", calendarRouter(ctx))
    // SPA fallback
    .get("*path", spaFallback(viteDevServer, "calendar"))
    .use(errorHandler);

  return app;
}
