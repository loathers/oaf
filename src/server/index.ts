import express, { type Express } from "express";
import type { ViteDevServer } from "vite";

import type { Context } from "../context.ts";
import { createCalendarApp } from "./apps/calendar/app.ts";
import { createOafApp } from "./apps/oaf/app.ts";
import { createTulipsApp } from "./apps/tulips/app.ts";

const isDev = process.env.NODE_ENV !== "production";

let viteDevServer: Promise<ViteDevServer> | null = null;

function getViteDevServer() {
  viteDevServer ??= (async () => {
    try {
      console.log("Lazily starting Vite dev server");
      const vite = await import("vite");
      return await vite.createServer({
        server: { middlewareMode: true },
        appType: "custom",
      });
    } catch (e) {
      viteDevServer = null;
      throw e;
    }
  })();
  return viteDevServer;
}

function lazyApp(
  factory: (vite: ViteDevServer | null, ctx: Context) => Express,
  ctx: Context,
): Express {
  if (!isDev) return factory(null, ctx);

  let inner: Promise<Express> | null = null;
  const wrapper = express();
  wrapper.use(async (req, res, next) => {
    inner ??= getViteDevServer().then((vite) => factory(vite, ctx));
    try {
      // Calling the express app returns void, so only the app itself is awaited
      (await inner)(req, res, next);
    } catch (e) {
      inner = null;
      next(e);
    }
  });
  return wrapper;
}

export function startApiServer(ctx: Context) {
  const oafApp = lazyApp(createOafApp, ctx);
  const calendarApp = lazyApp(createCalendarApp, ctx);
  const tulipsApp = lazyApp(createTulipsApp, ctx);

  const app = express();

  app.set("trust proxy", true);

  // Before the subdomain routing so the container health check works on any host
  app.get("/health", (_req, res) => void res.send("ok"));

  app.use((req, res, next) => {
    const subdomain = req.hostname.split(".")[0];
    switch (subdomain) {
      case "tulips":
        return tulipsApp(req, res, next);
      case "calendar":
        return calendarApp(req, res, next);
      default:
        return oafApp(req, res, next);
    }
  });

  return app.listen(ctx.config.PORT, () =>
    console.log(`Server listening on ${ctx.config.PORT}`),
  );
}
